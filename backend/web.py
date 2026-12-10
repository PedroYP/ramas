"""Serve the packaged English PWA alongside its API on the same origin."""
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, Response
from fastapi.staticfiles import StaticFiles


PUBLIC_DIRECTORIES = ("assets", "brand", "data", "licenses", "relate")
ROOT_ASSETS = {"app.webmanifest", "ramas-mark.svg", "ramas-192.png", "ramas-512.png"}
DEPLOYMENT_META = '<meta name="ramas-api" content="same-origin">'


def mount_web(app: FastAPI, directory: Path, private_data: Path):
    directory = directory.resolve()
    private_data = private_data.resolve()
    if directory.is_relative_to(private_data) or private_data.is_relative_to(directory):
        raise ValueError("The web build and private runtime must be separate directories.")

    for name in ("index.html", "sw.js", "app.webmanifest", "relate/relate_bg.wasm"):
        path = directory / name
        if not path.is_file() or not path.resolve().is_relative_to(directory):
            raise ValueError("Choose a Ramas production build generated with npm run build.")
    for name in PUBLIC_DIRECTORIES:
        path = directory / name
        if not path.is_dir() or path.resolve() != path:
            raise ValueError("The Ramas build is missing its packaged " + name + " directory.")
        app.mount("/" + name, StaticFiles(directory=path), name="web-" + name)

    shell = (directory / "index.html").read_text(encoding="utf-8")
    if "</head>" not in shell:
        raise ValueError("The built app is missing its document head.")
    shell = shell.replace("</head>", DEPLOYMENT_META + "\n</head>", 1)
    # A changed worker script refreshes the cached shell when an origin switches deployment.
    worker = (directory / "sw.js").read_text(encoding="utf-8") + "\n// Ramas same-origin API\n"
    revalidate = {"Cache-Control": "no-cache"}
    static = StaticFiles(directory=directory)

    @app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
    @app.api_route("/index.html", methods=["GET", "HEAD"], include_in_schema=False)
    def index():
        return HTMLResponse(shell, headers=revalidate)

    @app.api_route("/sw.js", methods=["GET", "HEAD"], include_in_schema=False)
    def service_worker():
        return Response(worker, media_type="text/javascript", headers=revalidate)

    async def root_asset(request: Request):
        return await static.get_response(request.url.path.rsplit("/", 1)[-1], request.scope)

    for filename in sorted(ROOT_ASSETS):
        app.add_api_route("/" + filename, root_asset, methods=["GET", "HEAD"], include_in_schema=False)
