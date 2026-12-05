from .domain import Batch, DEMO_SYNDROME, DEMO_WEEK
from .intake import Intake
from .publication import publish_locked

# Each pair (cases, contributing households) is a disjoint synthetic cohort.
COUNTS = {
    "riverside": ((12, 8), (8, 6)),
    "lookout": ((10, 7), (7, 6)),
    "meadow": ((8, 6), (6, 5)),
    "hill": ((2, 2), (1, 1)),
}


def demo_batches():
    for sector, cohorts in COUNTS.items():
        for part, (count, contributors) in zip(("a", "b"), cohorts, strict=True):
            yield Batch(sector=sector, week=DEMO_WEEK, syndrome=DEMO_SYNDROME,
                        partition=part, count=count, contributors=contributors, version=1, synthetic=True)


def seed_demo(intake: Intake, *, only_if_new: bool = False):
    # A judge must never see the bundled example and then a corrected version
    # of the same supposedly immutable week. Publish it through normal intake.
    with intake.writer() as db:
        path = intake.published_path(DEMO_WEEK, DEMO_SYNDROME)
        if path.is_dir():
            return path
        if only_if_new and db.execute(
            "SELECT 1 FROM batches WHERE week=? AND syndrome=? LIMIT 1",
            (DEMO_WEEK, DEMO_SYNDROME),
        ).fetchone():
            return None
        for batch in demo_batches():
            intake.accept_locked(db, batch)
        return publish_locked(intake, db, DEMO_WEEK, DEMO_SYNDROME)


def seed(root):
    return seed_demo(Intake(root))

