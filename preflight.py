import resource
import time
from collections import defaultdict

import duckdb
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.preprocessing import normalize

retail = """regexp_full_match(i,'[0-9]{5}[a-zA-Z]*') and try_cast(qty as int)>0 and try_cast(price as double)>0 and not starts_with(basket,'C') and title is not null"""


def check():
    start = time.perf_counter()
    rows = duckdb.sql(
        f"""select u,i,t from read_csv('data/r.csv',all_varchar=true) where u is not null and {retail} and t<'2010-03' order by t,u,i"""
    ).fetchall()
    a, b = [rows[int(len(rows) * x)][2] for x in [0.7, 0.85]]
    users, items = {}, {}
    x = []
    y = []
    truth = defaultdict(set)
    for u, i, t in rows:
        if t < a:
            x.append(users.setdefault(u, len(users)))
            y.append(items.setdefault(i, len(items)))
        elif t < b and u in users and i in items:
            truth[users[u]].add(items[i])
    m = csr_matrix((np.ones(len(x)), (x, y)))
    v = normalize(m.T)
    p = np.asarray(m.sum(0))[0]
    print(len(rows), a, b, len(truth))
    for scores in [np.tile(p, (len(truth), 1)), (m[list(truth)] @ v @ v.T).toarray()]:
        out = []
        for z, g in zip(scores, truth.values()):
            h = np.isin(np.argsort(-z)[:10], list(g))
            d = 1 / np.log2(np.arange(2, 12))
            out.append([h.sum() / len(g), h @ d / d[: len(g)].sum()])
        print(np.mean(out, 0))
    print(time.perf_counter() - start, resource.getrusage(0).ru_maxrss)


if __name__ == "__main__":
    check()
    check()
