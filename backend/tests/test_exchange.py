"""Exercise reader, reviewer and owner permissions through the same HTTP API as the UI."""
import asyncio
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from backend.api import create_app
from backend.tests.test_release import http


class ExchangeTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.app = create_app(Path(temporary.name))
        self.envelope = "A" * 60

    def call(self, method, path, **kwargs):
        return asyncio.run(http(self.app, method, path, **kwargs))

    def issue(self, kind, allow=False):
        status, keys = self.call("POST", "/exchange", body={
            "kind": kind, "hours": 1, "ciphertext": self.envelope,
            "synthetic": True, "allowResponse": allow
        })
        self.assertEqual(status, 201)
        return "/exchange/" + keys["id"], keys

    def test_read_only_visit_and_revocation(self):
        path, keys = self.issue("visit")
        self.assertEqual(self.call("GET", path, token=keys["reader"])[1]["ciphertext"], self.envelope)
        self.assertEqual(self.call("GET", path + "/status", token=keys["reader"])[0], 404)
        reply = {"decision": "accepted", "ciphertext": self.envelope}
        self.assertEqual(self.call("PUT", path + "/response", token=keys["reader"], body=reply)[0], 403)
        self.assertEqual(self.call("DELETE", path, token=keys["manager"])[0], 204)
        self.assertEqual(self.call("GET", path, token=keys["reader"])[0], 404)

    def test_invitation_can_only_be_answered_once_and_expires(self):
        path, keys = self.issue("invitation")
        body = {"decision": "declined", "ciphertext": self.envelope}
        self.assertEqual(self.call("PUT", path + "/response", token=keys["reader"], body=body)[0], 200)
        self.assertEqual(self.call("PUT", path + "/response", token=keys["reader"], body=body)[0], 409)
        self.assertEqual(self.call("GET", path, token=keys["reader"])[0], 410)
        self.assertEqual(self.call("GET", path + "/status", token=keys["manager"])[1]["decision"], "declined")
        with patch("backend.exchange.time.time", return_value=keys["expires"]+1):
            self.assertEqual(self.call("GET", path + "/status", token=keys["manager"])[0], 404)
