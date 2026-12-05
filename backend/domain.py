"""Controlled vocabulary and validation for the fictional territorial demo."""
import re
from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

DEMO_WEEK = "2026-W46"
DEMO_SYNDROME = "febrile"
SYNDROMES = ("febrile", "respiratory", "gastrointestinal", "rash")
PARTITIONS = ("a", "b")
MIN_CASES = 5
MIN_CONTRIBUTORS = 5

# Read and migrate releases produced before the English public contract.
LEGACY_SECTORS = {"ribera": "riverside", "mirador": "lookout", "prado": "meadow", "loma": "hill"}
LEGACY_PLACES = {"mercado": "market", "colegio": "school"}
LEGACY_SYNDROMES = {"febril": "febrile", "respiratorio": "respiratory",
                    "digestivo": "gastrointestinal", "exantematico": "rash"}

class DomainError(Exception):
    """An expected failure with a safe, public explanation."""


class Conflict(DomainError):
    pass


class Unpublished(DomainError):
    pass


def check_week(value: str) -> str:
    """Sunday-start epidemiological week. Week 1 contains January 4."""
    if not re.fullmatch(r"20\d{2}-W\d{2}", value):
        raise ValueError("Use an epidemiological week such as 2026-W46.")
    year, week = int(value[:4]), int(value[-2:])
    def start(y: int) -> date:
        jan4 = date(y, 1, 4)
        return jan4 - timedelta(days=(jan4.weekday() + 1) % 7)
    if not 1 <= week <= (start(year + 1) - start(year)).days // 7:
        raise ValueError("Invalid week for that epidemiological year.")
    return value


class Batch(BaseModel):
    """Complete replacement for one preassigned, disjoint sector cohort."""
    model_config = ConfigDict(extra="forbid", strict=True)
    sector: Literal["riverside", "lookout", "meadow", "hill"]
    week: str
    syndrome: Literal["febrile", "respiratory", "gastrointestinal", "rash"]
    partition: Literal["a", "b"]
    version: int = Field(ge=1, le=10000)
    count: int = Field(ge=0, le=10000)
    contributors: int = Field(ge=0, le=10000)
    synthetic: Literal[True]

    @field_validator("sector", "syndrome", mode="before")
    @classmethod
    def normalize_legacy_ids(cls, value: object, info):
        aliases = LEGACY_SECTORS if info.field_name == "sector" else LEGACY_SYNDROMES
        return aliases.get(value, value) if isinstance(value, str) else value

    @field_validator("week")
    @classmethod
    def valid_week(cls, value: str) -> str:
        return check_week(value)

    @field_validator("synthetic", mode="before")
    @classmethod
    def demo_only(cls, value: object) -> bool:
        if value is not True:
            raise ValueError("Only synthetic demonstration batches are supported.")
        return True

    @model_validator(mode="after")
    def contributor_count(self):
        # Contributors count distinct households reporting a symptomatic member.
        if self.contributors > self.count or bool(self.count) != bool(self.contributors):
            raise ValueError("Inconsistent aggregate contributor count.")
        return self


SECTORS = {
    "riverside": ("Riverside", 18, 39),
    "lookout": ("Lookout", 78, 30),
    "meadow": ("Meadow", 28, 68),
    "hill": ("Hill", 80, 73),
}
PLACES = {"market": ("Central Market", 51, 52), "school": ("South School", 53, 78)}
EDGES = (("riverside", "market"), ("lookout", "market"), ("meadow", "school"), ("hill", "school"))
REMOVE_EDGE = {"sectorId": "lookout", "placeId": "market"}

# Counts for the corresponding week from five prior SYNTHETIC seasons, 2021–2025.
BASELINES = {
    "riverside": (6, 7, 8, 10, 12),
    "lookout": (5, 6, 7, 9, 11),
    "meadow": (5, 7, 8, 9, 10),
    "hill": (6, 7, 8, 9, 10),
}

