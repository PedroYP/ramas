"""Run the end-to-end suite against its own temporary weekly release and exchange."""
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

from backend.api import create_app

if __name__ == "__main__":
    with TemporaryDirectory(prefix="ramas-browser-") as directory:
        web = Path(__file__).resolve().parents[2] / "dist"
        uvicorn.run(create_app(Path(directory), web=web), host="127.0.0.1", port=8799, access_log=False)
