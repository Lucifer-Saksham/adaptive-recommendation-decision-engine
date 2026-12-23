import hashlib
import json
import os
import resource
import time
from collections import defaultdict
from pathlib import Path

import duckdb
import numpy as np
import torch
from scipy.sparse import csr_matrix
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize
from torch import nn
from torch.nn import functional as F

from preflight import retail

torch.set_num_threads(4)


def prepare(name):
    c = duckdb.connect(config={"threads": 3})
    src = f"data/{name}.csv"
    where = {"r": retail, "m": "try_cast(rating as integer)>=4"}.get(name, "true")
    c.execute(
        f"""create table clean as select *,try_cast(t as timestamp) as stamp from read_csv(?,all_varchar=true)
 where nullif(trim(u),'') is not null and nullif(trim(i),'') is not null and try_cast(t as timestamp) is not null and {where}""",
        [src],
    )
    a, b = c.execute("select quantile_disc(stamp,[0.7,0.85]) from clean").fetchone()[0]
    if not a or a >= b:
        raise ValueError("Need more distinct times")
    c.execute(
        """create table events as select *,case when stamp<? then 0 when stamp<? then 1 else 2 end as split from clean""",
        [a, b],
    )
    c.execute("copy events to ? (format parquet)", [f"data/{name}.parquet"])
    price = "median(try_cast(price as double))" if name != "m" else "null"
    cat = c.execute(
        f"""select i,mode(title order by title),{price},count(*) n from events where split=0 group by i order by n desc,i limit 600"""
    ).fetchall()
    ids = {r[0]: j for j, r in enumerate(cat)}
    if len(ids) < 10:
        raise ValueError("Need at least ten training items")
    groups = [defaultdict(list) for _ in range(3)]
    counts = c.execute(
        "select split,count(*) from events group by split order by split"
    ).fetchall()
    first_time = [{}, {}, {}]
    for u, t, s, items in c.execute(
        "select u,stamp,split,list(distinct i order by i) from events group by all order by stamp,u"
    ).fetchall():
        first_time[s].setdefault(u, t)
        groups[s][u].append([ids[i] for i in items if i in ids])
    hist = {u: [g for g in h if g] for u, h in groups[0].items() if any(h)}
    users = {u: j for j, u in enumerate(hist)}
    info = dict(
        cuts=[str(a), str(b)],
        counts=counts,
        catalogue=len(cat),
        users=len(users),
        cohorts=[],
    )
    sets = []
    windows = []
    for split, g in enumerate(groups[1:], 1):
        warm = [u for u, h in g.items() if u in users and h[0]]
        info["cohorts"].append(
            dict(total=len(g), cold=sum(u not in users for u in g), eligible=len(warm))
        )
        if not warm:
            raise ValueError("No returning users with eligible first baskets")
        sample = np.random.default_rng(42).choice(
            warm, min(512, len(warm)), replace=False
        )
        mid = (
            min(first_time[split].values())
            + (max(first_time[split].values()) - min(first_time[split].values())) / 2
        )
        windows.append([int(first_time[split][u] >= mid) for u in sample])
        info["cohorts"][-1].update(
            sampled=len(sample),
            coldEligible=sum(u not in users and bool(h[0]) for u, h in g.items()),
            midpoint=str(mid),
            repeatTargets=sum(
                len(set(g[u][0]) & {i for b in hist[u] for i in b}) for u in sample
            ),
            targets=sum(len(g[u][0]) for u in sample),
        )
        sets.append((np.array([users[u] for u in sample]), [g[u][0] for u in sample]))
    info["_windows"] = windows
    return cat, list(hist.values()), sets, info


def content(titles, namespace=""):
    key = hashlib.sha256(json.dumps(titles).encode()).hexdigest()
    f = Path("data/" + namespace + key + ".npy")
    if f.exists():
        return np.load(f), "MiniLM"
    if not Path("data/encoder/config.json").exists():
        return TfidfVectorizer(
            analyzer="char_wb", ngram_range=(3, 4), max_features=1024
        ).fit_transform(titles).toarray(), "TF-IDF"
    from tokenizers import Tokenizer
    from transformers import BertModel

    enc = BertModel.from_pretrained("data/encoder", local_files_only=True).eval()
    tok = Tokenizer.from_file("data/encoder/tokenizer.json")
    tok.enable_padding()
    tok.enable_truncation(max_length=64)
    out = []
    with torch.inference_mode():
        for k in range(0, len(titles), 32):
            batch = tok.encode_batch(titles[k : k + 32])
            mask = torch.tensor([z.attention_mask for z in batch])
            h = enc(
                torch.tensor([z.ids for z in batch]), attention_mask=mask
            ).last_hidden_state
            out.append(F.normalize((h * mask[:, :, None]).sum(1)).numpy())
    x = np.vstack(out)
    np.save(f, x)
    return x, "MiniLM"


class Towers(nn.Module):
    def __init__(self, u, n, deep):
        super().__init__()

        def tower(k):
            e = nn.Embedding(k, 32)
            nn.init.normal_(e.weight, std=0.1)
            return (
                nn.Sequential(e, nn.Linear(32, 64), nn.GELU(), nn.Linear(64, 32))
                if deep
                else e
            )

        self.user = tower(u)
        self.item = tower(n)

    def forward(self, x):
        return (
            self.user(x)
            @ self.item(
                torch.arange(
                    self.item[0].num_embeddings
                    if isinstance(self.item, nn.Sequential)
                    else self.item.num_embeddings,
                    device=x.device,
                )
            ).T
        )


class Sequence(nn.Module):
    def __init__(self, n):
        super().__init__()
        self.item = nn.Embedding(n, 64)
        self.pos = nn.Embedding(50, 64)
        self.blocks = nn.ModuleList(
            [
                nn.TransformerEncoderLayer(
                    64, 2, 128, 0.1, batch_first=True, norm_first=True
                )
                for _ in range(2)
            ]
        )
        self.head = nn.Linear(64, n)

    def forward(self, x, all_steps=False):
        # x indexes baskets, zero is padding
        pooled = F.embedding_bag(
            self.indices, self.item.weight, self.offsets, mode="mean"
        )
        t = torch.arange(x.size(1), device=x.device)
        h = pooled[x] + self.pos(t)
        for layer in self.blocks:
            h = layer(h, src_mask=t[None, :] > t[:, None], src_key_padding_mask=x == 0)
        if not all_steps:
            h = h[torch.arange(len(x), device=x.device), (x != 0).sum(1) - 1]
        return self.head(h)


def metrics(scores, truth, pop, sim):
    idx = np.argsort(-scores, axis=1, kind="stable")[:, :10]
    h = np.array([[j in g for j in row] for row, g in zip(idx, truth)], float)
    d = 1 / np.log2(np.arange(2, 12))
    sizes = np.array(list(map(len, truth)))
    out = {}
    for k in [5, 10]:
        out["Recall" + str(k)] = float(np.mean(h[:, :k].sum(1) / sizes))
        out["NDCG" + str(k)] = float(
            np.mean((h[:, :k] @ d[:k]) / np.cumsum(d)[np.minimum(sizes, k) - 1])
        )
    a, b = np.triu_indices(10, 1)
    out.update(
        Hit=float(h.max(1).mean()),
        MRR=float((h / np.arange(1, 11)).max(1).mean()),
        coverage=len(np.unique(idx)) / len(pop),
        novelty=float(-np.log2(pop[idx] / pop.sum()).mean()),
        diversity=float((1 - sim[idx[:, a], idx[:, b]]).mean()),
    )
    return out, h.sum(1) / sizes


def scale(x):
    return (x - x.min(1, keepdims=True)) / (np.ptp(x, axis=1, keepdims=True) + 1e-8)


class Stopper:
    """Save every strict best. Only material gains reset the patience counter."""

    def __init__(self, patience, delta):
        self.patience, self.delta = patience, delta
        self.best = self.anchor = -float("inf")
        self.epoch = self.wait = 0

    def step(self, epoch, value, save):
        if not np.isfinite(value):
            raise ValueError("Non-finite validation")
        if value > self.best:
            save()
            self.best, self.epoch = value, epoch
        if value > self.anchor + self.delta:
            self.anchor, self.wait = value, 0
        else:
            self.wait += 1
        return self.wait >= self.patience


def run(
    name,
    seed=7,
    progress=print,
    *,
    epochs=50,
    patience=4,
    delta=0.0005,
    lr_scale=1.0,
    decay=0.01,
    pilot=False,
):
    if not (1 <= epochs <= 100 and 1 <= patience <= epochs and delta >= 0):
        raise ValueError("Invalid stopping configuration")
    study = name in ("r", "m")
    base = Path("data/final" if study else "data")
    base.mkdir(exist_ok=True, parents=True)
    prefix = base / (name + "-" + str(seed) + ("-pilot" if pilot else ""))

    start = time.perf_counter()
    rng = np.random.default_rng(seed)
    torch.manual_seed(seed)
    cat, hist, sets, info = prepare(name)
    windows = info.pop("_windows")
    info["config"] = dict(
        epochs=epochs, patience=patience, delta=delta, lr_scale=lr_scale, decay=decay
    )
    info["stopping"] = {}
    n = len(cat)
    m = len(hist)
    titles = [r[1] or r[0] for r in cat]
    emb, encoder = content(titles, "" if name in ("r", "m") else name)
    sim = emb @ emb.T
    idx = []
    offs = [0]
    seq = []
    examples = []
    pairs = []
    recent = np.zeros((m, n), np.float32)
    for u, h in enumerate(hist):
        track = []
        for g in h:
            if track:
                examples.append((track[-50:], g))
            offs.append(len(idx))
            idx.extend(g)
            track.append(len(offs) - 1)
            pairs.extend((u, i) for i in g)
        seq.append(track[-50:])
        recent[u, h[-1]] = 1
    pairs = np.array(pairs)
    x = csr_matrix((np.ones(len(pairs), np.float32), pairs.T), shape=(m, n))
    v = normalize(x.T)
    knn = (v @ v.T).toarray()
    pop = x.toarray().sum(0)
    scores = []
    curves = {}
    timings = {}
    for users, _ in sets:
        scores.append(
            dict(
                Random=rng.random((len(users), n)),
                Popularity=np.tile(pop, (len(users), 1)),
                ItemKNN=x[users] @ knn,
                Content=recent[users] @ sim,
            )
        )

    def padded(batch):
        a = np.zeros((len(batch), max(map(len, batch))), np.int64)
        for j, s in enumerate(batch):
            a[j, : len(s)] = s
        return torch.from_numpy(a)

    from safetensors.torch import load_file, save_file

    for label in ["BPR", "TwoTower", "Transformer"]:
        isseq = label == "Transformer"
        if (isseq and not examples) or (label == "BPR" and x.nnz == m * n):
            continue
        progress(label)
        tick = time.perf_counter()
        model = Sequence(n) if isseq else Towers(m, n, label == "TwoTower")
        device = (
            "mps"
            if not isseq
            and torch.backends.mps.is_available()
            and os.getenv("ARDIE_CPU") != "1"
            else "cpu"
        )
        model.to(device)
        if isseq:
            model.indices = torch.tensor(idx)
            model.offsets = torch.tensor(offs)
        opt = torch.optim.AdamW(
            model.parameters(),
            lr=lr_scale * (0.002 if isseq else 0.008),
            weight_decay=decay,
        )
        path = f"{prefix}-{label}.safetensors"
        stop = Stopper(patience, delta)
        curves[label] = []

        def infer(us):
            model.eval()
            with torch.no_grad():
                return np.vstack(
                    [
                        model(
                            padded([seq[u] for u in batch])
                            if isseq
                            else torch.tensor(batch, device=device)
                        )
                        .cpu()
                        .numpy()
                        for batch in np.array_split(us, max(1, len(us) // 64))
                    ]
                )

        for epoch in range(epochs):
            model.train()
            losses = []
            order = rng.permutation(len(examples) if isseq else len(pairs))[
                : 12000 if isseq else 50000
            ]
            for j in range(0, len(order), 128):
                batch = order[j : j + 128]
                if isseq:
                    histories, targets = zip(*(examples[k] for k in batch))
                    logits = model(padded(histories))
                    loss = F.cross_entropy(
                        logits, torch.tensor([rng.choice(g) for g in targets])
                    )
                else:
                    us, pos = pairs[batch].T
                    if label == "BPR":
                        neg = rng.integers(n, size=len(us))
                        ok = np.asarray(x[us, neg]).reshape(-1) == 0
                        if not ok.any():
                            continue
                        a, b, c = [
                            torch.tensor(q[ok], device=device) for q in (us, pos, neg)
                        ]
                        loss = F.softplus(
                            (model.user(a) * (model.item(c) - model.item(b))).sum(1)
                        ).mean()
                    else:
                        loss = F.cross_entropy(
                            model(torch.tensor(us, device=device)),
                            torch.tensor(pos, device=device),
                        )
                opt.zero_grad()
                loss.backward()
                opt.step()
                losses.append(loss.detach())
            if not losses:
                raise ValueError("No unobserved items")
            val = metrics(infer(sets[0][0]), sets[0][1], pop, sim)[0]["NDCG10"]
            curves[label].append([float(torch.stack(losses).mean()), val])
            if not np.isfinite(curves[label][-1][0]):
                raise ValueError("Non-finite loss")
            if stop.step(epoch + 1, val, lambda: save_file(model.state_dict(), path)):
                break
        model.load_state_dict(load_file(path))
        restored = metrics(infer(sets[0][0]), sets[0][1], pop, sim)[0]["NDCG10"]
        if abs(restored - stop.best) > 1e-6:
            raise RuntimeError("Checkpoint mismatch")
        info["stopping"][label] = dict(
            best=stop.epoch,
            restored=restored,
            ran=len(curves[label]),
            reason="patience" if stop.wait >= patience else "ceiling",
        )
        progress(str(info["stopping"][label]))
        timings[label] = [time.perf_counter() - tick, Path(path).stat().st_size, device]
        if pilot:
            continue
        for s, (us, _) in zip(scores, sets):
            s[label] = infer(us)
        if label == "TwoTower":
            latent = (
                F.normalize(model.item(torch.arange(n, device=device)))
                .detach()
                .cpu()
                .numpy()
            )
    if pilot:
        info.update(curves=curves, models=timings, seconds=time.perf_counter() - start)
        Path(f"{prefix}.json").write_text(json.dumps(info, indent=2))
        return info
    keys = [k for k in scores[0] if k != "Random"]

    def mix(s, w):
        return sum(scale(s[k]) * a for k, a in zip(keys, w))

    choices = [np.ones(len(keys))] + [
        np.ones(len(keys)) + np.eye(len(keys))[j] * 6 for j in range(len(keys))
    ]
    w = max(
        choices,
        key=lambda w: metrics(mix(scores[0], w), sets[0][1], pop, sim)[0]["NDCG10"],
    )
    w = w / w.sum()
    reports = []
    for s, (_, truth) in zip(scores, sets):
        s["Hybrid"] = mix(s, w)
        for drop in ["Transformer", "Content"]:
            if drop in keys:
                s["Without " + drop] = mix(s, w * (np.array(keys) != drop))
        result = {k: metrics(z, truth, pop, sim) for k, z in s.items()}
        reports.append({k: r[0] for k, r in result.items()})
    info["periods"] = []
    for part in (0, 1):
        mask = np.array(windows[1]) == part
        if mask.any():
            target = [g for keep, g in zip(mask, truth) if keep]
            info["periods"].append(
                dict(
                    n=len(target),
                    part=part,
                    metrics={
                        k: metrics(s[k][mask], target, pop, sim)[0]
                        for k in ("Popularity", "ItemKNN", "Hybrid")
                    },
                )
            )
    if study:
        np.savez(f"{prefix}-paired.npz", **{k: v[1] for k, v in result.items()})
    info["paired"] = {}
    for baseline in ("Popularity", "ItemKNN"):
        d = result["Hybrid"][1] - result[baseline][1]
        info["paired"][baseline] = np.quantile(
            np.random.default_rng(221).choice(d, (2000, len(d))).mean(1), [0.025, 0.975]
        ).tolist()
    diff = result["Hybrid"][1] - result["Popularity"][1]
    info.update(
        seed=seed,
        encoder=encoder,
        validation=reports[0],
        test=reports[1],
        curves=curves,
        models=timings,
        weights=dict(zip(keys, w.tolist())),
        ci=np.quantile(
            rng.choice(diff, (1000, len(diff))).mean(1), [0.025, 0.975]
        ).tolist(),
        seconds=time.perf_counter() - start,
        peak=resource.getrusage(0).ru_maxrss,
    )
    info["winner"] = max(
        (k for k in reports[0] if not k.startswith("Without")),
        key=lambda k: reports[0][k]["NDCG10"],
    )
    if seed == 7 and not study:

        def category(t):
            import re

            for name2, pattern in [
                ("Kitchen", "mug|cup|tea |plate|bowl|cake|kitchen"),
                ("Lighting", "light|candle|lantern"),
                ("Bags", "bag|purse"),
                ("Decor", "heart|frame|hanging|decoration|flower|vase"),
                ("Stationery", "pen |paper|card|book"),
            ]:
                if re.search(pattern, t.lower()):
                    return name2
            return "Other"

        metadata = {}
        if name not in ("r", "m"):
            with duckdb.connect() as conn:
                for item, group, available in conn.execute(
                    "select i,mode(category order by category),arg_max(available,stamp order by available) from read_parquet(?) where split=0 group by i",
                    [f"data/{name}.parquet"],
                ).fetchall():
                    metadata[item] = (group, available)
        items = [
            dict(
                id=name + ":" + str(i),
                title=t,
                price=round(p * 100) if p else None,
                category=metadata.get(i, (None, None))[0]
                or (category(t) if name == "r" else "Other"),
                **({"available": metadata[i][1] != "false"} if i in metadata else {}),
                pop=float(pop[j] / pop.max()),
                vec=np.rint(emb[j] * 100).astype(int).tolist(),
                tower=np.rint(latent[j] * 100).astype(int).tolist(),
                near=np.rint(knn[j] * 100).astype(int).tolist(),
            )
            for j, ((i, _, p, _), t) in enumerate(zip(cat, titles))
        ]
        Path(f"data/{name}.json").write_text(json.dumps(items, separators=(",", ":")))
    Path(f"{prefix}.json").write_text(json.dumps(info, indent=2))
    return info


SEEDS = [7, 19, 31, 43, 59]
if __name__ == "__main__":
    for seed in SEEDS:
        for name in ("r", "m"):
            if not Path(f"data/final/{name}-{seed}.json").exists():
                print(name, seed, run(name, seed)["seconds"], flush=True)
