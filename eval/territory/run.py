"""Rebuild or check the aggregate-only territory evaluation offline."""
import argparse
import json
import sys
from importlib.metadata import version
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import iquitos
import synthetic


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare the recomputed result with the archived JSON.")
    args = parser.parse_args()
    if sys.version_info[:2] != (3, 12) or version("relate-db") != "1.6.0":
        parser.error("Use CPython 3.12 and the project dependency relate-db==1.6.0 to reproduce this run.")
    report = {"python": "3.12", "relate_db": version("relate-db"), "iquitos": iquitos.evaluate(),
              "synthetic": synthetic.evaluate()}
    output = Path(__file__).with_name("results.json")
    encoded = json.dumps(report, indent=2, allow_nan=False) + "\n"
    if args.check:
        if output.read_text(encoding="utf-8") != encoded:
            raise SystemExit("Territory benchmark differs from the archived result.")
        print("Territory evaluation reproduced.")
    else:
        output.write_text(encoded, encoding="utf-8", newline="\n")
        print(f"Wrote {output.name} with {report['iquitos']['rows']} historical weeks and "
              f"{report['synthetic']['held_out_seasons']} held-out fictional seasons.")


if __name__ == "__main__":
    main()
