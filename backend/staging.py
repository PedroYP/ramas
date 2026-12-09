"""Stage already-filtered graphs beside their final release with matching inherited permissions."""
import shutil
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4

RENAME_ATTEMPTS = 10


def _rename_with_retry(source: Path, destination: Path) -> None:
    # Windows antivirus and indexing services can briefly hold a handle on a
    # directory that was just written, so the first rename may be refused.
    for attempt in range(RENAME_ATTEMPTS):
        try:
            source.rename(destination)
            return
        except PermissionError:
            if attempt == RENAME_ATTEMPTS - 1:
                raise
            time.sleep(min(0.05 * 2 ** attempt, 0.5))


@contextmanager
def release_staging_directory(destination: Path):
    parent = destination.parent
    parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=parent.parent) as temporary:
        working = Path(temporary) / "graph"
        working.mkdir()
        yield working
        # Windows gives TemporaryDirectory an owner-only DACL. Copy the closed
        # checkpoint into a normally created sibling, including all native WAL
        # sentinels. Only this inherited-ACL copy is renamed into public view.
        # It has also never been opened or mapped by the native engine.
        staged = parent / f".pending-{uuid4().hex}"
        staged.mkdir()
        try:
            shutil.copytree(working, staged, dirs_exist_ok=True, copy_function=shutil.copyfile)
            _rename_with_retry(staged, destination)
        finally:
            if staged.exists():
                shutil.rmtree(staged)
