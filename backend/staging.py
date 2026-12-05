"""Stage already-filtered graphs beside their final release with matching inherited permissions."""
import shutil
import tempfile
from contextlib import contextmanager
from pathlib import Path
from uuid import uuid4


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
            staged.rename(destination)
        finally:
            if staged.exists():
                shutil.rmtree(staged)
