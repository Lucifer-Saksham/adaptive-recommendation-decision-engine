# ARDIE
**Adaptive Recommendation & Decision Intelligence Engine**

[Open the demo](https://lucifer-saksham.github.io/adaptive-recommendation-decision-engine/) · [Data and rights](THIRD_PARTY_NOTICES.md) · [Retail results](frontend/public/study.json) · [Policy simulation](frontend/public/drift.json) · [Logged policy estimates](reports/policy.json)

Explore a historical UK retail catalogue, react to products and assemble a basket within a fixed budget. Inspect each ranking contribution and compare the offline models that informed the design.

![ARDIE discovery workspace](docs/desktop.png)

## Try it

1. The demo already includes 600 historical retail products; no upload or login is needed. Start in **Discover**, click the heart on a few products you like or the thumbs-down to hide a product. The feed updates immediately. Open **Why this?** on another item to inspect its score.
2. Search for “Find decorative gifts under £30, excluding candles.” The amount is a strict upper bound in GBP (use digits without thousands separators). Other words serve as retrieval hints. Check the parsed exclusions before choosing.
3. Choose **Build a basket**, specify an exact count and try a required category. Reduce the budget to zero to see an infeasible result.
4. In **Policy Lab**, change the exploration bonus. In **Preference Studio**, reset your history. **Model Lab** compares offline experiments independent of this session.

## Local studio

Use Python 3.14 and Node 22.20. From a fresh checkout on macOS or Linux run:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
(cd frontend && npm ci && npm run build)
.venv/bin/uvicorn studio:app --host 127.0.0.1 --port 8766
```

Open [the local studio](http://127.0.0.1:8766/) or [interactive API reference](http://127.0.0.1:8766/docs). Use one worker. No API key or research download is needed for the bundled retail experience. The local encoder falls back to TF-IDF without MiniLM files. Keep this unauthenticated service on loopback.

Dataset Studio accepts CSV and Parquet. Map item, customer and time for training. Supply title and GBP price for content and basket features. Each row should represent one positive event, or a rating on a five-point scale. Use unique event IDs to identify duplicates. Keep training, validation and test periods populated with returning customers. Catalogue-only mode supports missing users or times.

## What the results say

[Final report and uncertainty](docs/FINAL.md) · The five-seed offline hybrid averaged 0.2231 Recall@10 against ItemKNN at 0.1959 and popularity at 0.0652. The deployed TypeScript scorer achieved 0.1623 on the same 512 sampled returning users and matched popularity at 0.0469 on 611 eligible cold users. This exploratory purchase replay covers 600 training-selected products. The test period was previously inspected.

Policy Lab compares seven synthetic policies across 100 paired seeds per regime. Basket search considers all eligible items and distinguishes a feasible fallback from a certified optimum.

The browser uses a separate lightweight session scorer built from exported retail item representations. It has no access to training identities, raw data or an online neural trainer. Historical medians are illustrative. There is no live inventory, predicted revenue or causal retail lift.

## Verification

```sh
.venv/bin/ruff check .
.venv/bin/python -m pytest -q
(cd frontend && npm test && npm run build)
.venv/bin/python browser.py http://127.0.0.1:8766/
.venv/bin/python walkthrough.py http://127.0.0.1:8766/
```

Browser checks use installed Chrome. The second walkthrough trains and deletes its own fixture. CI builds a static site from frontend/dist only.

## Credits

See [third-party notices](THIRD_PARTY_NOTICES.md) for the UCI and ZOZO CC BY 4.0 sources, GroupLens research conditions and software licences. Original code is MIT licensed. Developed with AI assistance.

## Study and reproduce

|Guide|What to look for|
|---|---|
|[Data register and reproduction](docs/DATA.md)|Archive checksums, rights, filters and commands|
|[Methods and model cards](docs/METHODS.md)|Cohort counts, seeds, losses, ablations, uncertainty and latency|
|[Architecture and operations](docs/ENGINEERING.md)|API examples, SQL guide, storage, security and release audit|
|[Final audit and lock scope](docs/AUDIT.md)|Component decisions, evidence limits and release checklist|
|[Learning handbook](docs/LEARNING.md)|Worked examples from sparse similarity to doubly robust estimation|
|[Interview handbook](docs/INTERVIEW.md)|Eight role tracks, coding exercises and evidence-backed résumé bullets|

[Mobile screenshot](docs/mobile.png) · [Model Lab screenshot](docs/models.png) · [Validation workflow](.github/workflows/release.yml)
