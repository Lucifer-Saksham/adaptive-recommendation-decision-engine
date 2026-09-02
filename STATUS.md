# Final scientific pass · baseline 2d18d76

- [x] Inventory research archives, feature caches, reports, checkpoints and deployment.
- [x] Benchmark adaptive stopping and validation-only sensitivity. Preserve original exports.
- [x] Five seeds per domain, restored checkpoints, paired uncertainty and temporal diagnostics.
- [x] Four drift regimes × 100 paired seeds, logged estimates kept separate.
- [x] Complete catalogue solver, adversarial reference tests and browser timing.
- [x] Frozen public scorer replay, cold cohorts, parity and calibration diagnostic.
- [x] Integrate evidence using established design, update documentation, and audit release.

Fixed plan before reruns: 7, 19, 31, 43, 59. Preserve 70/15/15 cuts and 512 warm sample.
Report test by early/late calendar half as descriptive strata. No unseen future archive available.
Cache final runs under data/final. Never publish MovieLens files. Public scorer stays frozen.

First run 100.60 s. Best retail seed 7 epochs 10/9/20. Alternate validation probe saved.
Resume missing study fits with python engine.py, then python summarise.py. Reuse frontend/public/replay.json and drift.json if unchanged. Restore cached study reports only from matching config.

Verified 16 Python tests, two Node tests, production build, local import walkthrough, static interaction suite, 48 responsive views and 16 automated accessibility scans. The [report](docs/FINAL.md) records remaining scientific limits. Deployment is gated by the [Actions workflow](https://github.com/Lucifer-Saksham/adaptive-recommendation-decision-engine/actions). Check its run for this commit and verify the deployed assets and controls before sign-off.
