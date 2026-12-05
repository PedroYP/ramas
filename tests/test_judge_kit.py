"""Check the same ZIP the judges receive after a production build."""
import json
import shutil
import subprocess
import sys
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import relate

from backend.publication import read_publication


ROOT = Path(__file__).resolve().parents[1]
PACKAGER = Path("scripts/package-judge.py")
KIT = Path("var/releases/ramas-judge-kit.zip")


class JudgeKitTests(unittest.TestCase):
    def test_packaged_stores_match_the_published_demonstrations(self):
        subprocess.run([sys.executable, str(PACKAGER)], cwd=ROOT, check=True)
        with TemporaryDirectory() as directory, ZipFile(ROOT / KIT) as archive:
            archive.extractall(directory)
            release = Path(directory)
            family_query = (release / "stores/family-paths.cypher").read_text(encoding="utf-8")
            with closing(relate.connect(str(release / "stores/family-demo.rl"), read_only=True)) as graph:
                rows = graph.execute(family_query, {"subject": "rosa"}).data()
            self.assertEqual(len(rows), 8)
            self.assertEqual({row["up"][0] for row in rows if row["id"] == "ana"}, {"elena", "mateo"})
            self.assertFalse(any(row["id"] == "luis" for row in rows))
            publication = read_publication(release / "backend/stores/2026-W46_febrile")
            self.assertEqual(publication, json.loads(archive.read("dist/data/publication.json")))

    def test_private_drafts_are_excluded_even_if_tracked(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root / PACKAGER.parent).mkdir()
            shutil.copyfile(ROOT / PACKAGER, root / PACKAGER)
            drafts = ("docs/Ramas — Project Charter.docx", "docs/Ramas Product Plan v1.1.docx")
            public = ("docs/clinical-review.md", "docs/judge-walkthrough.md", "eval/family-validation.md")
            for name in (*drafts, *public, "dist/index.html", "dist/sw.js",
                         "dist/relate/relate_bg.wasm", "dist/data/publication.json"):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("fixture", encoding="utf-8")
            subprocess.run(["git", "init", "--quiet"], cwd=root, check=True)
            subprocess.run(["git", "add", "-f", "--", *drafts], cwd=root, check=True)
            subprocess.run([sys.executable, str(PACKAGER)], cwd=root, check=True)
            with ZipFile(root / KIT) as archive:
                self.assertTrue(set(public).issubset(archive.namelist()))
                self.assertTrue(set(drafts).isdisjoint(archive.namelist()))
            shutil.copyfile(root / drafts[0], root / "dist" / Path(drafts[0]).name)
            result = subprocess.run([sys.executable, str(PACKAGER)], cwd=root, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b"Remove the private draft", result.stderr)
