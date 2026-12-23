import csv
import json
import sqlite3
import subprocess
import sys
import threading
import uuid
from pathlib import Path
from typing import Literal

import duckdb
from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from decisions import rank, solve

root = Path("data")
root.mkdir(exist_ok=True)
app = FastAPI(title="ARDIE", version="1.0")
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)


@app.middleware("http")
async def local_only(request, call_next):
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        return JSONResponse({"detail": "Same-origin requests only"}, 403)
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdigit() or int(size) > (
            8100000 if request.url.path == "/api/datasets" else 65536
        ):
            return JSONResponse({"detail": "Invalid body size"}, 413)
    return await call_next(request)


lock = threading.RLock()
running = {}


def db():
    c = sqlite3.connect(root / "state.db", timeout=5)
    c.executescript("""create table if not exists datasets(id text primary key,status text);
 create table if not exists feedback_events(dataset text,session text,item text,reward int,created default current_timestamp);
 create table if not exists recommendations(id text primary key,dataset text,session text,items text,policy text,created default current_timestamp);""")
    c.executescript(Path(__file__).with_name("registry.sql").read_text())
    return c


def state(key, value):
    with db() as c:
        c.execute("insert or replace into datasets values (?,?)", (key, value))


def valid(key):
    if key == "r":
        return "ready"
    with db() as c:
        r = c.execute("select status from datasets where id=?", (key,)).fetchone()
    if not r:
        raise HTTPException(404, "Unknown dataset")
    return r[0]


def read(key, suffix):
    valid(key)
    file = root / (key + suffix)
    if key == "r" and (suffix=="-7.json" or not file.exists()):
        file = Path("frontend/public") / (
            "catalogue.json" if suffix == ".json" else "study-7.json"
        )
    if not file.exists():
        raise HTTPException(409, "Artifact unavailable")
    return json.loads(file.read_text())


def table(key):
    c = duckdb.connect(
        config={
            "memory_limit": "256MB",
            "threads": 1,
            "max_temp_directory_size": "0B",
            "autoinstall_known_extensions": "false",
            "autoload_known_extensions": "false",
        }
    )
    parquet = (root / (key + ".pq")).exists()
    source = (
        "read_parquet(?)"
        if parquet
        else "read_csv(?,all_varchar=true,strict_mode=true,max_line_size=65536)"
    )
    try:
        cur = c.execute(
            "select * from " + source + " limit 50001",
            [str(root / (key + (".pq" if parquet else ".raw")))],
        )
        cols = [z[0] for z in cur.description]
        if len(cols) > 40 or any(
            z[1].id in ("list", "struct", "map", "array", "blob")
            for z in cur.description
        ):
            raise ValueError()
        rows = []
        size = 0
        for row in iter(cur.fetchone, None):
            row = [str(v).strip() if v is not None else "" for v in row]
            size += sum(map(len, row))
            if max(map(len, row)) > 512 or size > 8000000 or len(rows) >= 50000:
                raise ValueError()
            rows.append(row)
        if not rows:
            raise ValueError()
        return cols, rows
    except Exception:
        raise HTTPException(
            422,
            "Invalid or oversized table. Limit 50k rows, 40 columns, 512 characters per field.",
        )
    finally:
        c.close()


@app.get("/api/health")
def health():
    return {"local": True}


@app.post("/api/datasets")
def upload(file: UploadFile):
    key = uuid.uuid4().hex
    ext = Path(file.filename or "").suffix.lower()
    if ext not in [".csv", ".parquet"]:
        raise HTTPException(422, "CSV or Parquet only")
    raw = file.file.read(8000001)
    if len(raw) > 8000000:
        raise HTTPException(413, "8 MB maximum")
    f = root / (key + (".pq" if ext == ".parquet" else ".raw"))
    f.write_bytes(raw)
    try:
        cols, rows = table(key)
    except Exception:
        f.unlink()
        raise
    state(key, "uploaded")
    return dict(id=key, columns=cols, sample=rows[:3], rows=len(rows))


class Mapping(BaseModel):
    columns: dict[str, str]
    event: Literal["purchase", "rating", "click", "like"] = "purchase"


@app.post("/api/datasets/{key}/validate")
def validate(key: str, m: Mapping):
    with lock:
        if valid(key) not in ["uploaded", "validated", "catalogue"]:
            raise HTTPException(409, "Upload again to change an existing run")
        cols, rows = table(key)
        mapping = {k: cols.index(v) for k, v in m.columns.items() if v in cols}
        if "i" not in mapping or m.event == "rating" and "rating" not in mapping:
            raise HTTPException(422, "Map item and any required rating")
        sequential = {"u", "t"} <= mapping.keys()
        out = []
        seen = set()
        bad = duplicates = missing = 0
        import datetime
        import decimal

        for row in rows:

            def get(k):
                return row[mapping[k]] if k in mapping else ""

            try:
                if not get("i") or sequential and not get("u"):
                    raise ValueError()
                if get("available").lower() not in (
                    "",
                    "true",
                    "false",
                    "1",
                    "0",
                    "yes",
                    "no",
                ):
                    raise ValueError()
                if (
                    get("price")
                    and decimal.Decimal(get("price")) * 100
                    != (decimal.Decimal(get("price")) * 100).to_integral_value()
                ):
                    raise ValueError()
                if get("currency") not in ("", "GBP"):
                    raise ValueError()
                if get("price") and not 0 < decimal.Decimal(get("price")) <= 100000:
                    raise ValueError()
                if m.event == "rating" and not 4 <= float(get("rating")) <= 5:
                    raise ValueError()
                if m.event == "purchase" and (
                    get("basket").upper().startswith("C")
                    or "qty" in mapping
                    and not float(get("qty")) > 0
                ):
                    raise ValueError()
                t = datetime.datetime.fromisoformat(get("t")) if sequential else None
                if t and t.tzinfo:
                    t = t.astimezone(datetime.UTC).replace(tzinfo=None)
                if get("event_id") and get("event_id") in seen:
                    duplicates += 1
                    continue
                seen.add(get("event_id"))
                missing += not get("title")
                out.append(
                    [
                        get("u"),
                        get("i"),
                        t,
                        get("title") or get("i"),
                        get("price"),
                        m.event,
                        get("event_id") or str(len(out)),
                        get("qty"),
                        get("rating"),
                        get("basket"),
                        get("category"),
                        {
                            "false": "false",
                            "no": "false",
                            "0": "false",
                            "true": "true",
                            "yes": "true",
                            "1": "true",
                        }.get(get("available").lower(), ""),
                        get("context"),
                        get("reward"),
                        get("logged_propensity"),
                    ]
                )
            except ValueError, decimal.InvalidOperation, OverflowError:
                bad += 1
        if not out or len({r[1] for r in out}) > 10000:
            raise HTTPException(422, "No valid rows or more than 10,000 items")
        if len({r[10] for r in out}) > 32:
            raise HTTPException(422, "Group categories into at most 32 values")
        if not sequential and not any(r[3] != r[1] for r in out):
            raise HTTPException(422, "Catalogue-only mode requires descriptive titles")
        if sequential and len({r[2] for r in out}) < 3:
            raise HTTPException(422, "Need three distinct timestamps")
        with open(root / (key + ".csv"), "w") as f:
            w = csv.writer(f)
            w.writerow(
                "u i t title price event_type event_id quantity rating session_id category available context reward logged_propensity".split()
            )
            w.writerows(out)
        if not sequential:
            from sklearn.feature_extraction.text import TfidfVectorizer

            unique = list({r[1]: r for r in out}.values())[:600]
            vectors = (
                TfidfVectorizer(analyzer="char", max_features=128)
                .fit_transform([r[3] for r in unique])
                .toarray()
            )
            (root / (key + ".json")).write_text(
                json.dumps(
                    [
                        dict(
                            id=key + ":" + r[1],
                            title=r[3],
                            price=round(float(r[4]) * 100) if r[4] else None,
                            category=r[10] or "Other",
                            available=r[11] != "false",
                            pop=0,
                            near=[0] * len(unique),
                            tower=[0],
                            vec=(v * 100).round().tolist(),
                        )
                        for r, v in zip(unique, vectors)
                    ]
                )
            )
        state(key, "validated" if sequential else "catalogue")
        return dict(
            accepted=len(out),
            excluded=bad,
            duplicateIDs=duplicates,
            missingTitles=missing,
            training=sequential,
            budget=all(r[4] for r in out),
            ope=False,
            content="title" in mapping,
        )


def worker(key):
    with open(root / (key + ".log"), "w") as f:
        proc = subprocess.Popen(
            [
                sys.executable,
                "-u",
                "-c",
                "import engine,sys;engine.run(sys.argv[1])",
                key,
            ],
            stdout=f,
            stderr=f,
        )
        running[key] = proc
        try:
            code = proc.wait(600)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
            code = 1
        with lock:
            state(
                key,
                "ready"
                if code == 0
                else "cancelled"
                if code < 0
                else "failed — check training coverage, dates and returning users",
            )
            running.pop(key, None)


@app.post("/api/jobs/{key}")
def train(key: str):
    with lock:
        if valid(key) not in ["validated", "cancelled"] or running:
            raise HTTPException(409, "Validate first or wait for active run")
        state(key, "training")
        running[key] = None
        threading.Thread(target=worker, args=(key,), daemon=True).start()
    return {"status": "training"}


@app.get("/api/jobs/{key}")
def status(key: str):
    s = valid(key)
    f = root / (key + ".log")
    lines = (
        f.read_text(errors="ignore").splitlines()
        if s == "training" and f.exists()
        else []
    )
    return dict(
        status=s,
        stage=next(
            (v for v in reversed(lines) if v in ["BPR", "TwoTower", "Transformer"]), ""
        ),
    )


@app.delete("/api/jobs/{key}")
def stop(key: str):
    with lock:
        if running.get(key):
            running[key].terminate()
    return status(key)


@app.get("/api/models")
def models():
    with db() as c:
        return ["r"] + [
            r[0]
            for r in c.execute(
                "select id from datasets where status in ('ready','catalogue')"
            )
        ]


@app.get("/api/reports/{key}")
def report(key: str):
    return read(key, "-7.json")


@app.get("/api/catalogue/{key}")
def catalogue(key: str):
    return read(key, ".json")


class Query(BaseModel):
    session: str = Field(min_length=1, max_length=80)
    query: str = Field(default="", max_length=180)


class ScoredItem(BaseModel):
    id: str
    title: str
    price: int | None
    category: str
    score: float
    parts: dict[str, float]


class Slate(BaseModel):
    id: str
    rows: list[ScoredItem]
    policy: str


class Impression(Query):
    recommendation: str
    positions: list[int] = Field(max_length=24)


@app.post("/api/impressions/{key}")
def seen(key: str, event: Impression) -> dict[str, bool]:
    valid(key)
    with db() as c:
        result = c.execute(
            "select items from recommendations where dataset=? and session=? and id=?",
            (key, event.session, event.recommendation),
        ).fetchone()
        if not result:
            raise HTTPException(404, "Unknown recommendation")
        items = json.loads(result[0])
        for p in event.positions:
            if p < 1 or p > len(items):
                raise HTTPException(422, "Invalid displayed position")
            c.execute(
                "insert or ignore into recommendation_impressions(recommendation,dataset,session,item,position) values(?,?,?,?,?)",
                (event.recommendation, key, event.session, items[p - 1], p),
            )
    return {"recorded": True}


class Feedback(Query):
    item: str = Field(max_length=600)
    reward: Literal[-1, 1]


@app.post("/api/feedback/{key}")
def feedback(key: str, f: Feedback):
    if not any(i["id"] == f.item for i in catalogue(key)):
        raise HTTPException(422, "Unknown item")
    with db() as c:
        c.execute(
            "insert into feedback_events(dataset,session,item,reward) values(?,?,?,?)",
            (key, f.session, f.item, f.reward),
        )
    return {"saved": True}


@app.post("/api/search/{key}", response_model=Slate)
@app.post("/api/recommend/{key}", response_model=Slate)
def recommend(key: str, q: Query):
    return _ranked(key, q, 24)


def _ranked(key, q, limit):
    with db() as c:
        events = list(
            c.execute(
                "select item,reward from feedback_events where dataset=? and session=? order by rowid desc limit 100",
                (key, q.session),
            )
        )[::-1]
        try:
            rows = rank(catalogue(key), events, q.query)[:limit]
        except ValueError as e:
            raise HTTPException(422, str(e))
        rid = uuid.uuid4().hex
        c.execute(
            "insert into recommendations(id,dataset,session,items,policy) values(?,?,?,?,?)",
            (rid, key, q.session, json.dumps([r["id"] for r in rows]), "LinUCB-1"),
        )
        if rows:
            c.execute(
                "insert into policy_decisions values(?,?,?,?,?,?,?)",
                (
                    rid,
                    key,
                    q.session,
                    rows[0]["id"],
                    "LinUCB-1",
                    None,
                    rows[0]["score"],
                ),
            )
    return dict(id=rid, rows=rows, policy="LinUCB-1")


class Solution(BaseModel):
    cost: int
    items: list[str]
    utility: float


class Decision(BaseModel):
    status: Literal["optimal", "feasible", "infeasible", "unresolved"]
    reason: str
    solutions: list[Solution]


class Request(Query):
    budget: int = Field(ge=0, le=10000000, strict=True)
    count: int = Field(ge=1, le=5)
    required: list[str] = []
    excluded: list[str] = []
    diversity: float = Field(ge=0, le=1, default=0)


@app.post("/api/basket/{key}", response_model=Decision)
def basket(key: str, r: Request):
    slate = _ranked(key, r, None)
    rows = slate["rows"]
    from decisions import parse

    cap = parse(r.query)[2]
    result = solve(
        rows,
        min(r.budget, cap) if cap is not None else r.budget,
        r.count,
        r.required,
        r.excluded,
        r.diversity,
    )

    with db() as c:
        c.execute(
            "insert into optimisation_runs values(?,?,?,?,?,?,?,?)",
            (
                uuid.uuid4().hex,
                key,
                r.session,
                slate["id"],
                min(r.budget, cap) if cap is not None else r.budget,
                r.count,
                result["status"],
                json.dumps(result),
            ),
        )
    return result


@app.delete("/api/datasets/{key}")
def delete(key: str):
    with lock:
        valid(key)
        if key == "r" or key in running:
            raise HTTPException(409, "Cannot remove this dataset")
        for f in root.glob(key + "*"):
            f.unlink()
        with db() as c:
            for tbl in [
                "feedback_events",
                "recommendations",
                "recommendation_impressions",
                "policy_decisions",
                "optimisation_runs",
            ]:
                c.execute(f"delete from {tbl} where dataset=?", (key,))
            c.execute("delete from datasets where id=?", (key,))
    return {"deleted": True}


@app.delete("/api/session/{key}/{session}")
def reset(key: str, session: str):
    valid(key)
    with db() as c:
        for tbl in [
            "feedback_events",
            "recommendations",
            "recommendation_impressions",
            "policy_decisions",
            "optimisation_runs",
        ]:
            c.execute(
                f"delete from {tbl} where dataset=? and session=?", (key, session)
            )
    return {"reset": True}


if Path("frontend/dist").exists():
    app.mount("/", StaticFiles(directory="frontend/dist", html=True))
