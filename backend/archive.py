"""Three synthetic releases for exercising week and syndrome selection."""
from .demo import seed_demo
from .domain import Batch, PARTITIONS, SYNDROMES, check_week
from .publication import publish_locked

# Each pair is (people, contributing households) in disjoint fictional cohorts.
REFERENCE_RELEASES = {
    ("2026-W45", "febrile"): {
        "riverside": ((6, 5), (3, 3)), "lookout": ((3, 3), (3, 2)),
        "meadow": ((4, 3), (3, 3)), "hill": ((1, 1), (2, 2)),
    },
    ("2026-W46", "respiratory"): {
        "riverside": ((4, 4), (3, 3)), "lookout": ((5, 4), (3, 3)),
        "meadow": ((3, 2), (1, 1)), "hill": ((6, 5), (5, 4)),
    },
}


def seed_examples(intake):
    seed_demo(intake, only_if_new=True)
    for (week, syndrome), sectors in REFERENCE_RELEASES.items():
        with intake.writer() as db:
            if intake.published_path(week, syndrome).is_dir() or db.execute(
                "SELECT 1 FROM batches WHERE week=? AND syndrome=? LIMIT 1", (week, syndrome)
            ).fetchone():
                continue
            for sector, cohorts in sectors.items():
                for part, (count, homes) in zip(PARTITIONS, cohorts, strict=True):
                    intake.accept_locked(db, Batch(sector=sector, week=week, syndrome=syndrome,
                                                   partition=part, version=1, count=count,
                                                   contributors=homes, synthetic=True))
            publish_locked(intake, db, week, syndrome)


def list_releases(intake):
    folder = intake.root / "published"
    result = []
    for path in folder.iterdir() if folder.is_dir() else ():
        week, _, syndrome = path.name.partition("_")
        if syndrome not in SYNDROMES or not (path / "manifest.json").is_file():
            continue
        try:
            check_week(week)
        except ValueError:
            continue
        result.append({"week": week, "syndrome": syndrome})
    return sorted(result, key=lambda row: (row["week"], row["syndrome"]), reverse=True)
