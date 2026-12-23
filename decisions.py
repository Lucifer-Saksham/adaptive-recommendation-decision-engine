import itertools
import re

import numpy as np

from policy import Bandit


def parse(q):
    q = q.lower()
    m = re.search(r"\b(under|below|up to)\s*£?\s*(\d{1,5})(?:\.(\d{1,2}))?(?![\d.])", q)
    limit = None
    if m:
        limit = int(m[2]) * 100 + int((m[3] or "").ljust(2, "0")) - int(m[1] != "up to")
        q = q.replace(m[0], "")
    if re.search(r"£|\b(under|below|up to)\b", q):
        raise ValueError("Use under £30 or up to £30.50")
    parts = re.split(r"\b(?:excluding|without|except)\b", q)

    def words(s):
        return [
            w.rstrip("s")
            for w in re.findall("[a-z]+", s)
            if w not in ["find", "show", "me", "and", "or", "the", "for", "gifts", "a"]
        ]

    return words(parts[0]), words(" ".join(parts[1:])), limit


def rank(items, events, q="", alpha=0.15):
    terms, exclude, limit = parse(q)
    cats = sorted({i["category"] for i in items})
    X = np.eye(len(cats))[[cats.index(i["category"]) for i in items]]
    b = Bandit(len(cats))
    last = {}
    lookup = {i["id"]: j for j, i in enumerate(items)}
    for key, reward in events:
        if key in lookup:
            j = lookup[key]
            b.update(X[j], reward)
            last[j] = reward
    scores = dict(
        popularity=np.array([i["pop"] * 0.32 for i in items]),
        feedback=X @ np.linalg.solve(b.A, b.b) * 0.28,
        explore=alpha * np.sqrt((X * np.linalg.solve(b.A, X.T).T).sum(1)),
    )
    text = [(i["title"] + " " + i["category"]).lower() for i in items]
    matches = np.array(
        [sum(("decor" if w == "decorative" else w) in t for w in terms) for t in text]
    )
    for key, weight in [("vec", 0.36), ("tower", 0.16), ("near", 0.45)]:
        mat = np.array([i[key] for i in items], float) / 100
        if key == "near":
            scores[key] = (
                sum((v * mat[j] for j, v in last.items()), np.zeros(len(items)))
                * weight
                / max(1, len(last))
            )
        else:
            profile = sum(
                (v * mat[j] for j, v in last.items()), np.zeros(mat.shape[1])
            ) / max(1, len(last))
            if key == "vec" and matches.max():
                profile += mat[matches == matches.max()].mean(0)
            scores[key] = mat @ profile * weight
    scores["match"] = matches * 0.65
    out = []
    for j, i in enumerate(items):
        if (
            i.get("available") is False
            or last.get(j) == -1
            or any(w in text[j] for w in exclude)
            or (limit is not None and (not i["price"] or i["price"] > limit))
        ):
            continue
        parts = {k: float(v[j]) for k, v in scores.items()}
        out.append(
            dict(
                **{k: i[k] for k in ["id", "title", "price", "category"]},
                parts=parts,
                score=sum(parts.values()),
            )
        )
    return sorted(out, key=lambda i: -i["score"])


def solve(rows, budget, count, required=(), excluded=(), diversity=0):
    valid = [
        r
        for r in rows
        if r.get("available") is not False
        and r["id"] not in excluded
        and r["category"] not in excluded
        and r["price"]
        and r["price"] <= budget
    ]
    best = []
    for group in itertools.combinations(valid, count):
        cost = sum(r["price"] for r in group)
        cats = {r["category"] for r in group}
        if cost > budget or not set(required) <= cats:
            continue
        value = sum(r["score"] for r in group) + diversity * len(cats)
        if len(best) < 2 or value > best[-1]["utility"]:
            best.append(dict(utility=value, cost=cost, items=[r["id"] for r in group]))
            best.sort(key=lambda a: -a["utility"])
            best = best[:2]
    return dict(
        status="optimal" if best else "infeasible",
        solutions=best,
        reason="All hard constraints verified"
        if best
        else "No eligible combination meets budget, count and required categories",
    )
