from pathlib import Path

import duckdb


def views(key):
    c = duckdb.connect()
    c.execute(
        "create temp table events as select * from read_parquet(?)",
        [f"data/{key}.parquet"],
    )
    c.execute("create temp table namespace as select ? dataset_id", [key])
    cols = {r[0] for r in c.execute("describe events").fetchall()}
    fields = []
    for k in [
        "quantity",
        "rating",
        "session_id",
        "context",
        "reward",
        "logged_propensity",
    ]:
        source = {"quantity": "qty", "session_id": "basket"}.get(k, k)
        fields.append(
            (k if k in cols else source if source in cols else "NULL") + " as " + k
        )
    event = "'purchase'" if key == "r" else "'rating'" if key == "m" else "event_type"
    c.execute(
        "create view canonical as select dataset_id,u,i,stamp,split,"
        + event
        + " as event_type,dataset_id||':'||events.rowid::varchar event_id,"
        + ",".join(fields)
        + " from events cross join namespace"
    )
    c.execute(Path(__file__).with_name("analytics.sql").read_text())
    return c


if __name__ == "__main__":
    for k in ["r", "m"]:
        c = views(k)
        for table in [
            "sessions",
            "histories",
            "frequencies",
            "popularity",
            "copurchase",
            "cohorts",
        ]:
            print(k, table, c.execute("select count(*) from " + table).fetchone()[0])
