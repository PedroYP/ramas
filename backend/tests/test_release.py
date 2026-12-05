"""Regression tests against the native Relate engine and public ASGI surface."""
import asyncio
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import relate
from pydantic import ValidationError

from backend.api import create_app
from backend.demo import demo_batches, seed
from backend.domain import Batch, Conflict, DEMO_SYNDROME, DEMO_WEEK, Unpublished, check_week
from backend.intake import Intake
from backend.publication import publish, read_publication
from backend.ramas import ROOT, export_fixture


async def http(app, method, path, *, body=None, token=None, query=b""):
    events = []
    raw = json.dumps(body).encode() if body is not None else b""
    headers = [(b"content-type", b"application/json")]
    if token:
        headers.append((b"authorization", f"Bearer {token}".encode()))

    async def receive():
        return {"type": "http.request", "body": raw, "more_body": False}

    async def send(event):
        events.append(event)

    await app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
               "scheme": "http", "server": ("127.0.0.1", 8787), "client": ("127.0.0.1", 1234),
               "root_path": "", "method": method, "path": path, "query_string": query,
               "headers": headers}, receive, send)
    payload = b"".join(e.get("body", b"") for e in events[1:])
    return events[0]["status"], json.loads(payload) if payload else None


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.intake = Intake(self.root)
        self.batches = list(demo_batches())

    def release(self):
        return publish(self.intake, DEMO_WEEK, DEMO_SYNDROME)

    def test_retries_conflicts_and_independent_partitions(self):
        b = self.batches[0]
        self.assertEqual("accepted", self.intake.accept(b))
        self.assertEqual("unchanged", self.intake.accept(b))
        for update in ({"count": 13}, {"version": 3}):
            with self.assertRaises(Conflict):
                self.intake.accept(b.model_copy(update=update))
        corrected = b.model_copy(update={"version": 2, "count": 13})
        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(self.intake.accept, [corrected, corrected]))
        self.assertCountEqual(["accepted", "unchanged"], statuses)
        for rest in self.batches[1:]:
            self.intake.accept(rest)
        release = self.release()
        public = read_publication(release)
        self.assertEqual(21, next(s["count"] for s in public["sectors"] if s["id"] == "riverside"))
        self.assertEqual("unchanged", self.intake.accept(corrected))
        with self.assertRaises(Conflict):
            self.intake.accept(corrected.model_copy(update={"version": 3, "count": 14}))
        self.assertEqual(public, read_publication(self.release()))

    def test_atomic_release_is_invisible_until_a_complete_graph_exists(self):
        with self.assertRaises(Conflict):
            self.release()
        for b in self.batches:
            self.intake.accept(b)
        with patch("backend.publication._write_graph", side_effect=OSError("test interruption")):
            with self.assertRaises(OSError):
                self.release()
        with patch("backend.staging.shutil.copytree", side_effect=OSError("interrupted checkpoint copy")):
            with self.assertRaises(OSError):
                self.release()
        target = self.intake.published_path(DEMO_WEEK, DEMO_SYNDROME)
        self.assertEqual([], list(target.parent.glob(".pending-*")))
        with self.assertRaises(Unpublished):
            read_publication(target)
        self.assertEqual(target, self.release())

    @unittest.skipUnless(os.name == "nt", "Windows directory inheritance regression")
    def test_windows_native_release_inherits_public_directory_permissions(self):
        # An ordinary parent reproduces a workspace shared by two local accounts.
        # A TemporaryDirectory parent would mask the original owner-only defect.
        shared = Path(tempfile.gettempdir()) / f"ramas-acl-test-{uuid4().hex}"
        shared.mkdir()
        self.addCleanup(shutil.rmtree, shared)
        release = seed(shared)
        control = release.parent / "control"
        control.mkdir()
        (control / "regular.txt").write_text("check", encoding="utf-8")
        check = """
            $ErrorActionPreference='Stop'
            function AccessRules($p) {
                $access = if ([IO.Directory]::Exists($p)) { [IO.Directory]::GetAccessControl($p) }
                          else { [IO.File]::GetAccessControl($p) }
                $access.GetSecurityDescriptorSddlForm([Security.AccessControl.AccessControlSections]::Access)
            }
            if ((AccessRules $env:RAMAS_TEST_RELEASE) -ne (AccessRules $env:RAMAS_TEST_CONTROL)) {
                throw 'Release directory did not inherit its publication permissions.'
            }
            if ((AccessRules ([IO.Path]::Combine($env:RAMAS_TEST_RELEASE, 'graph.json'))) -ne
                (AccessRules ([IO.Path]::Combine($env:RAMAS_TEST_CONTROL, 'regular.txt')))) {
                throw 'Native store files did not inherit publication permissions.'
            }
        """
        subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", check],
                       env={**os.environ, "RAMAS_TEST_RELEASE": str(release),
                            "RAMAS_TEST_CONTROL": str(control)}, check=True)

    def test_public_store_matches_released_fixture_and_real_query(self):
        release = seed(self.root)
        snapshot = read_publication(release)
        bundled = ROOT / "backend" / "stores" / f"{DEMO_WEEK}_{DEMO_SYNDROME}"
        self.assertEqual(snapshot, read_publication(bundled))
        self.assertEqual(snapshot, json.loads((ROOT / "public/data/publication.json").read_bytes()))
        self.assertEqual([{"placeId": "market", "sectorIds": ["lookout", "riverside"]}], snapshot["clusters"])
        self.assertEqual([], snapshot["comparison"]["clusters"])
        self.assertEqual(14, next(s["count"] for s in snapshot["sectors"] if s["id"] == "meadow"))
        suppressed = next(s for s in snapshot["sectors"] if s["id"] == "hill")
        self.assertIsNone(suppressed["count"])
        self.assertIsNone(suppressed["zone"])
        self.assertEqual("suppressed", suppressed["status"])
        with self.assertRaises(ValueError):
            self.intake.published_path("../../case", DEMO_SYNDROME)
        graph = relate.connect(str(release), read_only=True)
        try:
            keys = graph.execute("MATCH (n) RETURN labels(n) AS labels, keys(n) AS keys").data()
            self.assertEqual({"Sector", "Place", "Publication"}, {k for row in keys for k in row["labels"]})
            all_keys = {k for row in keys for k in row["keys"]}
            self.assertTrue(all_keys <= {"id", "name", "x", "y", "count", "status", "zone",
                                         "week", "syndrome", "version"})
            with self.assertRaises(relate.DatabaseError):
                graph.execute("CREATE (:Test)")
        finally:
            graph.close()
        output = self.root / "exports/pub.json"
        export_fixture(release, output)
        self.assertEqual(snapshot, json.loads(output.read_text("utf-8")))

    def test_count_cannot_override_contributor_threshold_or_missing_history(self):
        for b in self.batches:
            changes = {"week": "2026-W47"}
            if b.sector == "riverside":
                changes["contributors"] = 1
            self.intake.accept(b.model_copy(update=changes))
        target = publish(self.intake, "2026-W47", DEMO_SYNDROME)
        cells = {s["id"]: s for s in read_publication(target)["sectors"]}
        self.assertIsNone(cells["riverside"]["count"])
        self.assertEqual("suppressed", cells["riverside"]["status"])
        self.assertEqual("insufficient", cells["lookout"]["status"])

    def test_validation(self):
        base = self.batches[0].model_dump()
        for change in ({"person": "never store"}, {"version": True}, {"count": -1},
                       {"week": "2025-W00"}, {"week": "2026-W99"},
                       {"contributors": 0}, {"count": "12"}, {"synthetic": 1},
                       {"partition": "unbounded-cohort"}, {"sector": "../files"}):
            with self.subTest(change=change), self.assertRaises(ValidationError):
                Batch.model_validate({**base, **change})
        self.assertEqual("2020-W53", check_week("2020-W53"))
        with self.assertRaises(ValueError):
            check_week("2021-W53")

    def test_api_authorization_safe_errors_and_publication(self):
        self.intake.accept(self.batches[0])
        app = create_app(self.root, "test-local-credential")
        self.assertEqual(404, asyncio.run(http(app, "GET", "/api/publication"))[0])
        base = self.batches[0].model_dump()
        self.assertEqual(401, asyncio.run(http(app, "PUT", "/api/batches", body=base))[0])
        status, response = asyncio.run(http(app, "PUT", "/api/batches", token="test-local-credential",
                                            body={**base, "name": "PRIVATE-MARKER"}))
        self.assertEqual(422, status)
        self.assertNotIn("PRIVATE-MARKER", str(response))
        for batch in self.batches:
            status, _ = asyncio.run(http(app, "PUT", "/api/batches", token="test-local-credential",
                                         body=batch.model_dump()))
            self.assertEqual(200, status)
        status, published = asyncio.run(http(app, "POST", f"/api/publications/{DEMO_WEEK}/febrile",
                                             token="test-local-credential"))
        self.assertEqual(200, status)
        status, snapshot = asyncio.run(http(app, "GET", "/api/publication"))
        self.assertEqual((200, published), (status, snapshot))
        self.assertEqual(404, asyncio.run(http(app, "GET", "/api/publication", query=b"week=2026-W47"))[0])
        self.assertEqual(422, asyncio.run(http(app, "GET", "/api/publication", query=b"week=BAD"))[0])
        self.assertEqual(403, asyncio.run(http(create_app(self.root), "PUT", "/api/batches",
                                               body=base, token="test-local-credential"))[0])

    def test_first_start_seals_demo_before_any_reader_sees_it(self):
        app = create_app(self.root, "test-local-credential")
        status, before = asyncio.run(http(app, "GET", "/api/publication"))
        self.assertEqual(200, status)
        changed = self.batches[0].model_dump() | {"version": 2, "count": 13}
        self.assertEqual(409, asyncio.run(http(app, "PUT", "/api/batches",
                                              token="test-local-credential", body=changed))[0])
        restarted = create_app(self.root, "test-local-credential")
        self.assertEqual(before, asyncio.run(http(restarted, "GET", "/api/publication"))[1])

    def test_legacy_archive_is_translated_without_reseeding_or_exposing_small_counts(self):
        archive = self.root / "published" / "2026-W46_febril"
        archive.mkdir(parents=True)
        sample = ROOT / "backend/stores/2026-W46_febrile"
        for filename in ("graph.json", "manifest.json"):
            shutil.copyfile(sample / filename, archive / filename)
        old_sectors = {"riverside": "ribera", "lookout": "mirador", "meadow": "prado", "hill": "loma"}
        graph = relate.connect(str(archive))
        try:
            graph.autocommit = False
            graph.execute("MATCH (s:Sector {id:'riverside'}) SET s.count=26")
            for new, old in old_sectors.items():
                graph.execute("MATCH (s:Sector {id:$new}) SET s.id=$old, s.name=$name",
                              {"new": new, "old": old, "name": old.title()})
            graph.execute("MATCH (p:Place {id:'market'}) SET p.id='mercado', p.name='Mercado Central'")
            graph.execute("MATCH (p:Place {id:'school'}) SET p.id='colegio', p.name='Colegio del Sur'")
            graph.execute("MATCH (w:Publication) SET w.syndrome='febril'")
            graph.commit()
        finally:
            graph.close()
        original = (archive / "graph.json").read_bytes()
        with self.intake.writer() as db:
            db.execute("PRAGMA user_version=0")

        app = create_app(self.root)
        status, release = asyncio.run(http(app, "GET", "/api/publication"))
        self.assertEqual(200, status)
        self.assertEqual("febrile", release["syndrome"])
        cells = {s["id"]: s for s in release["sectors"]}
        self.assertEqual(("Riverside", 26), (cells["riverside"]["name"], cells["riverside"]["count"]))
        self.assertIsNone(cells["hill"]["count"])
        self.assertEqual([{"placeId": "market", "sectorIds": ["lookout", "riverside"]}], release["clusters"])
        self.assertEqual([], release["comparison"]["clusters"])
        self.assertEqual((200, release), asyncio.run(http(app, "GET", "/api/publication",
                                                         query=b"syndrome=febril")))
        self.assertEqual(original, (archive / "graph.json").read_bytes())

    def test_legacy_pending_cohort_keeps_totals_versions_and_idempotence(self):
        with self.intake.writer() as db:
            db.execute("PRAGMA user_version=0")
            db.execute("INSERT INTO batches VALUES (?,?,?,?,?,?,?)",
                       ("2026-W47", "respiratorio", "prado", "a", 3, 17, 8))
        intake = Intake(self.root)
        old_payload = dict(week="2026-W47", syndrome="respiratorio", sector="prado", partition="a",
                           version=3, count=17, contributors=8, synthetic=True)
        normalized = Batch.model_validate(old_payload)
        self.assertEqual(("respiratory", "meadow"), (normalized.syndrome, normalized.sector))
        self.assertEqual("unchanged", intake.accept(normalized))
        self.assertEqual("accepted", intake.accept(normalized.model_copy(update={"version": 4, "count": 18})))
        with intake.writer() as db:
            rows = db.execute("SELECT syndrome,sector,version,count FROM batches").fetchall()
        self.assertEqual([("respiratory", "meadow", 4, 18)], rows)


if __name__ == "__main__":
    unittest.main()

