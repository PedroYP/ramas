import asyncio
import tempfile
import unittest
from pathlib import Path

from backend.api import create_app
from backend.tests.test_release import http


async def request_asset(app, path):
    events = []
    finished = asyncio.Event()
    request_received = False

    async def receive():
        nonlocal request_received
        if not request_received:
            request_received = True
            return {"type": "http.request", "body": b"", "more_body": False}
        await finished.wait()
        return {"type": "http.disconnect"}

    async def send(event):
        events.append(event)
        if event["type"] == "http.response.body" and not event.get("more_body", False):
            finished.set()

    await app({"type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
               "scheme": "http", "server": ("127.0.0.1", 8787), "client": ("127.0.0.1", 1234),
               "root_path": "", "method": "GET", "path": path, "query_string": b"", "headers": []}, receive, send)
    return events[0]["status"], dict(events[0]["headers"]), b"".join(e.get("body", b"") for e in events[1:])


class WebBuildTests(unittest.TestCase):
    def test_combined_origin_serves_only_public_build_paths_and_keeps_api_routes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            web = root / "build"
            for part in ("assets", "brand", "licenses", "relate", "data"):
                (web / part).mkdir(parents=True)
            files = {"index.html": b"<html><head></head></html>", "sw.js": b"// worker",
                     "app.webmanifest": b"{}", "assets/app.js": b"// app", "relate/relate_bg.wasm": b"wasm",
                     "operator-notes.txt": b"outside the public asset routes"}
            for name, data in files.items():
                (web / name).write_bytes(data)
            app = create_app(root / "runtime", web=web)
            for path in ("/", "/index.html"):
                status, headers, body = asyncio.run(request_asset(app, path))
                self.assertEqual(status, 200)
                self.assertEqual(headers[b"cache-control"], b"no-cache")
                self.assertIn(b'<meta name="ramas-api" content="same-origin">', body)
            self.assertNotIn(b"ramas-api", (web / "index.html").read_bytes())
            for name in ("sw.js", "app.webmanifest", "assets/app.js", "relate/relate_bg.wasm"):
                status, _, body = asyncio.run(request_asset(app, "/" + name))
                self.assertEqual(status, 200, name)
                self.assertIn(files[name], body)
            status, metadata = asyncio.run(http(app, "GET", "/api/metadata"))
            self.assertEqual((status, metadata["engine"]), (200, "Relate"))
            for path in ("/operator-notes.txt", "/runtime", "/private-exchange", "/api/missing"):
                self.assertEqual(asyncio.run(request_asset(app, path))[0], 404)
            api_only = create_app(root / "runtime")
            self.assertEqual(asyncio.run(request_asset(api_only, "/"))[0], 404)

    def test_build_and_private_runtime_must_be_disjoint(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for data, web in ((root, root), (root / "nested", root), (root, root / "nested")):
                with self.assertRaisesRegex(ValueError, "separate directories"):
                    create_app(data, web=web)
            with self.assertRaisesRegex(ValueError, "production build"):
                create_app(root / "private", web=root / "missing")
            self.assertEqual(list(root.iterdir()), [])
