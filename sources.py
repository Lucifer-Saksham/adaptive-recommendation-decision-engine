import csv
import datetime
import io
import zipfile
from pathlib import Path

import openpyxl

if not Path("data/r.csv").exists():
    with open("data/temp.csv", "w") as f:
        w = csv.writer(f)
        w.writerow("u i t title price basket qty".split())
        for s in openpyxl.load_workbook(
            io.BytesIO(zipfile.ZipFile("data/r.zip").read("online_retail_II.xlsx")),
            read_only=True,
        ):
            rows = s.values
            print(next(rows), flush=True)
            for b, i, d, q, t, p, u, c in rows:
                w.writerow([u, i, t, d, p, b, q])
    Path("data/temp.csv").rename("data/r.csv")
z = zipfile.ZipFile("data/m.zip")


def read(name):
    for line in z.open("ml-1m/" + name + ".dat"):
        yield line.decode("latin1").strip().split("::")


movies = {i: d for i, d, g in read("movies")}
with open("data/m.csv", "w") as f:
    w = csv.writer(f)
    w.writerow("u i t title rating".split())
    for u, i, r, t in read("ratings"):
        w.writerow(
            [
                u,
                i,
                datetime.datetime.fromtimestamp(int(t), datetime.UTC).replace(
                    tzinfo=None
                ),
                movies[i],
                r,
            ]
        )
