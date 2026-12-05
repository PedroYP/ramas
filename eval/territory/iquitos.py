"""Date-checked temporal benchmark for the CDC project Iquitos weekly totals."""
import csv
from collections import Counter, defaultdict
from datetime import date
from hashlib import sha256
from pathlib import Path
from statistics import mean, median, quantiles


SOURCE = Path(__file__).with_name("iquitos_testing_data.csv")
DIGEST = "acfeef8432720647e28875db2e05b320c3eedc920253b6145547057f100451c2"


def evaluate():
    if sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Iquitos source file differs from the pinned publisher copy.")
    with SOURCE.open(newline="", encoding="utf-8") as stream:
        records = list(csv.DictReader(stream))
    weeks = defaultdict(dict)
    dates = []
    for row in records:
        start = date.fromisoformat(row["week_start_date"])
        season = row["season"]
        number = int(row["season_week"])
        years = tuple(map(int, season.split("/")))
        if years[1] != years[0] + 1 or not date(years[0], 7, 1) <= start < date(years[1], 7, 1):
            raise ValueError(f"Unaligned source season at {start}.")
        if number in weeks[season] or (dates and start <= dates[-1]):
            raise ValueError(f"Duplicate or out-of-order source week at {start}.")
        count = int(row["total_cases"])
        if count < 0:
            raise ValueError("Invalid source count.")
        dates.append(start)
        weeks[season][number] = count
    seasons = sorted(weeks)
    if seasons != [f"{year}/{year+1}" for year in range(2000, 2013)] or any(
        sorted(weeks[season]) != list(range(1, 53)) for season in seasons
    ):
        raise ValueError("Expected 13 complete 52-week source seasons.")

    training = seasons[:9]
    reference = {w: quantiles([weeks[s][w] for s in training], n=4, method="inclusive")
                 for w in range(1, 53)}
    constant = median([count for s in training for count in weeks[s].values()])
    held_out = []
    per_season = {}
    previous = weeks[training[-1]][52]
    for season in seasons[9:]:
        rows = []
        for number, count in weeks[season].items():
            low, center, high = reference[number]
            rows.append((count, abs(center-count), abs(constant-count), abs(previous-count),
                         low <= count <= high, count > high))
            previous = count
        per_season[season] = metrics(rows)
        held_out.extend(rows)
    gaps = Counter((b-a).days for a, b in zip(dates, dates[1:]))
    return {"sha256": DIGEST, "first_date": str(dates[0]), "last_date": str(dates[-1]),
            "source_week_start_gaps_days": dict(sorted(gaps.items())), "rows": len(records),
            "reference_seasons": training, "constant_training_median": constant,
            "held_out": metrics(held_out), "by_season": per_season}


def metrics(rows):
    counts, seasonal_error, constant_error, lag_error, in_band, above = zip(*rows)
    return {"weeks": len(rows), "source_total": sum(counts),
            "seasonal_median_mae_cases": round(mean(seasonal_error), 3),
            "constant_median_mae_cases": round(mean(constant_error), 3),
            "previous_week_mae_cases": round(mean(lag_error), 3),
            "weeks_inside_inclusive_iqr": sum(in_band), "weeks_above_q3": sum(above)}
