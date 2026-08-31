import csv
import io
import itertools
import json
import zipfile
from pathlib import Path

import numpy as np


class Bandit:
    def __init__(self, d):
        self.A = np.eye(d)
        self.b = np.zeros(d)

    def choose(self, X, rule, rng):
        mean = np.linalg.solve(self.A, self.b)
        if rule == "Random" or rule == "Epsilon" and rng.random() < 0.1:
            return rng.integers(len(X))
        if rule == "Thompson":
            mean += 0.25 * np.linalg.solve(
                np.linalg.cholesky(self.A).T, rng.normal(size=len(mean))
            )
        z = X @ mean
        if rule == "LinUCB":
            z += 0.6 * np.sqrt(
                np.maximum(0, (X * np.linalg.solve(self.A, X.T).T).sum(1))
            )
        return z.argmax()

    def update(self, x, y):
        self.A += np.outer(x, x)
        self.b += x * y


def drift():
    out = {}
    for rule in ["Static", "Random", "Greedy", "Epsilon", "LinUCB", "Thompson"]:
        rng = np.random.default_rng(13)
        b = Bandit(4)
        X = np.eye(4)
        rewards = []
        regret = 0
        speed = None
        actions = []
        noise = np.random.default_rng(23).random((1000, 4))
        for t in range(1000):
            best = int(t >= 500)
            a = b.choose(X, rule, rng)
            p = 0.8 if a == best else 0.2
            reward = int(noise[t, a] < p)
            rewards.append(reward)
            regret += 0.8 - p
            actions.append(int(a == best))
            if rule != "Static":
                b.update(X[a], reward)
            if t >= 549 and speed is None and sum(actions[-50:]) >= 40:
                speed = t - 499
        out[rule] = dict(
            reward=sum(rewards),
            regret=round(regret, 2),
            delay=speed,
            curve=np.cumsum(rewards)[49::50].tolist(),
        )
    return out


def ope(y, p, pi, q, dm):
    if np.any(p <= 0) or np.any(p > 1):
        raise ValueError("Invalid support")
    w = pi / p
    if not w.sum():
        raise ValueError("No overlap")
    return {
        k: float(v)
        for k, v in dict(
            DM=dm.mean(),
            IPS=(w * y).mean(),
            SNIPS=w @ y / w.sum(),
            DR=np.mean(dm + w * (y - q)),
            ESS=w.sum() ** 2 / (w @ w),
            maxWeight=w.max(),
        ).items()
    }


def logged():
    z = zipfile.ZipFile("data/o.zip")
    rows = csv.DictReader(
        io.TextIOWrapper(z.open("open_bandit_dataset/random/men/men.csv"))
    )
    sample = [
        (
            r["timestamp"],
            int(r["item_id"]),
            int(r["click"]),
            float(r["propensity_score"]),
        )
        for r in itertools.islice(rows, 600000)
        if r["position"] == "1"
    ]
    sample.sort()
    cut = sample[len(sample) // 2][0]
    _, a, y, p = zip(*sample)
    a = np.array(a)
    y = np.array(y)
    p = np.array(p)
    n = sum(t < cut for t, *_ in sample)
    assert np.allclose(p, 1 / 34) and len(set(a[:n])) == 34
    q = (np.bincount(a[:n], weights=y[:n]) + 1) / (np.bincount(a[:n]) + 2)
    pi = np.full(34, 0.5 / 34)
    pi[q.argmax()] += 0.5
    return dict(
        fit=n,
        evaluate=len(y) - n,
        **ope(y[n:], p[n:], pi[a[n:]], q[a[n:]], np.full(len(y) - n, q @ pi)),
    )


if __name__ == "__main__":
    Path("reports/policy.json").write_text(
        json.dumps(dict(real=logged(), synthetic=drift()), indent=2)
    )
