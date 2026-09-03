import hashlib
import json
import random
import subprocess
from pathlib import Path

import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient
from safetensors.torch import load_file, save_file
from test_ardie import items

import engine
import studio
from decisions import rank, solve
from drift import scenario
from replay import browser, profile


def node(source, payload):
    return json.loads(
        subprocess.check_output(
            [
                "node",
                "--experimental-strip-types",
                "--input-type=module",
                "-e",
                """import {rank,optimise} from './frontend/logic.ts';import fs from 'node:fs'; const cases=JSON.parse(fs.readFileSync(0));"""
                + source,
            ],
            input=json.dumps(payload).encode(),
        )
    )


def test_solver_oracle():
    rng = random.Random(1818)
    cases = []
    expected = []
    for _ in range(1200):
        rows = [
            dict(
                id=str(i),
                category=rng.choice("abc"),
                score=rng.randint(-20, 60) / 13,
                price=rng.choice([None, 10, 23, 41, 56, 75, 99]),
                available=rng.random() > 0.1,
            )
            for i in range(rng.randint(4, 10))
        ]
        k = rng.randint(1, 5)
        budget = rng.randrange(300)
        bonus = rng.choice([0, 0.1, 0.7])
        required = rng.sample(list("abc"), rng.randrange(3))
        excluded = rng.choice([[], ["2"], ["c"]])
        allowed = [
            r for r in rows if r["id"] not in excluded and r["category"] not in excluded
        ]
        costs = []
        for m in range(1 << len(rows)):
            if m.bit_count() != k:
                continue
            g = [r for i, r in enumerate(rows) if m >> i & 1]
            if any(r not in allowed or not r["price"] or not r["available"] for r in g):
                continue
            cats = {r["category"] for r in g}
            if set(required) <= cats and sum(r["price"] for r in g) <= budget:
                costs.append(sum(r["score"] for r in g) + len(cats) * bonus)
        expected.append(sorted(costs, reverse=True)[:2])
        cases.append([allowed, budget, k, required, bonus])
        result = solve(rows, budget, k, required, excluded, bonus)
        assert result["status"] == ("optimal" if costs else "infeasible")
        assert [s["utility"] for s in result["solutions"]] == pytest.approx(
            expected[-1]
        )
    results = node(
        "console.log(JSON.stringify(cases.map(c=>optimise(...c,10000))))", cases
    )
    for (rows, budget, k, required, _), result, values in zip(cases, results, expected):
        assert result["status"] == ("optimal" if values else "infeasible")
        assert [s["utility"] for s in result["solutions"]] == pytest.approx(values)
        for g in result["solutions"]:
            assert len({r["id"] for r in g["items"]}) == k
            assert set(required) <= {r["category"] for r in g["items"]}
            assert sum(r["price"] for r in g["items"]) == g["cost"] <= budget


def test_tail_and_status(tmp_path, monkeypatch):
    rows = [
        dict(
            id=str(i),
            score=40 - i,
            title="test",
            parts={},
            price=100 if i < 24 else 5,
            category="A" if i < 24 else "B",
        )
        for i in range(32)
    ]
    assert solve(rows, 10, 2, ["B"])["status"] == "optimal"
    assert solve(rows, 10, 2, seconds=0)["status"] == "feasible"
    assert solve(rows, 9, 2)["status"] == "infeasible"
    assert solve(rows, -1, 2)["status"] == "unresolved"
    monkeypatch.setattr(studio, "root", tmp_path)
    monkeypatch.setattr(studio, "rank", lambda *args: rows)
    (tmp_path / "r.json").write_text("[]")
    c = TestClient(studio.app)
    assert (
        len(c.post("/api/recommend/r", json={"session": "tail"}).json()["rows"]) == 24
    )
    assert (
        c.post(
            "/api/basket/r",
            json={"session": "tail", "budget": 10, "count": 2, "query": "under £0"},
        ).json()["status"]
        == "infeasible"
    )
    assert (
        c.post(
            "/api/basket/r",
            json={"session": "tail", "budget": 10, "count": 2, "required": ["B"]},
        ).json()["status"]
        == "optimal"
    )


def test_replay_parity():
    catalogues = []
    for length in [18, 83, 600]:
        subset = [
            {**r, "near": r["near"][:length], "available": j % 13 != 4}
            for j, r in enumerate(items[:length])
        ]
        catalogues.append(subset)
    configs = []
    for i, q in enumerate(
        [
            "",
            "bags under £5",
            "decorative gifts excluding candles",
            "up to £1.99",
            "tea without mugs",
            "noanchor",
            "under £0",
        ]
    ):
        for k, c in enumerate(catalogues):
            ev = [
                [c[(j * 3) % len(c)]["id"], -1 if j % 5 == 0 else 1]
                for j in range([0, 1, 10, 34, 100, 7, 5][i])
            ]
            configs.append([k, ev, q, [0, 0.15, 0.6][k]])
    output = node(
        "console.log(JSON.stringify(cases[1].map(([k,e,q,a])=>rank(cases[0][k],e,q,a).map(i=>[i.id,i.score]))))",
        [catalogues, configs],
    )
    for (k, e, q, a), js in zip(configs, output):
        py = rank(catalogues[k], e, q, a)
        assert [r["id"] for r in py] == [r[0] for r in js]
        assert np.allclose(
            [r["score"] for r in py], [r[1] for r in js], rtol=0, atol=1e-10
        )
    assert profile([[0, 1], list(range(99))]) == list(range(99))
    assert browser([[]])[0]["ids"] == [
        int(next(j for j, z in enumerate(items) if z["id"] == r["id"]))
        for r in rank(items, [])
    ]
    report = json.loads(Path("frontend/public/replay.json").read_text())
    assert (
        report["sha256"]
        == hashlib.sha256(
            Path("frontend/public/catalogue.json").read_bytes()
        ).hexdigest()
    )


def test_restore(tmp_path):
    stop = engine.Stopper(2, 0.01)
    f = tmp_path / "best.safetensors"
    for j, value in enumerate([0.2, 0.4, 0.404, 0.39], 1):
        ended = stop.step(j, value, lambda: save_file({"epoch": torch.tensor(j)}, f))
        assert ended == (j == 4)
    assert load_file(f)["epoch"].item() == stop.epoch == 3
    with pytest.raises(ValueError):
        stop.step(5, np.nan, lambda: None)


def test_temporal(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    Path("data").mkdir()
    from test_ardie import fixture

    csv = fixture().splitlines()[1:-2]
    path = Path("data/x.csv")
    path.write_text("u,i,t,title,price,event_id\n" + "\n".join(csv))
    cat, hist, _, info = engine.prepare("x")
    path.write_text(path.read_text().replace("2020-01-20,gift", "2020-01-20,FUTURE"))
    new, history, _, info2 = engine.prepare("x")
    assert (
        "FUTURE" in path.read_text()
        and cat == new
        and history == hist
        and info["cuts"] == info2["cuts"]
    )
    assert all(len(g) == 2 for h in hist for g in h)
    assert len(hist[0]) == 13


def test_paired_reproducibility():
    a = scenario("Repeated", 8)
    assert a == scenario("Repeated", 8)
    assert all(
        v["attempts"] == 24
        and 0 <= v["failure"] <= 1
        and v["curve"][-1] == v["reward"]["mean"]
        for v in a.values()
    )
    assert a["Static"]["vsStatic"]["sd"] == 0


def test_public_evidence_alignment():
    public = Path("frontend/public")
    study = json.loads((public / "study.json").read_text())
    replay = json.loads((public / "replay.json").read_text())
    assert study["seeds"] == list(engine.SEEDS)
    assert replay["cohorts"] == study["cohorts"]
    assert replay["cold"]["metrics"]["Recall10"] == pytest.approx(
        replay["cold"]["popularity"]["Recall10"]
    )
    runs = []
    for seed in study["seeds"]:
        r = json.loads((public / f"study-{seed}.json").read_text())
        assert r["cuts"] == replay["cuts"] and r["seed"] == seed
        assert r["cohorts"][1]["sampled"] == replay["returning"]["n"]
        valid = r["validation"]
        assert r["winner"] == max(
            (k for k in valid if not k.startswith("Without")),
            key=lambda k: valid[k]["NDCG10"],
        )
        for k, curve in r["curves"].items():
            stop = r["stopping"][k]
            assert stop["ran"] == len(curve) <= study["config"]["epochs"]
            assert stop["restored"] == pytest.approx(max(v for _, v in curve), abs=1e-6)
        runs.append(r["test"])
    for model, stats in study["metrics"].items():
        recall = [r[model]["Recall10"] for r in runs]
        assert stats["Recall10"]["mean"] == pytest.approx(np.mean(recall))
        if model in study["paired"]:
            assert study["paired"][model]["mean"] == pytest.approx(
                study["metrics"]["Hybrid"]["Recall10"]["mean"] - np.mean(recall)
            )
