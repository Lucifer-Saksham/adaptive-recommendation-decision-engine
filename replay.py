"""Evaluate the frozen browser export, without rebuilding it from later runs."""

import hashlib
import json
import subprocess
from pathlib import Path

import duckdb
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.preprocessing import normalize

from engine import content, metrics, prepare


def profile(h):
    # Keep the most recent contiguous suffix of complete timestamp groups.
    used = 0
    selected = []
    for group in reversed(h):
        if used + len(group) > 100:
            break
        selected.append(group)
        used += len(group)
    return [i for g in reversed(selected) for i in g]


def browser(sessions, validation=False):
    payload = json.dumps(dict(sessions=sessions, validation=validation))
    return json.loads(
        subprocess.check_output(
            ["node", "--experimental-strip-types", "frontend/replay.mjs"],
            input=payload.encode(),
        )
    )


def score(order, truth, pop, sim):
    order = np.asarray(order)
    assert np.all(np.sort(order, axis=1) == np.arange(len(pop)))
    return metrics(-np.argsort(order, axis=1), truth, pop, sim)[0]


def main():
    cat, hist, sets, info = prepare("r")
    file = Path("frontend/public/catalogue.json")
    items = json.loads(file.read_text())
    assert [i["id"] for i in items] == ["r:" + i[0] for i in cat]
    emb, _ = content([i["title"] for i in items])
    sim = emb @ emb.T
    pairs = np.array([(u, i) for u, h in enumerate(hist) for g in h for i in g])
    x = csr_matrix(
        (np.ones(len(pairs), np.float32), pairs.T), shape=(len(hist), len(cat))
    )
    pop = x.toarray().sum(0)
    v = normalize(x.T)
    knn = (v @ v.T).toarray()
    assert np.allclose(pop / pop.max(), [i["pop"] for i in items])
    report = dict(
        sha256=hashlib.sha256(file.read_bytes()).hexdigest(),
        cuts=info["cuts"],
        cohorts=info["cohorts"],
    )
    for index, (users, truth) in enumerate(sets):
        profiles = [profile(hist[u]) for u in users]
        rows = browser(profiles, index == 0)

        def measure(order):
            return score(order, truth, pop, sim)

        order = np.array([r["ids"] for r in rows])
        values = measure(order)
        latency = np.percentile([r["ms"] for r in rows], [50, 95])
        part = dict(
            metrics=values,
            n=len(users),
            ms=latency.tolist(),
            empty=sum(not p for p in profiles),
        )
        if index == 0:
            report["validation"] = part
            report["sensitivity"] = {
                f: measure([r["alternatives"][f] for r in rows])["NDCG10"]
                for f in ("0.5", "1.5")
            }
        else:
            report["returning"] = part
            report["periods"] = []
            for t in (0, 1):
                mask = np.array(info["_windows"][index]) == t
                report["periods"].append(
                    dict(
                        n=int(mask.sum()),
                        metrics=score(
                            order[mask],
                            [g for g, ok in zip(truth, mask) if ok],
                            pop,
                            sim,
                        ),
                    )
                )
    # Independent origins include new pre-origin purchases, no post-origin labels in profiles.
    c = duckdb.connect()
    groups = c.execute(
        """select u,stamp,list(distinct i order by i) from read_parquet('data/r.parquet') group by all order by stamp,u"""
    ).fetchall()
    ids = {r[0]: k for k, r in enumerate(cat)}

    def collect(origin, end=None):
        from collections import defaultdict

        past = defaultdict(list)
        future = {}
        for u, ts, g in groups:
            values = [ids[i] for i in g if i in ids]
            if str(ts) < origin:
                if values:
                    past[u].append(values)
            elif end is None or str(ts) < end:
                future.setdefault(u, values)
        return past, future

    # Original cold definition uses train-only history, even if validation has activity.
    past, _ = collect(info["cuts"][0])
    _, future = collect(info["cuts"][1])
    cold = [g for u, g in future.items() if u not in past and g]
    assert len(cold) == info["cohorts"][1]["coldEligible"]
    empty = browser([[]])[0]["ids"]
    report["cold"] = dict(
        n=len(cold),
        metrics=score([empty] * len(cold), cold, pop, sim),
        popularity=metrics(np.tile(pop, (len(cold), 1)), cold, pop, sim)[0],
    )
    report["rolling"] = []
    mid = info["cohorts"][1]["midpoint"]
    for origin, end in [(info["cuts"][1], mid), (mid, None)]:
        past, future = collect(origin, end)
        warm = [u for u, g in future.items() if u in past and g]
        sample = np.random.default_rng(42).choice(
            warm, min(len(warm), 512), replace=False
        )
        truth = [future[u] for u in sample]
        profiles = [profile(past[u]) for u in sample]
        recent = np.stack([np.bincount(p, minlength=len(cat)) for p in profiles])
        report["rolling"].append(
            dict(
                start=origin,
                end=end,
                total=len(future),
                eligible=len(warm),
                sampled=len(sample),
                empty=sum(not p for p in profiles),
                deployed=score([r["ids"] for r in browser(profiles)], truth, pop, sim),
                ItemKNN=metrics(recent @ knn, truth, pop, sim)[0],
                Popularity=metrics(np.tile(pop, (len(sample), 1)), truth, pop, sim)[0],
            )
        )
    Path("frontend/public/replay.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
