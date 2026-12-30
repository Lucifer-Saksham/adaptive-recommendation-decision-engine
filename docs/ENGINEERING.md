# Architecture, API and operations

## A request through the system

1. [sources.py](../sources.py) converts the research archives. [studio.py](../studio.py) maps uploaded files into private, server-named CSV files. Uploaded purchase, click, like and rating streams are separate choices. Only pass positive rows for click/like. A mapped rating retains 4–5. Unobserved items never become recorded dislikes.
2. [engine.py](../engine.py) creates Parquet events, learns a catalogue from the training period and fits three neural or latent models. Each model saves its best validation checkpoint. Seed reports and item representations live together in the private data directory. [experiments.py](../experiments.py) reads selected reports without loading weights.
3. In the [React client](../frontend/app.tsx), a request for a dataset fetches the catalogue once. The feed is evaluated in [logic.ts](../frontend/logic.ts) locally. Each item carries the same fields as the Python [ranker](../decisions.py) consumes. No lists are precomputed. Local mode mirrors individual UI reactions to SQLite. The API can also serve complete slates for independent clients. The browser does not claim API impressions on behalf of unseen cards.
4. The inspector displays the arithmetic sum of contributions and the position change from unfiltered cold start. The category bonus is a diagonal linear confidence bound. Budget, excluded terms, known false availability and disliked items are hard filters. A blank availability means unknown. The recommendation API returns up to 24 results. Basket requests rank all eligible products, apply count and category constraints and return optimal, feasible, infeasible or unresolved status. See the [solver guarantees](FINAL.md).
5. Pages serves static files over HTTPS. The release workflow validates and uploads only the Vite distribution. It cannot run Python, accept datasets or write to the local registry. The shipped retail export is about 1.7 MB before transport compression. No third-party model request occurs on a query.

## API reference

Use the interactive OpenAPI UI at /docs for request schemas. All routes below start with /api. Send JSON except for file upload.

|Method and route|Contract|
|---|---|
|GET health, GET models|Local capability and ready catalogue IDs. Retail is r.|
|POST datasets|Multipart field file. Returns opaque ID, names, count and three sample rows.|
|POST datasets/{key}/validate|Supply columns mapping canonical keys to original names and event type. Returns accepted, excluded, duplicate, title and capability diagnostics.|
|POST jobs/{key}, GET jobs/{key}, DELETE jobs/{key}|Start one bounded child process, read stage, request cancellation. Poll until ready or terminal error.|
|GET catalogue/{key}, GET reports/{key}|Exported items, or seed 7 validation/test metrics, curves, weights and sizes. Catalogue-only imports have no temporal report.|
|POST recommend/{key}, POST search/{key}|Supply session and optional query. Returns recommendation ID, policy and up to 24 rows with parts and score.|
|POST impressions/{key}|Supply the same session, recommendation ID and one-based positions actually displayed. Repeated reports are idempotent.|
|POST feedback/{key}|Supply session, namespaced item and reward +1 or −1. Recompute on the next call.|
|POST basket/{key}|Supply session, integer budget in pence and count 1–5. Optional required categories, excluded IDs or categories, query and diversity bonus 0–1.|
|DELETE session/{key}/{session}, DELETE datasets/{key}|Clear a session or remove an inactive private import including files and related SQLite events. Retail cannot be deleted.|

Example client, with the local service running:

```python
import httpx
c = httpx.Client(base_url="http://127.0.0.1:8766/api/")
q = {"session": "demo", "query": "decorative gifts under £30 excluding candles"}
slate = c.post("recommend/r", json=q).raise_for_status().json()
print(slate["rows"][0]["parts"])
reaction = dict(q, item=slate["rows"][0]["id"], reward=1)
c.post("feedback/r", json=reaction).raise_for_status()
print(c.post("basket/r", json=dict(q, budget=1500, count=3)).json())
c.delete("session/r/demo").raise_for_status()
```

Example field map for positive interactions:

```json
{"columns":{"u":"reader","i":"sku","t":"moment","title":"words","price":"pounds","event_id":"eid"},"event":"purchase"}
```

Map ISO times, including offsets when known. Normalise timezone conventions at source. Missing user or time columns enable text-only mode. Missing prices exclude items from baskets. Context, reward and logged propensity are retained for inspection only. A generic column called probability is insufficient to define a logging distribution. The off-policy benchmark is source-specific.

## SQL guide

Run the following after reproduction. [analytics.sql](../analytics.sql) creates views in the DuckDB connection returned by analytics.views. Rebuild the connection per dataset. A dataset prefix isolates user and item IDs. Event row IDs identify a particular snapshot. Original event IDs remain in the imported table.

```python
from analytics import views
c = views("r")
print(c.sql("select * from dataset_splits order by split").fetchall())
print(c.sql("select * from popularity order by repeat_buyers desc limit 5").fetchall())
print(c.sql("select * from copurchase order by baskets desc limit 5").fetchall())
```

A lag over distinct customer times detects 30-minute gaps. A running sum creates session numbers. Histories retain timestamp sets. Frequency counts distinct purchase times and recency is measured relative to training end. The ordered item-ID comparison in the self-join counts each pair once. The retail run returned 26,065 training customer timestamps, 351,111 user-item pairs and 2,574,763 distinct co-purchase pairs before shortlist reduction. Use cohorts for first appearance by split. Its full-catalogue definition differs from the evaluation cohort.

Run python experiments.py to compare seeds with model_runs, model_versions, evaluation_results and comparison. The default command reads the five current retail study files in frontend/public. The archived two-run mean NDCG@10 (.22150 for ItemKNN vs .21984 for hybrid) is historical, not the current comparison. SQLite [registry.sql](../registry.sql) groups feedback, counts distinct exposed items and reports later positive reactions by position. Such follow-up can match multiple impressions. It is descriptive, not causal attribution. Only confirmed displays count. Missing propensities on deterministic decisions are intentional.

## Security and failure handling

This is a single-user workstation tool. Keep the server on 127.0.0.1 and use one worker. There is no account authentication, multi-tenant access control, encrypted local storage or public upload endpoint. Do not port-forward. Dataset IDs separate state but are not secrets. Only use authorised, de-identified files. Do not map names or emails. Local logs and OS backups may outlive deletion. Session storage is tab-scoped. An API client must clear its own server-side session.

The server rejects foreign origins, untrusted hosts, excessive bodies, unexpected extensions and unknown dataset IDs. Accepted tables are limited to 8 MB, 50,000 rows, 40 columns, 512 characters per field, 10,000 distinct items and 32 groups. DuckDB reads generated paths with bounded memory and disabled extension autoload. Parameter binding handles values. User prompts never become executable instructions. React escapes strings. Training is serial, capped at ten minutes per job. The service uses safetensors for internally generated checkpoints and accepts no uploaded models. A parsing limit is not a hardened isolation boundary for hostile binaries. Avoid untrusted files.

If a job fails, verify distinct timestamps, ten training items and returning users with eligible first baskets in both later periods. Re-upload after correcting mappings. A server restart can leave an interrupted job marked training. Remove the inactive import and register it again. Delete private data before sharing a checkout. Use the hosted source tree, not an archive of the entire working directory, for redistribution.

## Release audit

Local pytest covers attention masking, ranking arithmetic, bandit algebra, OPE, cross-runtime parity, brute force, state isolation, Parquet gating and SQL reports. Node exercises exclusion and budget parsing. Chrome tests search, reaction, inspection, reset, infeasibility, labs, responsive widths and theme switching. The local walkthrough trains on independently named columns and deletes its own fixture. Prior hosted Chrome recorded 1,448 ms to first card and click-to-frame P50/P95 25.0/63.8 ms in one 35-action run. Network and browser timing vary.

[Desktop](desktop.png) · [Mobile](mobile.png) · [Model comparison](models.png)

The workflow uses a public repository and GitHub-hosted Linux runner. Validation must pass before Pages deployment. Enable GitHub Actions as the Pages source in a fork. Adjust repository links to the fork. No tokens belong in source. The CI fixture uses TF-IDF and CPU, so full source downloads and accelerator tests remain separate.
