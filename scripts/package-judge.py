"""Package the source, judging materials and built PWA without local runtime data."""
import re
from pathlib import Path
from subprocess import check_output
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (
    ".env.example", ".gitattributes", ".github", ".gitignore", ".mcp.json", "AGENTS.md", "LICENSE", "README.md", "backend",
    "docs", "eval", "index.html", "package-lock.json", "package.json", "playwright.config.js",
    "public", "scripts", "src", "stores", "tests", "vite.config.js",
)

# Exclude local planning drafts even if someone has already added one to Git.
PRIVATE_DRAFT = re.compile(r"\b(project charter|product plan|plan de producto)\b")


def is_private_draft(path):
    words = re.sub(r"[\W_]+", " ", path.stem.casefold())
    return PRIVATE_DRAFT.search(words) is not None


def main():
    dist = ROOT / "dist"
    for name in ("index.html", "sw.js", "relate/relate_bg.wasm", "data/publication.json"):
        if not (dist / name).is_file():
            raise SystemExit("Build Ramas first with npm run build.")
    listed = check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", *SOURCE],
        cwd=ROOT,
    )
    listed_paths = (ROOT / name.decode("utf-8") for name in listed.split(b"\0") if name)
    paths = {path for path in listed_paths if path.is_file() and not is_private_draft(path)}
    for path in dist.rglob("*"):
        if not path.is_file():
            continue
        if is_private_draft(path):
            # The offline worker may already reference this file in its precache.
            raise SystemExit(f"Remove the private draft from the public build and rebuild: {path.name}")
        paths.add(path)
    output = ROOT / "var" / "releases" / "ramas-judge-kit.zip"
    output.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=output.parent, suffix=".zip", delete=False) as staging:
        temp = Path(staging.name)
    try:
        with ZipFile(temp, "w", compression=ZIP_DEFLATED, compresslevel=6) as archive:
            for path in sorted(paths):
                if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                    raise ValueError(f"Unexpected file outside the release sources: {path.name}")
                archive.write(path, path.relative_to(ROOT).as_posix())
        with ZipFile(temp) as archive:
            broken = archive.testzip()
            if broken:
                raise ValueError(f"Corrupt archive member: {broken}")
        temp.replace(output)
    finally:
        temp.unlink(missing_ok=True)
    print(f"{output} ({len(paths)} files, {output.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
