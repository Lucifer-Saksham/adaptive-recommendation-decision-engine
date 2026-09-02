"""Time the complete solver on a varied, deterministic workload, outside training."""

import json
import subprocess
import tempfile
from pathlib import Path
from time import perf_counter

import numpy as np
from playwright.sync_api import sync_playwright

from decisions import rank, solve


def run():
    items = json.loads(Path("frontend/public/catalogue.json").read_text())
    rows = rank(items, [])
    settings = [
        [budget, count, groups, 0.15]
        for count in range(1, 6)
        for groups in [[], ["Bags"]]
        for budget in [100, 250, 500, 1000, 1500, 2000, 3000, 5000, 10000, 50000]
    ]
    py = []
    for budget, k, g, b in settings:
        start = perf_counter()
        r = solve(rows, budget, k, g, diversity=b)
        py.append(
            [
                r["status"],
                (perf_counter() - start) * 1000,
                r["solutions"][0]["utility"] if r["solutions"] else None,
            ]
        )
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        subprocess.run(
            [
                "frontend/node_modules/.bin/tsc",
                "--ignoreConfig",
                "frontend/logic.ts",
                "--target",
                "ES2022",
                "--module",
                "esnext",
                "--outDir",
                tmp,
            ],
            check=True,
        )
        js = (Path(tmp) / "logic.js").read_text()
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page()
        chrome = page.evaluate(
            """async ([js,items,settings])=>{
   const {rank,optimise}=await import(URL.createObjectURL(new Blob([js],{type:'text/javascript'})))
   const rows=rank(items,[],'')
   return settings.map(args=>{const start=performance.now(),r=optimise(rows,...args);return [r.status,performance.now()-start,r.solutions[0]?.utility??null]})
  }""",
            [js, items, settings],
        )
        browser.close()
    for a, b in zip(py, chrome):
        if a[0] == b[0] == "optimal":
            assert abs(a[2] - b[2]) < 1e-8
        assert (a[0] == "infeasible") == (b[0] == "infeasible")

    def stats(values):
        timings = [r[1] for r in values]
        return dict(
            p50=float(np.median(timings)),
            p95=float(np.percentile(timings, 95)),
            maximum=max(timings),
            counts={
                k: sum(r[0] == k for r in values)
                for k in ["optimal", "infeasible", "feasible", "unresolved"]
            },
        )

    print(dict(python=stats(py), chrome=stats(chrome)))
    Path("reports/baskets.json").write_text(
        json.dumps(dict(python=stats(py), chrome=stats(chrome)), indent=2)
    )


if __name__ == "__main__":
    run()
