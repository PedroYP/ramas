"""Versioned intake of weekly aggregate batches. Individual records have no schema here."""
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .domain import Batch, Conflict, LEGACY_SYNDROMES, PARTITIONS, SECTORS, SYNDROMES, check_week
from .migration import migrate_if_needed


class Intake:
    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)
        with self.writer() as db:
            db.execute("""
                CREATE TABLE IF NOT EXISTS batches (
                    week TEXT NOT NULL, syndrome TEXT NOT NULL, sector TEXT NOT NULL,
                    cohort TEXT NOT NULL, version INTEGER NOT NULL, count INTEGER NOT NULL,
                    contributors INTEGER NOT NULL,
                    PRIMARY KEY (week, syndrome, sector, cohort)
                )
            """)
            migrate_if_needed(db, self.root)

    def published_path(self, week: str, syndrome: str) -> Path:
        check_week(week)
        syndrome = LEGACY_SYNDROMES.get(syndrome, syndrome)
        if syndrome not in SYNDROMES:
            raise ValueError("Unknown syndrome.")
        return self.root / "published" / f"{week}_{syndrome}"

    @contextmanager
    def writer(self):
        db = sqlite3.connect(self.root / "intake.sqlite3", timeout=15)
        try:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            db.close()

    def accept(self, batch: Batch) -> str:
        with self.writer() as db:
            return self.accept_locked(db, batch)

    def accept_locked(self, db, batch: Batch) -> str:
        key = (batch.week, batch.syndrome, batch.sector, batch.partition)
        payload = (batch.version, batch.count, batch.contributors)
        current = db.execute(
            "SELECT version, count, contributors FROM batches "
            "WHERE week=? AND syndrome=? AND sector=? AND cohort=?", key,
        ).fetchone()
        if current == payload:
            return "unchanged"
        if self.published_path(batch.week, batch.syndrome).exists():
            raise Conflict("This weekly publication is sealed.")
        expected = current[0] + 1 if current else 1
        if batch.version != expected:
            raise Conflict("Conflicting or out-of-order batch version.")
        db.execute(
            "INSERT INTO batches VALUES (?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT(week, syndrome, sector, cohort) DO UPDATE SET "
            "version=excluded.version, count=excluded.count, contributors=excluded.contributors",
            key + payload,
        )
        return "accepted"

    @staticmethod
    def totals(db, week: str, syndrome: str):
        rows = db.execute(
            "SELECT sector, COUNT(*), SUM(count), SUM(contributors) FROM batches "
            "WHERE week=? AND syndrome=? GROUP BY sector ORDER BY sector",
            (week, syndrome),
        ).fetchall()
        if len(rows) != len(SECTORS) or any(parts != len(PARTITIONS) for _, parts, _, _ in rows):
            raise Conflict("Every sector must have a complete set of aggregate partitions.")
        return [(sector, count, contributors) for sector, _, count, contributors in rows]

