"""Public read projection. Writes require an explicit token and close weekly batches."""
import secrets
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .archive import list_releases, seed_examples
from .exchange import exchange_router
from .domain import Batch, Conflict, DEMO_SYNDROME, DEMO_WEEK, MIN_CASES, MIN_CONTRIBUTORS, Unpublished
from .intake import Intake
from .publication import publish, read_publication
from .scenario import ScenarioRequest, run_scenario

def create_app(root: Path, token: str | None = None, *, web: Path | None = None) -> FastAPI:
    app = FastAPI(title="Ramas · sector publications", version="0.1.0")
    if web is not None:
        from .web import mount_web
        mount_web(app, web, root)
    app.include_router(exchange_router(root / "private-exchange"))
    intake = Intake(root)
    seed_examples(intake)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request, _exc):
        # FastAPI's usual detail may echo untrusted submitted fields verbatim.
        return JSONResponse(status_code=422, content={"detail": "Invalid aggregate fields."})

    @app.exception_handler(Conflict)
    async def conflict(_request, exc):
        return JSONResponse(status_code=409, content={"detail": str(exc)})

    @app.exception_handler(Unpublished)
    async def missing(_request, exc):
        return JSONResponse(status_code=404, content={"detail": str(exc)})

    def require_token(authorization: str | None = Header(default=None)):
        if not token:
            raise HTTPException(403, "HTTP ingestion is disabled.")
        expected = f"Bearer {token}".encode()
        if not secrets.compare_digest((authorization or "").encode(), expected):
            raise HTTPException(401, "Invalid authorization.", headers={"WWW-Authenticate": "Bearer"})

    @app.get("/api/metadata")
    def metadata():
        return {"engine": "Relate", "formatVersion": 1, "synthetic": True,
                "minimumCases": MIN_CASES, "minimumContributingHouseholds": MIN_CONTRIBUTORS,
                "defaultWeek": DEMO_WEEK, "defaultSyndrome": DEMO_SYNDROME,
                "geography": "fictional", "publicationPolicy": "weekly-immutable"}

    @app.get("/api/publication")
    def get_publication(week: str = DEMO_WEEK, syndrome: str = DEMO_SYNDROME):
        try:
            path = intake.published_path(week, syndrome)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        return read_publication(path)

    @app.get("/api/publications")
    def catalogue():
        return {"releases": list_releases(intake)}

    @app.put("/api/batches", dependencies=[Depends(require_token)])
    def accept(batch: Batch):
        return {"status": intake.accept(batch)}

    @app.post("/api/scenarios/weekly-signal")
    def weekly_signal(request: ScenarioRequest):
        return run_scenario(request.variant)

    @app.post("/api/publications/{week}/{syndrome}", dependencies=[Depends(require_token)])
    def release(week: str, syndrome: str):
        try:
            path = publish(intake, week, syndrome)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        return read_publication(path)

    return app

