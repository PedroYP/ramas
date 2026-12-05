"""Reproduce archived reports and scenario outputs through the same public API as the map."""
import asyncio
import json
import tempfile
import unittest
from dataclasses import replace
from datetime import date, timedelta
from pathlib import Path

from backend.api import create_app
from backend.archive import REFERENCE_RELEASES
from backend.domain import DEMO_WEEK
from backend.ramas import ROOT
from backend.scenario import CheckIn, VARIANTS, weekly_cohorts
from backend.tests.test_release import http


class TerritoryScenarioTests(unittest.TestCase):
    def test_weekly_rollup_respects_syndrome_dates_and_household_identity(self):
        start = date(2026, 11, 15)
        first = CheckIn("lookout", "a", 0, 0, start, "febrile")
        entries = [
            first, replace(first, day=start + timedelta(days=6)), replace(first, member=1),
            replace(first, household=1), replace(first, partition="b"),
            replace(first, syndrome="rash", member=2), replace(first, day=start - timedelta(days=1), member=3),
            replace(first, day=start + timedelta(days=7), member=4),
        ]
        cohorts = list(weekly_cohorts(entries, start, DEMO_WEEK, "febrile"))
        values = {(c.sector, c.partition): (c.count, c.contributors) for c in cohorts}
        self.assertEqual(8, len(values))
        self.assertEqual((3, 2), values["lookout", "a"])
        self.assertEqual((1, 1), values["lookout", "b"])
        self.assertEqual((0, 0), values["riverside", "a"])

    def test_catalogue_and_scenarios_match_portable_results_and_preserve_official_week(self):
        data = ROOT / "public/data"
        with tempfile.TemporaryDirectory() as folder:
            app = create_app(Path(folder))
            def request(method, path, **options):
                return asyncio.run(http(app, method, path, **options))

            status, catalogue = request("GET", "/api/publications")
            self.assertEqual(200, status)
            self.assertEqual(json.loads((data / "archive/index.json").read_bytes()), catalogue)
            for week, syndrome in REFERENCE_RELEASES:
                query = f"week={week}&syndrome={syndrome}".encode()
                status, archived = request("GET", "/api/publication", query=query)
                self.assertEqual(200, status)
                self.assertEqual(json.loads((data / "archive" / f"{week}_{syndrome}.json").read_bytes()), archived)
            before = request("GET", "/api/publication")
            for variant in VARIANTS:
                with self.subTest(variant=variant):
                    status, result = request("POST", "/api/scenarios/weekly-signal", body={"variant":variant})
                    self.assertEqual(200, status)
                    self.assertEqual(json.loads((data / "scenarios" / f"{variant}.json").read_bytes()), result)
                    new_person = variant == "new-reporter"
                    self.assertEqual({"sectorId":"lookout", "sectorCount":8 if new_person else 7,
                                      "cohortsProcessed":8, "sharedPlaceCount":int(new_person)}, result["summary"])
                    hill = next(s for s in result["publication"]["sectors"] if s["id"] == "hill")
                    self.assertEqual(("suppressed", None, None), (hill["status"], hill["count"], hill["zone"]))
                    self.assertEqual([], result["publication"]["comparison"]["clusters"])
            self.assertEqual(before, request("GET", "/api/publication"))
            invalid = {"variant":"baseline", "member":"PRIVATE-MARKER"}
            status, detail = request("POST", "/api/scenarios/weekly-signal", body=invalid)
            self.assertEqual(422, status)
            self.assertNotIn("PRIVATE-MARKER", str(detail))
