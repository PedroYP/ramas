"""CLI for reproducible offline demo setup, release, export and local serving."""
import argparse
import json
import os
import tempfile
from pathlib import Path

from pydantic import ValidationError

from .api import create_app
from .archive import list_releases, seed_examples
from .demo import seed
from .domain import Batch, DEMO_SYNDROME, DEMO_WEEK, DomainError
from .intake import Intake
from .publication import publish, read_publication
from .scenario import VARIANTS, run_scenario

ROOT = Path(__file__).resolve().parents[1]


def export_fixture(source: Path, output: Path):
    write_json(read_publication(source), output)


def write_json(data: dict, output: Path):
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = tempfile.NamedTemporaryFile(dir=output.parent, mode="w", encoding="utf-8",
                                            newline="\n", delete=False)
    temp_path = Path(temporary.name)
    try:
        with temporary:
            json.dump(data, temporary, indent=2, ensure_ascii=False)
            temporary.write("\n")
        temp_path.replace(output)
    finally:
        temp_path.unlink(missing_ok=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--data", type=Path, default=ROOT / ".ramas-data")
    commands = cli.add_subparsers(dest="command", required=True)
    commands.add_parser("seed", help="Stage eight synthetic cohorts and publish the demo week.")
    archive = commands.add_parser("sample-catalog", help="Rebuild the portable weekly report catalogue.")
    archive.add_argument("--out", type=Path, default=ROOT / "public" / "data" / "archive")
    scenario = commands.add_parser("scenario", help="Rebuild one fictional week from daily check-ins.")
    scenario.add_argument("variant", choices=VARIANTS)
    scenario.add_argument("--out", type=Path)
    submit = commands.add_parser("ingest")
    submit.add_argument("file", type=Path, help="One synthetic aggregate batch in JSON.")
    release = commands.add_parser("publish")
    export = commands.add_parser("export", help="Export public JSON from a sealed Relate store.")
    for cmd in (release, export):
        cmd.add_argument("--week", default=DEMO_WEEK)
        cmd.add_argument("--syndrome", default=DEMO_SYNDROME)
    export.add_argument("--out", type=Path, default=ROOT / "public" / "data" / "publication.json")
    serve = commands.add_parser("serve")
    serve.add_argument("--port", type=int, default=8787)
    serve.add_argument("--web", type=Path, metavar="DIST",
                       help="Serve the built web application and the API on this loopback address.")
    args = cli.parse_args()
    try:
        if args.command == "serve":
            import uvicorn
            uvicorn.run(create_app(args.data, os.environ.get("RAMAS_INGEST_TOKEN"), web=args.web),
                        host="127.0.0.1", port=args.port, access_log=False)
        elif args.command == "seed":
            print(seed(args.data))
        elif args.command == "sample-catalog":
            with tempfile.TemporaryDirectory(prefix="ramas-catalog-") as sandbox:
                intake = Intake(Path(sandbox))
                seed_examples(intake)
                records = list_releases(intake)
                for item in records:
                    week, syndrome = item["week"], item["syndrome"]
                    if (week, syndrome) != (DEMO_WEEK, DEMO_SYNDROME):
                        export_fixture(intake.published_path(week, syndrome),
                                       args.out / f"{week}_{syndrome}.json")
                write_json({"releases": records}, args.out / "index.json")
                print(args.out / "index.json")
        elif args.command == "scenario":
            result = run_scenario(args.variant)
            if args.out:
                write_json(result, args.out)
                print(args.out)
            else:
                print(json.dumps(result, indent=2))
        else:
            intake = Intake(args.data)
            if args.command == "ingest":
                print(intake.accept(Batch.model_validate_json(args.file.read_bytes())))
            elif args.command == "publish":
                print(publish(intake, args.week, args.syndrome))
            else:
                export_fixture(intake.published_path(args.week, args.syndrome), args.out)
                print(args.out)
    except ValidationError:
        cli.exit(2, "Invalid synthetic aggregate fields.\n")
    except (DomainError, ValueError, OSError) as exc:
        cli.exit(2, f"{exc}\n")


if __name__ == "__main__":
    main()

