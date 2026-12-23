"""Aggregate fixed runs without publishing user records or private benchmarks."""

import json
from pathlib import Path

import numpy as np

from drift import summary
from engine import SEEDS

base = Path("data/final")
public = Path("frontend/public")


def aggregate(domain):
    runs = [json.loads((base / f"{domain}-{seed}.json").read_text()) for seed in SEEDS]
    assert all(
        r["config"] == runs[0]["config"]
        and r["cohorts"] == runs[0]["cohorts"]
        and r["cuts"] == runs[0]["cuts"]
        for r in runs
    )
    for r in runs:
        assert all(
            abs(r["stopping"][k]["restored"] - max(z[1] for z in curve)) < 1e-6
            for k, curve in r["curves"].items()
        )
    estimates = {
        k: {metric: summary([r["test"][k][metric] for r in runs]) for metric in v}
        for k, v in runs[0]["test"].items()
    }
    diffs = {}
    for ref in ["Popularity", "ItemKNN"]:
        paired = []
        for seed in SEEDS:
            with np.load(base / f"{domain}-{seed}-paired.npz") as a:
                paired.append(a["Hybrid"] - a[ref])
        delta = np.mean(paired, axis=0)
        ci = np.quantile(
            np.random.default_rng(431).choice(delta, (5000, len(delta))).mean(1),
            [0.025, 0.975],
        )
        diffs[ref] = dict(mean=float(delta.mean()), ci=ci.tolist())
    data = dict(
        seeds=SEEDS,
        config=runs[0]["config"],
        metrics=estimates,
        paired=diffs,
        seconds=summary([r["seconds"] for r in runs]),
        cohorts=runs[0]["cohorts"],
        winners=[r["winner"] for r in runs],
        stopping=[r["stopping"] for r in runs],
        times={
            k: summary([r["models"][k][0] for r in runs]) for k in runs[0]["models"]
        },
    )
    (base / f"{domain}-summary.json").write_text(json.dumps(data, indent=2))
    if domain == "r":
        replay = json.loads((public / "replay.json").read_text())
        assert data["cohorts"] == replay["cohorts"]
        for seed, r in zip(SEEDS, runs):
            (public / f"study-{seed}.json").write_text(json.dumps(r, indent=2))
        (public / "study.json").write_text(json.dumps(data, indent=2))
        (Path("reports") / "validation-probe.json").write_bytes(
            (base / "r-7-pilot.json").read_bytes()
        )
    return data


if __name__ == "__main__":
    for domain in ["r", "m"]:
        print(domain, aggregate(domain)["paired"])
