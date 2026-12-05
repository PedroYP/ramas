"""Paired review queues for fictional weekly aggregate counts and declared places."""
from collections import Counter, defaultdict
from contextlib import closing
from dataclasses import dataclass
from itertools import combinations
from math import pi, sin
from random import Random
from statistics import mean, median, quantiles

import relate

from backend.publication import CLUSTERS


WEEKS = 52
SECTORS = range(8)
PAIRS = tuple(combinations(SECTORS, 2))
NEIGHBORS = tuple((a, b) for a, b in PAIRS if abs(a // 4 - b // 4) + abs(a % 4 - b % 4) == 1)
METHODS = ("sector_channel", "adjacency", "shared_place", "shared_place_edge_removed")
CONDITIONS = ("shared_place_event", "neighbor_only_event", "quiet", "falling_participation", "busy_hub")
CALIBRATION_SEEDS = range(100, 112)
EVALUATION_SEEDS = range(500, 524)
REPEATS = 3
WEEK_BUDGET = 2
NEGATIVE = float("-inf")


@dataclass
class City:
    participation: list
    background: list
    phase: float
    full: dict
    ablated: dict
    pair: tuple
    neighbor: tuple
    hub: tuple
    reference: dict


def pair_places(graph, sizes, excluded_sector="", excluded_place=""):
    rows = graph.execute(CLUSTERS, {"excludedSector":excluded_sector, "excludedPlace":excluded_place}).data()
    result = defaultdict(list)
    for row in rows:
        place = row["placeId"]
        for pair in combinations(sorted(int(s) for s in row["sectorIds"]), 2):
            result[pair].append(place)
    return {pair: min(places, key=lambda name: (sizes[name], name)) for pair, places in result.items()}


def create_city(seed):
    rng = Random(seed)
    while True:
        dedicated = rng.choice([pair for pair in PAIRS if pair not in NEIGHBORS])
        sites = {"focus": dedicated, "hub": tuple(rng.sample(list(SECTORS), 5))}
        for n in range(3):
            sites[f"site-{n}"] = tuple(rng.sample(list(SECTORS), 3))
        shared = set().union(*(set(combinations(sorted(users), 2)) for users in sites.values()))
        neighbor_only = [pair for pair in NEIGHBORS if pair not in shared]
        if neighbor_only:
            break
    with closing(relate.connect()) as graph:
        graph.autocommit = False
        for s in SECTORS:
            graph.execute("CREATE (:Sector {id:$id,status:'alert'})", {"id":str(s)})
        for place, users in sites.items():
            graph.execute("CREATE (:Place {id:$id})", {"id":place})
            for s in users:
                graph.execute("MATCH (s:Sector {id:$s}), (p:Place {id:$p}) CREATE (s)-[:USES]->(p)",
                              {"s":str(s), "p":place})
        graph.commit()
        sizes = {p:len(users) for p, users in sites.items()}
        full = pair_places(graph, sizes)
        ablated = pair_places(graph, sizes, str(dedicated[0]), "focus")
        if full.get(dedicated) != "focus" or ablated.get(dedicated) == "focus":
            raise ValueError("Native graph counterfactual did not remove the named connector.")
    city = City([rng.randrange(45, 81) for _ in SECTORS], [rng.uniform(.09, .19) for _ in SECTORS],
                rng.uniform(0, 2*pi), full, ablated, dedicated, rng.choice(neighbor_only), sites["hub"], {})
    historical = defaultdict(list)
    for _ in range(9):
        for week in range(WEEKS):
            for sector in SECTORS:
                _, published = sample_cell(city, rng, week, sector)
                if published is not None:
                    historical[week, sector].append(published)
    city.reference = {cell: quantiles(values, n=4, method="inclusive") for cell, values in historical.items()
                      if len(values) >= 5}
    return city


def sample_cell(city, rng, week, sector, coverage=1, extra=0):
    if rng.random() < .025:
        return "missing", None
    households = round(max(0, rng.gauss(city.participation[sector], 5)) * coverage)
    if households == 0:
        return "missing", None
    frequency = city.background[sector] * (1 + .28 * sin((2*pi*week/WEEKS) + city.phase))
    count = rng.binomialvariate(households, frequency) + extra
    count = min(count, households)
    if count == 0:
        return "observed_zero", None
    return ("suppressed", None) if count < 5 else ("published", count)


@dataclass(frozen=True)
class Observation:
    week: int
    truth: tuple | None
    scores: dict


@dataclass
class Season:
    city: int
    condition: str
    start: int
    rows: list
    cells: Counter


def simulate(city, city_id, rng, condition):
    start = rng.randint(7, 43)
    pair = city.pair if condition == "shared_place_event" else city.neighbor
    cells = Counter()
    rows = []
    for week in range(WEEKS):
        active = start <= week < start + 4
        truth = pair if active and condition in CONDITIONS[:2] else None
        excess = {}
        for sector in SECTORS:
            coverage = .28 if condition == "falling_participation" and week >= start and sector % 2 == 0 else 1
            increment = (5 + 2 * (week-start)) if truth and sector in truth else 0
            if active and condition == "busy_hub" and sector == city.hub[(week-start) % len(city.hub)]:
                increment += 13  # Sequential one-sector reporting spikes; no common event is injected.
            state, count = sample_cell(city, rng, week, sector, coverage, increment)
            cells[state] += 1
            baseline = city.reference.get((week, sector))
            if count is not None and baseline and count > baseline[1]:
                excess[sector] = (count - baseline[1]) / max(2, baseline[2] - baseline[0])
        # Weekly sectors and scores are identical inputs to all four review queues.
        scores = {}
        ranked = []
        for a, b in PAIRS:
            tie = rng.random() * 1e-6
            if a in excess and b in excess:
                ranked.append((min(excess[a], excess[b]) + tie, (a, b)))
        ranked.sort(reverse=True)
        for name, candidates in zip(METHODS, (PAIRS, NEIGHBORS, city.full, city.ablated), strict=True):
            score, selected = next(((s, p) for s, p in ranked if p in candidates), (NEGATIVE, None))
            place = candidates.get(selected) if isinstance(candidates, dict) else None
            scores[name] = (score, selected, place)
        rows.append(Observation(week, truth, scores))
    return Season(city_id, condition, start, rows, cells)


def thresholds(seasons, budget):
    """Select a threshold awarding exactly the requested number of event-free review weeks."""
    cutoffs = {}
    for method in METHODS:
        ranked = sorted((row.scores[method][0] for s in seasons for row in s.rows if row.truth is None),
                        reverse=True)
        if not ranked[budget-1] > ranked[budget] > NEGATIVE:
            raise ValueError("Ambiguous or unreachable false-review budget.")
        cutoffs[method] = (ranked[budget-1] + ranked[budget]) / 2
    return cutoffs


def season_result(season, method, threshold):
    result = Counter(seasons=1, target_weeks=sum(r.truth is not None for r in season.rows))
    first = None
    for row in season.rows:
        score, selected, connector = row.scores[method]
        if score < threshold:
            continue
        result["reviews"] += 1
        if row.truth is None:
            result["null_week_reviews"] += 1
        elif row.truth != selected:
            result["wrong_pair_reviews"] += 1
        else:
            result["correct_pair_weeks"] += 1
            if season.condition == "shared_place_event":
                result["correct_place_weeks"] += int(connector == "focus")
            if first is None:
                first = row.week - season.start
    if result["target_weeks"]:
        result["events"] += 1
        if first is not None:
            result["found_events"] += 1
            result["delay_" + str(first)] += 1
    if season.condition == "shared_place_event":
        result["connector_target_weeks"] = result["target_weeks"]
    return result


def rate(numerator, denominator):
    return round(numerator / denominator, 4) if denominator else None


def summarize(total, method):
    delays = [n for n in range(4) for _ in range(total[f"delay_{n}"])]
    false = total["reviews"] - total["correct_pair_weeks"]
    return {"seasons":total["seasons"], "target_weeks":total["target_weeks"], "reviews":total["reviews"],
            "correct_pair_weeks":total["correct_pair_weeks"], "null_week_reviews":total["null_week_reviews"],
            "wrong_pair_reviews":total["wrong_pair_reviews"], "events":total["events"],
            "events_detected":total["found_events"], "pair_precision":rate(total["correct_pair_weeks"], total["reviews"]),
            "pair_recall":rate(total["correct_pair_weeks"], total["target_weeks"]),
            "false_reviews_per_season":rate(false, total["seasons"]),
            "connector_target_weeks":total["connector_target_weeks"],
            "correct_connector_weeks":total["correct_place_weeks"] if method in METHODS[2:] else None,
            "connector_recall":rate(total["correct_place_weeks"], total["connector_target_weeks"])
                               if method in METHODS[2:] else None,
            "median_weeks_to_correct_pair_among_detected": median(delays) if delays else None}


def compare(seasons, cutoffs):
    output = {}
    for method, threshold in cutoffs.items():
        by_condition = defaultdict(Counter)
        by_city = defaultdict(Counter)
        for season in seasons:
            result = season_result(season, method, threshold)
            by_condition[season.condition].update(result)
            by_city[season.city].update(result)
        totals = sum(by_city.values(), Counter())
        overall = summarize(totals, method)
        # Cluster bootstrap preserves repeated conditions and weeks of the same city.
        rng = Random(8841)
        samples = defaultdict(list)
        for _ in range(500):
            draw = sum(rng.choices(list(by_city.values()), k=len(by_city)), Counter())
            metrics = summarize(draw, method)
            for key in ("pair_precision", "pair_recall", "false_reviews_per_season", "connector_recall"):
                if metrics[key] is not None:
                    samples[key].append(metrics[key])
        output[method] = {"overall":overall, "city_bootstrap_95_percent":{
            key:[round(quantiles(values, n=40, method="inclusive")[i], 4) for i in (0, 38)]
            for key, values in samples.items()},
            "by_condition":{key:summarize(counts, method) for key, counts in by_condition.items()}}
    return output


def evaluate():
    calibration = []
    held_out = []
    for seed in list(CALIBRATION_SEEDS) + list(EVALUATION_SEEDS):
        city = create_city(seed)
        rng = Random(seed + 8700)
        if seed in CALIBRATION_SEEDS:
            for _ in range(2):
                calibration.extend(simulate(city, seed, rng, condition) for condition in CONDITIONS[2:])
        else:
            for _ in range(REPEATS):
                held_out.extend(simulate(city, seed, rng, condition) for condition in CONDITIONS)
    fixed = thresholds(calibration, WEEK_BUDGET * len(calibration))
    matched_budget = WEEK_BUDGET * len(held_out)
    matched = thresholds(held_out, matched_budget)
    return {"calibration_cities":list(CALIBRATION_SEEDS), "held_out_cities":list(EVALUATION_SEEDS),
            "calibration_seasons":len(calibration), "held_out_seasons":len(held_out),
            "weeks_per_season":WEEKS, "target_null_reviews_per_season":WEEK_BUDGET,
            "held_out_cell_states":dict(sorted(sum((s.cells for s in held_out), Counter()).items())),
            "prospective_thresholds":fixed, "held_out_at_locked_threshold":compare(held_out, fixed),
            "retrospective_matched_null_week_reviews":{
                "null_week_reviews_per_method": matched_budget,
                "results":{name:value["overall"] for name, value in compare(held_out, matched).items()}}}
