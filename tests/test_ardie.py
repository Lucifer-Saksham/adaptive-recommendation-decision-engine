import csv
import io
import itertools
import json
import subprocess
from pathlib import Path

import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient

import engine
import studio
from decisions import parse, rank, solve
from policy import Bandit, ope

items = json.loads(Path("frontend/public/catalogue.json").read_text())


def test_parity():
    events = [[items[0]["id"], 1], [items[3]["id"], -1]]
    query = "Find decorative gifts under £30, excluding candles"
    a = rank(items, events, query)
    src = """import {rank} from './frontend/logic.ts';import fs from 'node:fs';let [items,events,q]=JSON.parse(fs.readFileSync(0)); console.log(JSON.stringify(rank(items,events,q).map(i=>[i.id,i.score])))"""
    b = json.loads(
        subprocess.check_output(
            ["node", "--experimental-strip-types", "--input-type=module", "-e", src],
            input=json.dumps([items, events, query]).encode(),
        )
    )
    assert len(a) > 100 and [r["id"] for r in a] == [r[0] for r in b]
    assert np.allclose([r["score"] for r in a], [r[1] for r in b], atol=1e-10, rtol=0)
    assert parse("under £30")[2] == 2999
    with pytest.raises(ValueError):
        parse("under £1,000")
    assert parse("excluding s")[1] == []
    assert parse("excluding gifts")[1] == ["gift"]
    assert rank([], []) == []
    assert all("candle" not in i["title"].lower() and i["price"] < 3000 for i in a)


def test_metrics():
    m, _ = engine.metrics(np.arange(10)[None, :], [[8, 9]], np.ones(10), np.eye(10))
    assert m["NDCG10"] == m["Recall5"] == m["MRR"] == 1


def test_attention():
    model = engine.Sequence(10).eval()
    model.indices = torch.arange(5)
    model.offsets = torch.arange(6)
    a = model(torch.tensor([[1, 2, 3]]), True)
    b = model(torch.tensor([[1, 2, 4, 0]]), True)
    assert torch.allclose(a[:, :2], b[:, :2], atol=1e-5)
    assert torch.allclose(model(torch.tensor([[1, 2, 3, 0]])), a[:, 2], atol=1e-5)


def test_policy():
    b = Bandit(2)
    b.update(np.array([1, 0]), 1)
    assert np.allclose(np.linalg.solve(b.A, b.b), [0.5, 0])
    r = ope(
        np.array([0, 1]),
        np.array([0.5, 0.5]),
        np.array([0.25, 0.75]),
        np.array([0, 1]),
        np.array([0.75, 0.75]),
    )
    assert all(r[k] == 0.75 for k in ["IPS", "DM", "DR", "SNIPS"])


def test_baskets():
    rows = rank(items, [])[:8]
    rows[1]["available"] = False
    for budget, count in itertools.product(range(0, 3000, 100), range(1, 5)):
        s = solve(rows, budget, count, ["Bags"], [rows[0]["id"]], 0.15)
        choices = []
        for mask in range(256):
            group = [r for j, r in enumerate(rows) if mask >> j & 1]
            if (
                mask & 3
                or len(group) != count
                or sum(r["price"] for r in group) > budget
            ):
                continue
            cats = set(r["category"] for r in group)
            if "Bags" in cats:
                choices.append(sum(r["score"] for r in group) + 0.15 * len(cats))
        if choices:
            assert s["solutions"][0]["utility"] == pytest.approx(max(choices))
        else:
            assert s["status"] == "infeasible"


def fixture():
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["reader", "sku", "moment", "words", "pounds", "eid"])
    for j in range(20):
        for u in range(6):
            for k in range(2):
                i = (2 * u + j % 3 + k) % 12
                w.writerow(
                    [u, i, f"2020-01-{j + 1:02}", f"gift {i}", 2, f"{j}-{u}-{k}"]
                )
    w.writerow([0, 0, "bad", "lamp", -1, 3])
    w.writerow([0, 0, "2020-01-01", "gift", 1, "0-0-0"])
    return buf.getvalue()


def test_flow(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    Path("data").mkdir()
    monkeypatch.setenv("ARDIE_CPU", "1")
    c = TestClient(studio.app)

    def send(raw, name="x.csv"):
        return c.post("/api/datasets", files={"file": (name, raw)})

    assert send(b"bad", "x.parquet").status_code == 422
    assert send(b"bad", "x.exe").status_code == 422
    assert c.get("/api/catalogue/m").status_code == 404
    r = send(fixture())
    assert r.status_code == 200, r.text
    key = r.json()["id"]
    q = c.post(
        f"/api/datasets/{key}/validate",
        json={
            "columns": dict(
                u="reader",
                i="sku",
                t="moment",
                title="words",
                price="pounds",
                event_id="eid",
            )
        },
    )
    assert q.json()["accepted"] == 240 and q.json()["duplicateIDs"] == 1
    info = engine.run(key)
    assert all(info["curves"][k] for k in ["Transformer", "BPR", "TwoTower"])
    assert info["counts"] == [(0, 156), (1, 36), (2, 48)]
    assert len(engine.prepare(key)[1][0][0]) == 2

    def rec(s):
        return c.post("/api/recommend/" + key, json={"session": s}).json()["rows"]

    a = rec("a")
    item = a[0]["id"]
    assert c.post(
        "/api/feedback/" + key, json=dict(session="a", item=item, reward=-1)
    ).is_success
    assert item not in [i["id"] for i in rec("a")] and rec("b") == a
    assert c.delete("/api/datasets/" + key).is_success


def test_local_log(tmp_path, monkeypatch):
    monkeypatch.setattr(studio, "root", tmp_path)
    (tmp_path / "r.json").write_text(json.dumps(items))
    c = TestClient(studio.app)
    q = {"session": "x"}
    response = c.post("/api/recommend/r", json=q).json()
    assert c.post(
        "/api/impressions/r",
        json=dict(**q, recommendation=response["id"], positions=[1, 2]),
    ).is_success
    assert c.post("/api/basket/r", json=dict(**q, count=2, budget=500)).is_success
    with studio.db() as db:
        assert (
            db.execute("select exposed_items from catalogue_coverage").fetchone()[0]
            == 2
        )
        assert (
            db.execute("select count(*) from recommendation_performance").fetchone()[0]
            == 2
        )
        assert db.execute("select count(*) from optimisation_runs").fetchone()[0] == 1
    assert c.delete("/api/session/r/x").is_success
    assert (
        c.post(
            "/api/recommend/r", json=q, headers={"Origin": "https://example.org"}
        ).status_code
        == 403
    )


def test_reports():
    import experiments

    c = experiments.compare(Path("reports").glob("r-*.json"))
    assert c.execute("select runs from comparison where model='Hybrid'").fetchone() == (
        2,
    )
    assert c.execute("select count(*) from model_versions").fetchone()[0] == 6


def test_parquet_catalogue(tmp_path, monkeypatch):
    import duckdb

    monkeypatch.setattr(studio, "root", tmp_path)
    path = tmp_path / "input.parquet"
    duckdb.execute(
        "copy (select '001' code,'Tea Set' label,'false' stock union all select '002','Flower Vase','true') to ? (format parquet)",
        [str(path)],
    )
    c = TestClient(studio.app)
    key = c.post(
        "/api/datasets", files={"file": ("input.parquet", path.read_bytes())}
    ).json()["id"]
    result = c.post(
        f"/api/datasets/{key}/validate",
        json={"columns": {"i": "code", "title": "label", "available": "stock"}},
    ).json()
    assert not result["training"] and not result["budget"]
    assert len(c.post("/api/search/" + key, json={"session": "x"}).json()["rows"]) == 1
    assert c.post("/api/jobs/" + key, json={}).status_code == 409
