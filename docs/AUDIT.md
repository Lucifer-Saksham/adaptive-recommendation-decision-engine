# Final lock audit

Scope: tracked source at baseline `1d2e2e3`, the committed evidence and the minimal lock patch. The lock patch does not retrain models, modify model architecture/loss/weights, change the ranking formula, replace catalogue vectors, alter the study or add dependencies. It corrects documented distinctions, onboarding and malformed-input cases.

## Component decisions

|Component / files|Decision|Reason and limits|
|---|---|---|
|Source adapters, fetch, preflight, SQL (`sources.py`, `fetch.py`, `preflight.py`, `analytics.py`, `analytics.sql`)|KEEP|Checksums, positive-event filters, training-only catalogue metadata and reproducible summaries. Customer/time baskets are not necessarily unique invoices; no impressions or true negatives.|
|Temporal preparation and sampling (`engine.py`)|KEEP|Global 70/15/15 time cut, no later target events in frozen training histories, train-selected 600 candidates, first eligible basket, returning sample. Evaluation is conditional on future activity and shortlist membership; timestamps from all periods define the cut.|
|Random, popularity, ItemKNN, content (`engine.py`)|KEEP|Necessary comparisons; ItemKNN is particularly strong. Content uses last basket; title-only semantics are limited.|
|BPR and two-tower (`engine.py`)|KEEP|Useful alternative objectives and representations, not improved standalone retail recall over ItemKNN. BPR samples unobserved items, not confirmed dislikes. Tower export supports the demo.|
|Causal sequence Transformer (`engine.py`)|KEEP|Meaningful controlled comparison, not necessary for serving. Highest complexity; modest fixed-weight ablation benefit, no proven superiority after weight refitting.|
|Offline hybrid, evaluation, aggregates (`engine.py`, `summarise.py`, `experiments.py`)|KEEP|Validation checkpoint and blend selection; user bootstrap and five-seed summaries. Test previously inspected, intervals conditional on one split and selected hypothesis. Clean run directories required; cached seed reports are not invalidated by code/config changes.|
|Frozen deployable scorer (`decisions.py`, `frontend/logic.ts`, `replay.py`)|KEEP / FIX|Separate session scorer, not the trained-user hybrid. Keep dual runtimes for local API and static demo, with parity tests. Label collaborative cosine correctly. Repair parser boundary and empty-catalogue input, without altering scoring weights.|
|Cold start|KEEP|Popularity fallback in an empty session; cold replay matches popularity. No proven improved cold-start prediction. Feedback subsequently changes the profile.|
|Adaptive policy study (`policy.py`, `drift.py`)|KEEP|Seven synthetic policies across four seeded regimes; one-hot arms, not real customer context or online lift. Logged OPE is a separate fixed-policy, single-position estimate, not a serving policy comparison.|
|Basket search (`decisions.py`, `frontend/logic.ts`, `benchmark_baskets.py`)|KEEP / FIX|Exact category-group DP and feasible timeout witness; exhaustive small-case oracle and full-catalogue timing. Correct zero-price strict cap status; no change to optimisation objective or algorithm.|
|Local studio and SQLite (`studio.py`, `registry.sql`, `walkthrough.py`)|KEEP|Optional private dataset training and API, genuine workflow distinct from Pages. Single-user loopback only. Cancel/restart state is not a durable job queue; a restart may require deleting/reimporting an interrupted job. Logs are descriptive.|
|React discovery and research views (`frontend/app.tsx`, `Research.tsx`, `Art.tsx`, CSS)|SIMPLIFY|Clarify first action and correct contribution label. Keep inspector, preference reset, constrained basket, model/policy evidence and local-only Dataset Studio. Illustrations are indicative, not item photographs. No new UI modes.|
|Archived four-epoch reports and old policy trajectory|KEEP (archive)|Negative and earlier results are meaningful historical evidence, explicitly not the current results. Do not treat archived files as current headline metrics.|
|Benchmarks, parity and release checks (`bench.py`, `browser.py`, `tests/`, `checks.mjs`, workflow)|KEEP|Different checks cover numerical behaviour, local API, static UI and deployment. Static build does not run a Python backend.|
|Dependencies (requirements and npm lock)|KEEP|Pinned research stack, DuckDB, PyTorch, scikit-learn, Transformers, local API, browser tests and React build. The Python requirements are a reproducibility snapshot including transitive packages, not a minimal direct-dependency list. Removing individual pins without rebuilding the exact environment would reduce reproducibility; no new package added.|

## Evidence and limits

- Offline five-seed retail Recall@10: hybrid 0.2231, ItemKNN 0.1959 (absolute +0.0272; relative about 13.9%), popularity 0.0652. Paired user interval for the difference [0.0135, 0.0415] excludes zero conditional on the inspected split, not accounting for hypothesis selection or drift.
- The public scorer's separately measured 0.1623 returning and 0.0469 cold recall are lower; rolling periods likewise trail ItemKNN. Do not attribute the offline hybrid result to the deployed demo.
- No untouched holdout, A/B test, commercial uplift, live stock, real-time neural training or real user adaptation study. No model expansion or hosting change justified.
- Compare current summaries and individual seed files under `frontend/public/study*.json`; consult [FINAL](FINAL.md) for the full tables and [DATA](DATA.md) for clean reproduction. The frozen export predates the five-seed reruns.

## Lock criteria

- Preserve the catalogue, research code, data split, reports, checkpoints protocol and score coefficients.
- Verify dependency installation, tests, frontend build and the hosted discovery/inspection/basket/research journeys. Check the validation/deploy workflow of the final commit; distinguish CI checks from a fresh raw-source retraining.
- Keep [evidence-backed résumé options](INTERVIEW.md#résumé-options) and accurately distinguish reported offline findings, simulated policy results and browser scoring.
- Freeze after those checks; revisit only for verified defects, security or reproducibility failures, not extra models.
