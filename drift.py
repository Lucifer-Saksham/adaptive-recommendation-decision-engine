"""Paired potential outcomes. Vectorise across independent simulated environments."""

import json
from pathlib import Path

import numpy as np
from scipy.stats import t

RULES = [
    "Static",
    "Random",
    "Greedy",
    "Epsilon",
    "LinUCB",
    "Thompson",
    "Discounted UCB",
]
SCENARIOS = ["Stationary", "Abrupt", "Gradual", "Repeated"]


def summary(x):
    x = np.asarray(x, dtype=float)
    m = x.mean(axis=0)
    sd = x.std(axis=0, ddof=1)
    half = t.ppf(0.975, len(x) - 1) * sd / np.sqrt(len(x))
    return {
        k: v.tolist()
        for k, v in dict(
            mean=m,
            sd=sd,
            median=np.median(x, 0),
            q1=np.quantile(x, 0.25, 0),
            q3=np.quantile(x, 0.75, 0),
            minimum=x.min(0),
            maximum=x.max(0),
            low=m - half,
            high=m + half,
        ).items()
    }


def scenario(name, n=100):
    # Randomise the initial optimal action and direction, shared across policies.
    seeds = [np.random.default_rng([761, i]) for i in range(n)]
    order = np.array([s.permutation(4) for s in seeds])
    potential = np.array([s.random((1000, 4)) for s in seeds])
    u = np.arange(n)
    steps = np.arange(1000)
    jumps = {
        "Stationary": [],
        "Abrupt": [500],
        "Gradual": [600],
        "Repeated": [250, 500, 750],
    }[name]
    means = np.full((n, 1000, 4), 0.2)
    for j in range(4):
        if name == "Gradual":
            a = np.clip((steps - 400) / 200, 0, 1)
            weight = [1 - a, a, 0, 0][j]
        else:
            weight = np.searchsorted(jumps, steps, side="right") == j
        means[u, :, order[:, j]] += 0.6 * weight
    outcomes = potential < means
    oracle = means.max(2)
    totals = []
    results = {}
    for ri, rule in enumerate(RULES):
        rng = [np.random.default_rng([914, i, ri]) for i in range(n)]
        uniform = np.array([s.random(1000) for s in rng])
        picks = np.array([s.integers(4, size=1000) for s in rng])
        normals = (
            np.array([s.normal(size=(1000, 4)) for s in rng])
            if rule == "Thompson"
            else None
        )
        count = np.zeros((n, 4))
        success = count.copy()
        reward = np.zeros((n, 1000))
        gap = reward.copy()
        for k in range(1000):
            if rule == "Discounted UCB":
                count *= 0.97
                success *= 0.97
            a = 1 + count
            z = success / a
            if rule in ("LinUCB", "Discounted UCB"):
                z += 0.6 / np.sqrt(a)
            if rule == "Thompson":
                z += 0.25 * normals[:, k] / np.sqrt(a)
            chosen = z.argmax(1)
            if rule == "Random":
                chosen = picks[:, k]
            if rule == "Epsilon":
                chosen = np.where(uniform[:, k] < 0.1, picks[:, k], chosen)
            reward[:, k] = outcomes[u, k, chosen]
            gap[:, k] = oracle[:, k] - means[u, k, chosen]
            if rule != "Static":
                count[u, chosen] += 1
                success[u, chosen] += reward[:, k]
        delays = []
        for start, end in zip(jumps, jumps[1:] + [1000]):
            ok = (
                np.lib.stride_tricks.sliding_window_view(
                    gap[:, start:end] == 0, 50, axis=1
                ).sum(2)
                >= 40
            )
            delays.extend(np.where(ok.any(1), ok.argmax(1) + 50, np.nan))
        valid = np.array(delays)[np.isfinite(delays)]
        totals.append(reward.sum(1))
        curve = summary(reward.cumsum(1)[:, 49::50])
        results[rule] = dict(
            reward=summary(totals[-1]),
            regret=summary(gap.sum(1)),
            curve=curve["mean"],
            low=curve["low"],
            high=curve["high"],
            recovery=summary(valid) if len(valid) > 1 else None,
            successes=len(valid),
            attempts=len(delays),
            failure=1 - len(valid) / len(delays) if delays else None,
        )
    for i, rule in enumerate(RULES):
        results[rule]["best"] = float(np.mean(totals[i] == np.max(totals, 0)))
        results[rule]["vsStatic"] = summary(totals[i] - totals[0])
    return results


if __name__ == "__main__":
    report = dict(seeds=100, scenarios={s: scenario(s) for s in SCENARIOS})
    Path("frontend/public/drift.json").write_text(
        json.dumps(report, separators=(",", ":"))
    )
