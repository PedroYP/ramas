"""Release a filtered Relate JSON store and query it for both map states."""
import shutil
from contextlib import closing
from pathlib import Path
from statistics import quantiles

import relate

from .domain import (
    BASELINES, DEMO_SYNDROME, DEMO_WEEK, EDGES, LEGACY_SYNDROMES, MIN_CASES, MIN_CONTRIBUTORS,
    PLACES, REMOVE_EDGE, SECTORS, Unpublished,
)
from .intake import Intake
from .staging import release_staging_directory

EMPTY_STORE = Path(__file__).with_name("empty-store")

# Only the public graph is present here. An edge exclusion changes the traversal
# in the query; reports, counts, and the underlying adjacency stay untouched.
CLUSTERS = """
MATCH (s:Sector)-[:USES]->(p:Place)
WHERE s.status = 'alert' AND NOT (s.id = $excludedSector AND p.id = $excludedPlace)
WITH p, collect(DISTINCT s.id) AS sectors
WHERE size(sectors) >= 2
RETURN p.id AS placeId, sectors AS sectorIds ORDER BY placeId
"""


def _write_graph(path, week, syndrome, totals):
    # The Python binding automatically inherits a directory's codec. Both files
    # come from a clean empty store created by the pinned official Relate CLI.
    for filename in ("manifest.json", "graph.json"):
        shutil.copyfile(EMPTY_STORE / filename, path / filename)
    with closing(relate.connect(str(path))) as graph:
        graph.autocommit = False
        graph.execute("CREATE (:Publication {week:$week, syndrome:$syndrome, version:1})",
                      {"week": week, "syndrome": syndrome})
        for sector, count, contributors in totals:
            name, x, y = SECTORS[sector]
            safe = count >= MIN_CASES and contributors >= MIN_CONTRIBUTORS
            status = "suppressed"
            zone = None
            if safe:
                # Only the demo week has validated synthetic historical inputs.
                if (week, syndrome) == (DEMO_WEEK, DEMO_SYNDROME):
                    q1, median, q3 = quantiles(BASELINES[sector], n=4, method="inclusive")
                    zone = ("success" if count <= q1 else "safety" if count <= median
                            else "alarm" if count <= q3 else "epidemic")
                    status = "alert" if zone in ("alarm", "epidemic") else "baseline"
                else:
                    status = "insufficient"
            graph.execute(
                "CREATE (:Sector {id:$id, name:$name, x:$x, y:$y, count:$count, "
                "status:$status, zone:$zone})",
                {"id": sector, "name": name, "x": x, "y": y,
                 "count": count if safe else None, "status": status, "zone": zone},
            )
        for place, (name, x, y) in PLACES.items():
            graph.execute("CREATE (:Place {id:$id,name:$name,x:$x,y:$y})",
                          {"id": place, "name": name, "x": x, "y": y})
        for sector, place in EDGES:
            graph.execute("MATCH (s:Sector {id:$sector}), (p:Place {id:$place}) "
                          "CREATE (s)-[:USES]->(p)", {"sector": sector, "place": place})
        graph.commit()


def publish(intake: Intake, week: str, syndrome: str) -> Path:
    with intake.writer() as db:
        return publish_locked(intake, db, week, syndrome)


def publish_locked(intake: Intake, db, week: str, syndrome: str) -> Path:
    syndrome = LEGACY_SYNDROMES.get(syndrome, syndrome)
    destination = intake.published_path(week, syndrome)
    if destination.is_dir():
        return destination
    rows = intake.totals(db, week, syndrome)
    # Only immutable sector-week keys can be selected through the API. The
    # staged sibling contains already-filtered data and is never an endpoint.
    with release_staging_directory(destination) as graph_dir:
        _write_graph(graph_dir, week, syndrome, rows)
        read_publication(graph_dir)
    return destination


def read_publication(path: Path) -> dict:
    if not path.is_dir():
        raise Unpublished("This weekly publication is unavailable.")
    with closing(relate.connect(str(path), read_only=True)) as graph:
        release = graph.execute("MATCH (w:Publication) RETURN w.week AS week, "
                                "w.syndrome AS syndrome, w.version AS version").data()[0]
        sectors = graph.execute("MATCH (s:Sector) RETURN s.id AS id,s.name AS name,"
                                "s.x AS x,s.y AS y,s.count AS count,s.status AS status,"
                                "s.zone AS zone ORDER BY id").data()
        places = graph.execute("MATCH (p:Place) RETURN p.id AS id,p.name AS name,"
                               "p.x AS x,p.y AS y ORDER BY id").data()
        edges = graph.execute("MATCH (s:Sector)-[:USES]->(p:Place) RETURN s.id AS sectorId,"
                              "p.id AS placeId ORDER BY sectorId, placeId").data()

        def clusters(exclude_sector="", exclude_place=""):
            result = graph.execute(CLUSTERS, {"excludedSector": exclude_sector,
                                               "excludedPlace": exclude_place}).data()
            return [{"placeId": row["placeId"], "sectorIds": sorted(row["sectorIds"])}
                    for row in result]

        return {
            **release, "synthetic": True, "sectors": sectors, "places": places, "edges": edges,
            "clusters": clusters(),
            "comparison": {"removeEdge": dict(REMOVE_EDGE),
                           "clusters": clusters(REMOVE_EDGE["sectorId"], REMOVE_EDGE["placeId"])},
        }

