"""Rebuild a fictional week from daily check-ins without sending a household record to intake."""
import tempfile
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict

from .demo import COUNTS
from .domain import Batch, DEMO_SYNDROME, DEMO_WEEK, PARTITIONS, SECTORS
from .intake import Intake
from .publication import publish, read_publication

VARIANTS = ("baseline", "repeat-check-in", "new-reporter")


class ScenarioRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    variant: Literal["baseline", "repeat-check-in", "new-reporter"]


@dataclass(frozen=True)
class CheckIn:
    sector: str
    partition: str
    household: int
    member: int
    day: date
    syndrome: str


def check_ins(variant: str):
    if variant not in VARIANTS:
        raise ValueError("Unknown scenario variant.")
    first_day = date(2026, 11, 15)  # Sunday starting epidemiological week 46.
    for sector, cohorts in COUNTS.items():
        if sector == "lookout":
            cohorts = ((4, 4), (3, 3))
        for partition, (people, homes) in zip(PARTITIONS, cohorts, strict=True):
            for index in range(people):
                yield CheckIn(sector, partition, index % homes, index // homes,
                              first_day, DEMO_SYNDROME)
    if variant != "baseline":
        member = 0 if variant == "repeat-check-in" else 1
        yield CheckIn("lookout", "a", 0, member, first_day + timedelta(days=1), DEMO_SYNDROME)


def weekly_cohorts(reports, start, week, syndrome):
    people = defaultdict(set)
    homes = defaultdict(set)
    for entry in reports:
        if entry.syndrome != syndrome or not start <= entry.day < start + timedelta(days=7):
            continue
        cohort = (entry.sector, entry.partition)
        people[cohort].add((entry.household, entry.member))
        homes[cohort].add(entry.household)
    for sector in SECTORS:
        for partition in PARTITIONS:
            cohort = (sector, partition)
            yield Batch(sector=sector, week=week, syndrome=syndrome, partition=partition,
                        version=1, count=len(people[cohort]), contributors=len(homes[cohort]), synthetic=True)


def run_scenario(variant: str):
    # The weekly publication is immutable. A trial gets an independent intake
    # and native store, destroyed as soon as its filtered public view is read.
    with tempfile.TemporaryDirectory(prefix="ramas-week-") as scratch:
        intake = Intake(Path(scratch))
        batches = list(weekly_cohorts(check_ins(variant), date(2026, 11, 15), DEMO_WEEK, DEMO_SYNDROME))
        for batch in batches:
            intake.accept(batch)
        publication = read_publication(publish(intake, DEMO_WEEK, DEMO_SYNDROME))
    lookout = next(s for s in publication["sectors"] if s["id"] == "lookout")
    return {"variant": variant, "publication": publication,
            "summary": {"sectorId": "lookout", "sectorCount": lookout["count"],
                        "cohortsProcessed": len(batches), "sharedPlaceCount": len(publication["clusters"])}}
