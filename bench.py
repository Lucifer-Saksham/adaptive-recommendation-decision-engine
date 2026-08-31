import json
import statistics
import time
from pathlib import Path

from decisions import rank, solve

items = json.loads(Path("frontend/public/catalogue.json").read_text())
events = [(items[1]["id"], 1), (items[5]["id"], -1)]
samples = []
for _ in range(101):
    t = time.perf_counter()
    rows = rank(items, events, "decorative gifts under £30 excluding candles")
    samples.append(1000 * (time.perf_counter() - t))
samples = samples[1:]
cases = 0
for cap in [500, 750, 1000, 1500, 2000]:
    for k in [2, 3, 4, 5]:
        if (
            sum(r["price"] for r in rows[:k]) > cap
            and solve(rows[:24], cap, k)["solutions"]
        ):
            cases += 1
print(
    dict(
        p50=statistics.median(samples),
        p95=sorted(samples)[94],
        throughput=1000 / statistics.mean(samples),
        recovered=cases,
    )
)
