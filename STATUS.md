# ARDIE release status

- Verified both source conversions, two seeds per domain, Open Bandit estimates, synthetic drift, local training, API isolation, browser parity and production interaction flow.
- Public site and source are linked from README. GitHub Actions validates before deploying. Check the live Actions result for the latest commit.
- Research archives, MovieLens measurements, local uploads, checkpoints and SQLite state stay outside Git. Resume research only after checking docs/DATA.md.
- Known boundaries include warm-user evaluation, a 600-item candidate set, anchor-based text lookup, an exact 24-item shortlist solver, a single synthetic trajectory, workstation-only uploads and no online impact measurement. See docs/METHODS.md and docs/ENGINEERING.md.
