# Evaluation report and model cards

## Prediction problem

At a single global cutoff, predict the first positive basket in the next interval for a returning user. In [engine.prepare](../engine.py) the 70th and 85th discrete time quantiles define cutoffs. Ties move together into the later period. Retail cuts are 2011-06-12 13:22 and 2011-10-07 10:55. Features, item IDs, median prices, title modes and histories stay frozen at the first cutoff, even for test. This deliberately measures a stale model. Test events do not update the profile. MovieLens uses the same protocol with UTC times.

Select 600 items by training row frequency with item-ID tie breaking. The truth is the intersection of the first basket and this universe. Keep previous purchases as candidates. Do not skip over an ineligible first basket to find an easier one. Out of 2,477 retail validation users, 531 had no in-catalogue training history and 1,884 qualified. Out of 2,438 test users, 643 lacked history and 1,716 qualified. Evaluate a fixed random sample without replacement of up to 512 eligible users per interval (seed 42). These are **conditional** metrics. Cold users receive popularity or content retrieval in the UI but are excluded from warm ranking. This benchmark cannot measure the excluded long tail.

## Cards and safeguards

|Method|What gets trained or computed|Important failure mode|
|---|---|---|
|Random / popularity|Seeded random scores or counts of distinct basket appearances. No recency decay.|Random varies. Counts favour head products.|
|ItemKNN|Sparse user-item basket counts X. L2-normalise rows of X transpose and take their Gram matrix S. Rank with XS. Keep the diagonal.|Self-similarity helps repeat purchases. Dense similarity is bounded to 600².|
|BPR|32-dimensional factors. Sample a uniform candidate for each positive and drop pairs with a known positive negative. Minimise softplus of negative minus positive score. Skip fully dense data.|Absent items may never have been exposed. Sampling can underserve dense users.|
|TwoTower|Separate 32 → 64 → 32 GELU towers for user and item IDs, dot product and full in-catalogue cross entropy. Score users in batches.|Other positives can compete in the softmax. New users have no trained ID vector.|
|Transformer|Mean pool each timestamp set. Add learned positions to 64-dimensional tokens. Two pre-norm blocks with two heads, width 128 feed-forward and 0.1 dropout. Right pad, mask keys and future positions. Last real position predicts one uniformly sampled member of the next basket.|Length 50 truncates earlier history. A sampled target is noisy. Checkpoints require reconstructing basket indices from training data.|
|Content|Sum title similarities to the last training basket, using normalised MiniLM vectors or character TF-IDF. No test metadata.|Short product titles are ambiguous. Category rules are illustrative.|
|Hybrid|Per user, min-max normalise each available score vector. Try equal weights and one sevenfold emphasis per component. Select by validation NDCG@10. Remove one term at a time without retuning.|Small validation differences can flip the preferred weights.|

AdamW, 128 examples per batch, learning rates 0.008 for factors and towers, 0.002 for attention. At most four epochs, 50,000 sampled positives or 12,000 prefixes per epoch. Stop on first non-improving validation NDCG@10 and restore best safetensors. MPS ran the first two models. CPU ran attention. One training step per prefix uses no partial target basket. The initial preflight is a separate three-month test with interval-wide labels and a larger universe. Its metrics are not directly comparable.

## Retail test results

|Model|Recall@10, seed 7|NDCG@10, seed 7|Recall@10, seed 19|NDCG@10, seed 19|
|---|---:|---:|---:|---:|
|Random|.0198|.0214|.0197|.0238|
|Popularity|.0652|.0848|.0652|.0848|
|ItemKNN|.1959|.2215|.1959|.2215|
|BPR|.1427|.1628|.1548|.1708|
|TwoTower|.1019|.1188|.1085|.1269|
|Transformer|.1393|.1435|.1393|.1491|
|Content|.1569|.1689|.1569|.1689|
|Hybrid|.1932|.2159|.2091|.2238|
|Without sequence|.1873|.2111|.2081|.2265|
|Without content|.1822|.1904|.2061|.2199|

Validation selected hybrid in both runs, emphasising content then ItemKNN. Dropping sequence actually improved seed 19 test NDCG. Do not select the production experiment by this test comparison. Paired user bootstrap intervals for hybrid minus popularity Recall@10 were [0.1075, 0.1514] and [0.1200, 0.1701]. Each is the central 95% of 1,000 resamples of the per-user difference vector. They condition on the split and fitted model, excluding training and time drift uncertainty. Two seeds describe sensitivity, not a population distribution.

[Seed 7](../reports/r-7.json) and [seed 19](../reports/r-19.json) include validation, test, loss curves, duration, bytes, coverage, novelty, diversity, Hit@10, MRR@10 and both cutoffs. Novelty averages negative log2 training share. Diversity averages one minus content cosine across unordered top-ten pairs. A user contributes equally regardless of basket size. Cross-domain reports are generated locally under data/m-7.json and data/m-19.json.

## Serving and latency

The public scorer is a cold-session alternative, not the offline hybrid. It uses 0.32 times normalised popularity, 0.28 times ridge category preference, a configurable uncertainty bonus (default 0.15), 0.36 times text profile similarity, 0.16 times item-tower similarity, 0.45 times co-purchase similarity and 0.65 per matched word. Item signals use the latest reaction per item. Category statistics count every reaction in the last 100. For text queries the most matched title vectors become semantic anchors. With no matched anchor this does not embed arbitrary new query text. Unknown terms can yield the default feed. Quantisation rounds vector components to hundredths. Python and TypeScript agree within 1e-10 on the tested search and feedback case. That does not measure loss versus full-precision training.

On the [recorded Mac](DATA.md), seed 7 retail took 21.41 s including preparation. BPR, towers and attention took 1.97, 2.35 and 14.06 s, respectively. Checkpoints occupied 696,736, 730,880 and 592,608 bytes. Process peak RSS was 1,140,916,224 bytes, including library state. Later runs share a process high-water mark. [100 warm Python rankings](../bench.py) with two reactions yielded P50 12.69 ms, P95 13.42 ms and 77.97 calls/s sequentially, excluding HTTP and file reads. Local headless Chrome first card appeared in 127.7 ms. Across 35 automated interactions click-to-next-frame P50 was 24.9 ms and P95 67.2 ms including automation. Single-machine observations are not service guarantees.

## Policy evidence

[policy.logged](../policy.py) uses random men's impressions at position one. Fit smoothed per-action click means (clicks + 1)/(trials + 2) on the earlier 75,468 rows. Choose a fixed target putting half the mass on the best fitted action and spreading half uniformly over 34 items. Test only on the later 75,468 rows. The nuisance model ignores user features. This is a marginal policy under random logging. Each action was observed in fitting and logged probability was 1/34. The maximum weight is 17.5 and effective sample size is 8,153.8. The direct estimate .010059 exceeds IPS .005738, self-normalised IPS .005978 and DR .006286. Selection of the largest fitted mean, temporal drift and noisy rewards may contribute. These are offline click estimates with possible slate interference. They provide no retail revenue evidence.

In the separate synthetic test four one-hot actions share the same potential reward draws. The winning arm changes from 0 to 1 after step 500. Its Bernoulli mean is .8, all others .2. Pseudo-regret accumulates .8 minus chosen mean. Recovery requires 40 correct actions in a 50-step window entirely after the switch.

|Policy|Reward|Regret|Recovery steps|
|---|---:|---:|---:|
|Frozen|509|300|Never|
|Uniform|372|453|Never|
|Greedy|509|300|Never|
|Epsilon .1|558|258|441|
|LinUCB|628|190.8|358|
|Gaussian Thompson|508|301.2|Never|

This single seeded scenario compares no feedback and no exploration against joint adaptation. Initial ties favour arm zero. Results depend on this design. There is no forgetting, so even exploration can respond slowly.

## Basket evidence

For binary selections x, maximise sum of item scores times x plus a bonus per represented category. Enforce exact count, total integer pence ≤ budget, mandatory categories, exclusions and known availability. Enumerate all combinations of up to five among at most 24 ranked candidates. At most 42,504 groups for count five. No time-limit approximation is used. The optimum and runner-up are conditional on that shortlist. For 120 small cases, a separate bit-mask enumeration agreed. In the benchmark search, 10 of 20 budget/count settings had an over-budget unconstrained top list and a feasible constrained replacement. This is a deterministic engineering check, not a shopper study.
