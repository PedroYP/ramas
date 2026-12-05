"""Translate legacy local releases once, under the intake writer transaction."""
import shutil
import sqlite3
from contextlib import closing

import relate

from .domain import Conflict, LEGACY_PLACES, LEGACY_SECTORS, LEGACY_SYNDROMES, PLACES, SECTORS, check_week
from .staging import release_staging_directory


def _translate_release(source, target, week, old_syndrome):
    # Sealed snapshots have already been checkpointed. Start from a copy so an
    # interrupted upgrade always leaves the original immutable release readable.
    with release_staging_directory(target) as draft:
        for filename in ("manifest.json", "graph.json"):
            shutil.copyfile(source / filename, draft / filename)
        with closing(relate.connect(str(draft))) as graph:
            graph.autocommit = False
            release = graph.execute("MATCH (p:Publication) RETURN p.week AS week, "
                                    "p.syndrome AS syndrome").data()
            if release != [{"week": week, "syndrome": old_syndrome}]:
                raise Conflict("The archived release does not match its publication key.")
            for label, aliases, entities in (("Sector", LEGACY_SECTORS, SECTORS),
                                            ("Place", LEGACY_PLACES, PLACES)):
                for old, new in aliases.items():
                    graph.execute(f"MATCH (n:{label} {{id:$old}}) SET n.id=$new, n.name=$name",
                                  {"old": old, "new": new, "name": entities[new][0]})
            graph.execute("MATCH (p:Publication) SET p.syndrome=$new",
                          {"new": LEGACY_SYNDROMES[old_syndrome]})
            graph.commit()


def migrate_if_needed(db, root):
    if db.execute("PRAGMA user_version").fetchone()[0] >= 1:
        return

    # Treat colliding local keys as a conflict rather than merging counts from
    # different cohorts or replacing a previously published version.
    try:
        db.executemany("UPDATE batches SET sector=? WHERE sector=?",
                       [(new, old) for old, new in LEGACY_SECTORS.items()])
        db.executemany("UPDATE batches SET syndrome=? WHERE syndrome=?",
                       [(new, old) for old, new in LEGACY_SYNDROMES.items()])
    except sqlite3.IntegrityError as exc:
        raise Conflict("Overlapping legacy and English aggregate keys require reconciliation.") from exc

    published = root / "published"
    if published.is_dir():
        for source in sorted(published.iterdir()):
            week, _, old = source.name.partition("_")
            if old not in LEGACY_SYNDROMES or not source.is_dir():
                continue
            check_week(week)
            target = published / f"{week}_{LEGACY_SYNDROMES[old]}"
            if not target.exists():
                _translate_release(source, target, week, old)
    db.execute("PRAGMA user_version = 1")

