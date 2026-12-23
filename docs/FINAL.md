# ARDIE technical release · evidence and limits

## Which score belongs to which system?

The public app ranks the frozen 600-item UCI Online Retail II export. It uses item vectors, neighbours, popularity and session feedback. The offline hybrid has trained customer IDs and fuller histories. The synthetic policies and [Open Bandit estimates](METHODS.md#policy-evidence) answer separate questions.

|Frozen TypeScript replay|Users|Recall@5|Recall@10|NDCG@5|NDCG@10|MRR@10|Coverage@10|
|---|---|---|---|---|---|---|---|
|returning|512|0.0920|0.1623|0.1503|0.1667|0.2765|0.4933|
|cold|611|0.0392|0.0469|0.0697|0.0608|0.1372|0.0167|

Cold scores match popularity. The ID-dependent components in the offline comparison cannot transfer a trained customer embedding to an unseen ID. [Replay](../replay.py) checks catalogue IDs and popularity, invokes the same TypeScript rank function in Node and measures returning-user P50/P95 of 1.11/1.89 ms excluding rendering and file reads. Prior purchases proxy positive reactions, with no queries or dislikes. Use the newest whole timestamp groups that fit 100 events, leaving an empty history if the latest group alone exceeds 100. Validation had one such empty profile, test had none. The fitted item tower is already exported in quantised form. Serving a full sequence model would require compatible basket histories, additional weights and a runtime. No measured session benefit justifies that change here.

Validation NDCG@10 for popularity multipliers 0.5, 1 and 1.5 was .2324, .2100 and .1898. The lower weight deserves a prospective test. We kept the live weight fixed because purchase proxies cannot validate reactions in production.

## Population audit

[Split and model cards](METHODS.md) document the inclusive later boundaries. Freeze histories before 12 June 2011 13:22 for both later periods. Test starts 7 October 2011 10:55. Selecting 600 training leaders favours popular products. Only the intersection of the first target basket with these candidates counts. The metrics say nothing about unavailable long-tail products. Every method can recommend repeats. Of 5,260 sampled test targets, 2,854 appeared in the shopper’s training history, favouring self-similarity.

|Period|Users|No catalogue history|Eligible cold|Eligible returning|First target outside catalogue|Returning sampled|
|---|---|---|---|---|---|---|
|Validation|2477|531|495|1884|98|512|
|Test|2438|643|611|1716|111|512|

Cold means absent from the frozen training histories, even if active later. Cold and target exclusions can overlap. Selection is conditional on observed future activity. No untouched archive remains. All test comparisons are exploratory.

## Offline retail study

|Method|Recall@5|Recall@10 ± SD|95% interval|NDCG@5|NDCG@10 ± SD|MRR@10|Coverage@10|
|---|---|---|---|---|---|---|---|
|Random|0.0086|0.0170 ± 0.0031|0.0132–0.0208|0.0176|0.0199 ± 0.0030|0.0469|1.0000|
|Popularity|0.0513|0.0652 ± 0.0000|0.0652–0.0652|0.0915|0.0848 ± 0.0000|0.1959|0.0167|
|ItemKNN|0.1332|0.1959 ± 0.0000|0.1959–0.1959|0.2193|0.2215 ± 0.0000|0.3446|0.7217|
|Content|0.1121|0.1569 ± 0.0000|0.1569–0.1569|0.1706|0.1689 ± 0.0000|0.2778|0.9150|
|BPR|0.1062|0.1647 ± 0.0037|0.1602–0.1693|0.1743|0.1803 ± 0.0070|0.3026|0.7930|
|TwoTower|0.1059|0.1656 ± 0.0247|0.1349–0.1962|0.1784|0.1832 ± 0.0234|0.3108|0.6253|
|Transformer|0.1296|0.1905 ± 0.0074|0.1813–0.1997|0.2021|0.2051 ± 0.0086|0.3464|0.6880|
|Hybrid|0.1540|0.2231 ± 0.0032|0.2191–0.2272|0.2401|0.2414 ± 0.0043|0.3890|0.6690|
|Without Transformer|0.1406|0.2189 ± 0.0022|0.2162–0.2217|0.2229|0.2317 ± 0.0029|0.3661|0.6950|
|Without Content|0.1444|0.2151 ± 0.0088|0.2041–0.2260|0.2256|0.2300 ± 0.0086|0.3729|0.6183|

Hybrid Recall@10 differences with paired user intervals

- Against Popularity, +0.1579 [+0.1377, +0.1804]
- Against ItemKNN, +0.0272 [+0.0135, +0.0415]

|Seed|Validation choice|BPR best/run|TwoTower best/run|Transformer best/run|
|---|---|---|---|---|
|7|Hybrid|10/12|9/13|20/24|
|19|Hybrid|7/11|18/22|26/29|
|31|Hybrid|9/13|24/28|27/31|
|43|Hybrid|5/9|17/21|10/14|
|59|Hybrid|9/13|22/23|21/25|

Elapsed seconds, mean ± sample SD across fits. BPR 4.6 ± 1.3, TwoTower 13.6 ± 5.2, Transformer 103.9 ± 37.4, whole run 123.5 ± 42.3.

[Five-seed summary](../frontend/public/study.json) includes t intervals for each metric. Seed variation conditions on one split. Zero spread for fixed baselines implies no training randomness. The paired percentile intervals use 5,000 resamples of 512 shoppers after averaging each shopper’s difference across fits. They omit future drift, model selection uncertainty and dependence across shoppers. No multiple-testing correction or superiority claim.

### Convergence

The initial benchmark took 100.6 s. Subsequent fits shared the Mac across domains for part of the run. AdamW used .008 for BPR and towers on MPS and .002 for CPU attention with .01 weight decay. The [validation probe](../reports/validation-probe.json) halved rates and raised decay to .03. At epoch five BPR moved from .2007 to .2057, towers from .1704 to .1525 and attention from .1944 to .1532. Keep defaults. This joint diagnostic cannot isolate effects, including changes in random draws after earlier models stop.

Use validation NDCG@10 for checkpoints, blend selection and model choice. Patience four with .0005 improvement controls stopping up to 50 epochs. Restore the highest observed score even when its gain falls below the patience threshold. Each reload was checked to 1e-6. Later peaks demonstrate that the old four-epoch cap could bind. Stopping indicates a local plateau, without guaranteeing convergence to a global optimum. Model Lab and the individual study files contain loss and validation curves.

### Additional chronological checks

Refresh histories strictly before each origin, freeze product representations and score each eligible user's first basket in each period. ItemKNN uses the same truncated histories. Each period has one empty truncated profile. The same person can appear twice. These are dependent sensitivity checks with different populations.

|Start|Users|Eligible warm|Sample|Session Recall@10|ItemKNN|Popularity|
|---|---|---|---|---|---|---|
|2011-10-07 10:55:00|1432|1149|512|0.1367|0.1875|0.0489|
|2011-11-07 23:52:30|1712|1462|512|0.1504|0.1989|0.0532|

## Synthetic adaptation

[Full distributions](../frontend/public/drift.json) include mean, sample SD, t intervals, quartiles, extrema, cumulative pseudo-regret and paired differences against static. In each regime 100 independently seeded environments share potential outcomes across seven policies for 1,000 choices. The same seeds recur across regimes. Four one-hot actions have means .2 with .6 added to the winning arm in randomised order. Abrupt switches at 500, gradual transfers that increment linearly from 400 to 600, and repeated changes at 250, 500 and 750. Regret sums the instantaneous best mean minus the chosen mean.

Static and greedy coincide because first-index ties and nonnegative rewards lock greedy to arm zero. Epsilon explores 10%. Gaussian Thompson uses scale .25. LinUCB uses .6 and the discounted variant retains .97 of prior observations per step with ridge prior intact. Recovery requires 40 optimal actions in a 50-step window before the next change, timed from the switch or end of gradual drift. Median delay excludes failures. Repeated changes contribute three correlated attempts per seed. The chart shows pointwise 95% mean intervals. These are simulations with pronounced gaps and no customer inference.

|Scenario|Policy|Reward ± SD|95% mean interval|Median [Q1, Q3]|Range|Mean regret|Recovery median|Failure|Best incl. ties|
|---|---|---|---|---|---|---|---|---|---|
|Stationary|Static|307.36 ± 230.00|261.7–353.0|204.0 [193.75, 219.25]|163.0–818.0|492.0|—|—|18%|
|Stationary|Random|349.85 ± 16.57|346.6–353.1|348.5 [339.0, 361.25]|310.0–406.0|450.3|—|—|0%|
|Stationary|Greedy|307.36 ± 230.00|261.7–353.0|204.0 [193.75, 219.25]|163.0–818.0|492.0|—|—|18%|
|Stationary|Epsilon|733.10 ± 30.21|727.1–739.1|739.0 [720.75, 750.25]|591.0–775.0|64.2|—|—|0%|
|Stationary|LinUCB|792.03 ± 16.65|788.7–795.3|792.0 [784.75, 801.25]|693.0–826.0|4.9|—|—|69%|
|Stationary|Thompson|791.40 ± 15.09|788.4–794.4|791.0 [781.75, 801.0]|730.0–824.0|5.5|—|—|39%|
|Stationary|Discounted UCB|793.07 ± 13.47|790.4–795.7|792.0 [784.0, 801.25]|753.0–826.0|3.7|—|—|69%|
|Abrupt|Static|339.44 ± 147.81|310.1–368.8|223.5 [200.0, 495.0]|166.0–520.0|459.0|50.0|71.0%|0%|
|Abrupt|Random|349.44 ± 15.73|346.3–352.6|350.0 [339.0, 361.0]|308.0–391.0|451.2|—|100.0%|0%|
|Abrupt|Greedy|339.44 ± 147.81|310.1–368.8|223.5 [200.0, 495.0]|166.0–520.0|459.0|50.0|71.0%|0%|
|Abrupt|Epsilon|482.40 ± 46.85|473.1–491.7|479.0 [459.75, 503.25]|328.0–628.0|315.9|445.0|73.0%|0%|
|Abrupt|LinUCB|535.59 ± 63.69|523.0–548.2|506.0 [488.75, 617.25]|386.0–645.0|262.0|330.0|65.0%|0%|
|Abrupt|Thompson|529.35 ± 69.72|515.5–543.2|501.5 [489.0, 538.5]|426.0–774.0|268.6|339.0|71.0%|0%|
|Abrupt|Discounted UCB|776.35 ± 16.49|773.1–779.6|776.5 [767.0, 788.0]|722.0–818.0|21.7|65.0|0.0%|100%|
|Gradual|Static|339.68 ± 148.11|310.3–369.1|223.5 [200.0, 493.0]|166.0–528.0|429.0|50.0|71.0%|0%|
|Gradual|Random|349.75 ± 15.46|346.7–352.8|351.0 [339.0, 360.25]|310.0–392.0|420.9|—|100.0%|0%|
|Gradual|Greedy|339.68 ± 148.11|310.3–369.1|223.5 [200.0, 493.0]|166.0–528.0|429.0|50.0|71.0%|0%|
|Gradual|Epsilon|481.37 ± 48.06|471.8–490.9|477.5 [458.75, 498.0]|318.0–620.0|286.1|336.5|74.0%|0%|
|Gradual|LinUCB|529.23 ± 61.05|517.1–541.3|502.0 [490.75, 577.5]|386.0–645.0|238.1|229.5|70.0%|0%|
|Gradual|Thompson|528.01 ± 70.06|514.1–541.9|500.0 [489.75, 531.75]|426.0–755.0|239.8|226.0|74.0%|0%|
|Gradual|Discounted UCB|755.00 ± 15.96|751.8–758.2|754.0 [746.0, 764.0]|712.0–801.0|13.5|50.0|0.0%|100%|
|Repeated|Static|349.51 ± 13.78|346.8–352.2|350.0 [339.75, 358.25]|315.0–382.0|450.0|50.0|72.7%|0%|
|Repeated|Random|352.02 ± 14.92|349.1–355.0|352.5 [342.0, 361.25]|320.0–384.0|449.6|—|100.0%|0%|
|Repeated|Greedy|349.51 ± 13.78|346.8–352.2|350.0 [339.75, 358.25]|315.0–382.0|450.0|50.0|72.7%|0%|
|Repeated|Epsilon|371.40 ± 41.70|363.1–379.7|369.0 [336.5, 397.5]|288.0–477.0|429.5|195.0|78.3%|0%|
|Repeated|LinUCB|423.65 ± 63.54|411.0–436.3|424.5 [363.5, 475.25]|293.0–538.0|376.7|167.0|69.7%|0%|
|Repeated|Thompson|431.15 ± 61.44|419.0–443.3|430.5 [396.5, 477.0]|289.0–643.0|367.5|165.0|65.7%|0%|
|Repeated|Discounted UCB|744.68 ± 16.62|741.4–748.0|747.0 [733.0, 757.0]|704.0–777.0|56.3|66.0|0.0%|100%|

## Full-catalogue decisions

The 24-row response limit remains only for recommendation display. Filter exclusions, availability and valid integer-pence prices first. With one category per item, a minimum-cost witness consists of the cheapest representative of each required group plus the cheapest remaining items up to the exact count. Exchange any more expensive representative for that group’s minimum without increasing cost. Missing groups, insufficient items, excess required groups or an over-budget minimum therefore prove infeasibility.

Group the dynamic program by category and track whether the current group is represented. Descending count prevents reuse. Add the diversity bonus only once per represented group and discard unrepresented states at mandatory boundaries. Two no-costlier prefixes of equal or greater utility with the same count and group state admit every future extension of a third. This pruning preserves the top two utilities. Completion certifies optimality. Soft deadlines (65 ms browser, 2 s Python, checked between items) return a feasible witness without optimality. Invalid input or inconsistent state can remain unresolved. A slow individual step can overrun the limit.

[Timing](../reports/baskets.json) covers 100 settings of count, budget and required category with 600 products. Both implementations returned 97 optima and three infeasible outcomes. P50/P95/max milliseconds were 2.25/10.20/12.30 in Chrome and 12.27/58.53/60.64 in Python. These exclude rendering. [Oracle tests](../tests/test_release.py) independently enumerate 1,200 small cases and exercise a required product beyond rank 24, timeout and parity.

## Release review

Checked training-only candidate metadata and history, split ties, restored validation maxima, sample counts, repeat targets, report-to-export hash and scorer ordering. The hybrid exceeds ItemKNN on these sampled averages. Standalone attention trails ItemKNN on Recall@10. Removing attention under fixed weights reduces hybrid mean recall from .2231 to .2189, which does not establish its marginal value after retuning. The deployed scorer trails ItemKNN in both rolling periods. No online uplift is established.

[Reproduction](DATA.md) uses existing source licences and a frozen retail export. The publishable tree contains aggregated retail evidence, simulated outcomes and logged estimates. Private histories, checkpoints, paired arrays and MovieLens results stay local. Static hosting has no upload endpoint. Keep the [local service](ENGINEERING.md) on loopback. No new dependency or remote inference service is required.

### Comparison with the archived release

The two four-epoch retail runs averaged .2012 Recall@10 (.1932 and .2091). The five longer runs averaged .2231. Different seed counts and random draw sequences prevent attributing the full change to early stopping. The original single synthetic trajectory has been retained only for historical context. The new paired environments randomise the winning arm. Under abrupt change, discounted UCB earned 776.35 on average versus 535.59 for LinUCB, with 0 versus 65 missed recoveries per 100 switches.

The parity suite checks complete product order and scores to absolute tolerance 1e-10 across 21 query/history/catalogue configurations, including negative feedback, availability, empty results and 18, 83 and 600 candidates. It runs the browser source in Node. Chrome separately exercises the bundled interface. The audit checked all 30 checkpoint sizes and validation scores against their curves, recomputed aggregate means, sample deviations and t half-widths, and reconciled simulated curve endpoints and failure counts. Automated accessibility scans cover eight views at desktop/light and phone/dark. They cannot establish full assistive-technology compatibility.
