import re
import time

import numpy as np

from policy import Bandit


def parse(q):
    q = q.lower()
    m = re.search(r"\b(under|below|up to)\s*£?\s*(\d{1,5})(?:\.(\d{1,2}))?(?![\d.]|,\d)", q)
    limit = None
    if m:
        limit = int(m[2]) * 100 + int((m[3] or "").ljust(2, "0")) - int(m[1] != "up to")
        q = q.replace(m[0], "")
    if re.search(r"£|\b(under|below|up to)\b", q):
        raise ValueError("Use under £30 or up to £30.50")
    parts = re.split(r"\b(?:excluding|without|except)\b", q)

    def words(s, exclusion=False):
        return [
            w.rstrip("s")
            for w in re.findall("[a-z]+", s)
            if w.rstrip("s")
            and w not in ["find", "show", "me", "and", "or", "the", "for", "a"]
            and (exclusion or w != "gifts")
        ]

    return words(parts[0]), words(" ".join(parts[1:]), exclusion=True), limit


def rank(items, events, q="", alpha=0.15):
    terms, exclude, limit = parse(q)
    if not items:
        return []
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


def _frontier(states):
    """Two better, no costlier prefixes suffice to displace any completion."""
    first = second = -float("inf")
    kept = []
    for state in sorted(states, key=lambda s: (s[0], -s[1])):
        value = state[1]
        if value <= second:
            continue
        kept.append(state)
        first, second = max(value, first), max(second, min(value, first))
    return kept


def solve(rows, budget, count, required=(), excluded=(), diversity=0, *, seconds=2.0):
    from collections import defaultdict

    def result(status, reason, solutions=()):
        return dict(
            status=status,
            reason=reason,
            solutions=[
                dict(cost=c, utility=v, items=list(ids)) for c, v, ids in solutions
            ],
        )

    if not isinstance(budget, int) or budget < 0 or not 1 <= count <= 5:
        return result("unresolved", "Invalid budget or count")
    groups = defaultdict(list)
    need = set(required)
    deny = set(excluded)
    valid = sorted(
        (
            r
            for r in rows
            if r.get("available") is not False
            and r["id"] not in deny
            and r["category"] not in deny
            and isinstance(r["price"], int)
            and 0 < r["price"] <= budget
        ),
        key=lambda r: r["price"],
    )
    for r in valid:
        groups[r["category"]].append(r)
    if len(need) > count or len(valid) < count or not need <= groups.keys():
        return result(
            "infeasible",
            "Too few eligible items or a required category cannot be covered",
        )
    mandatory = [g[0] for c, g in groups.items() if c in need]
    fixed = {r["id"] for r in mandatory}
    cheapest = (
        mandatory + [r for r in valid if r["id"] not in fixed][: count - len(fixed)]
    )
    minimum = sum(r["price"] for r in cheapest)
    if minimum > budget:
        return result("infeasible", f"Minimum cost is {minimum} pence")
    witness = (
        minimum,
        sum(r["score"] for r in cheapest)
        + diversity * len({r["category"] for r in cheapest}),
        tuple(r["id"] for r in cheapest),
    )
    end = time.perf_counter() + seconds
    dp = [[] for _ in range(count + 1)]
    dp[0] = [(0, 0.0, ())]
    for cat, group in groups.items():
        used = [[] for _ in dp]
        for r in group:
            if time.perf_counter() >= end:
                return result(
                    "feasible", "Time budget reached. Optimality unknown", [witness]
                )
            for k in range(count, 0, -1):
                candidates = used[k].copy()
                for source, bonus in [(dp[k - 1], diversity), (used[k - 1], 0)]:
                    candidates.extend(
                        (c + r["price"], v + r["score"] + bonus, ids + (r["id"],))
                        for c, v, ids in source
                        if c + r["price"] <= budget
                    )
                used[k] = _frontier(candidates)
        dp = used if cat in need else [_frontier(x + y) for x, y in zip(dp, used)]
    if not dp[count]:
        return result("unresolved", "Internal consistency check failed")
    return result(
        "optimal",
        "Verified across all eligible products",
        sorted(dp[count], key=lambda z: -z[1])[:2],
    )
