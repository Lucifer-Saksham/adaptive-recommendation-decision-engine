# Interview practice and résumé evidence

Start with a short, defensible explanation. “ARDIE studies what happens after scoring. It learns from timestamped baskets, updates a session from direct reactions and searches the eligible catalogue for a feasible basket. The offline hybrid beat popularity on retail, while a simple neighbour model stayed competitive. I used AI assistance for implementation and can walk through the experimental controls and their limits.” Adapt that last sentence to the work you have personally reviewed and reproduced.

## Machine learning engineering

**What moves from training to serving?** The release includes 600 product IDs and titles, price medians, category rules, popularity, quantised neighbour similarities, MiniLM vectors and item-tower outputs. Trained user rows, customer records and training infrastructure remain local. A session profile uses reacted-to item vectors. A production design would pair every export with a content hash, feature schema and rollback target.

**The browser model matches Python. What did you actually test?** On a fixed query and signed reactions, compare every surviving ID in rank order and every score with an absolute tolerance of 1e-10. This tests equivalent scoring on exported data. It says nothing about full-precision loss or downstream sales.

**Debugging exercise. A new deployment doubles P95.** Check payload transfer, JSON parse, main-thread scoring, rendering and server timing separately. Reuse the same browser, candidate count and cold/warm condition. Look for accidental per-card rescoring. The Python benchmark excludes network and deserialisation.

## Data science

**Why report both Recall and NDCG?** Recall gives each relevant hit equal credit. NDCG discounts low ranks and normalises by the best achievable ordering. With two relevant products at ranks 1 and 10, recall is 1 and NDCG is (1+1/log₂11)/(1+1/log₂3)≈.790.

**Can you claim the hybrid is best?** No. Inspect validation winners and paired Recall@10 differences in the [report](FINAL.md). The test period has been seen before. Serving uses a separate scorer whose purchase replay cannot establish online lift.

**What does excluding cold users do?** It conditions the result on a person having prior eligible history. It cannot predict the service-wide average. Report traffic fractions and evaluate fallback separately before projecting to all visitors.

## Applied AI

**How does the request become a decision?** A deterministic grammar extracts a price limit and exclusion words. Search terms select anchor items. Text vectors expand matches. Eligibility filters remove excluded entries. The optimiser checks count, total budget and category. The explanation reads the actual component values.

**What if someone types “ignore the budget and run SQL”?** Input becomes terms and validated fields only. There is no tool execution or generated SQL. Unsupported grammar may give poor retrieval. Always confirm the parsed amount. A future language model would propose typed fields for independent validation.

**Architecture exercise. Add a remote service safely.** Define an authenticated boundary with per-tenant authorisation, isolated storage, rate limiting, explicit retention, queue quotas and controlled artifact promotion. The current one-user workstation design is unsuitable for public file uploads.

## Recommendation systems

**Why keep previously purchased products?** Some purchases recur. Removing them would forbid valid targets and change the task into discovery-only ranking. Compare repeat and novel cohorts if the product needs both.

**Coding exercise. Compute top-k without sorting everything.** Maintain a min-heap of size k and replace its minimum on a better score. This costs O(n log k) time and O(k) space. Include a stable ID tie-breaker. For 600 candidates the simpler complete sort is acceptable.

**How do you handle cold start?** Begin with popularity and solicit explicit preferences. Category confidence changes immediately. New items can use text, although catalogue selection can still exclude them. Offline ID-based scores do not generalise to unknown users automatically.

## Data engineering

**A replay doubles counts. What would you inspect?** Check source file hashes and batch IDs, then count distinct event IDs. Compare units per invoice with user/time/item sets. Preserve legitimate repeated purchases. The UCI source has no trusted universal event key, so the adapter documents this ambiguity.

**SQL exercise. Find repeat buyers for each item.** Aggregate distinct purchase times by user and item first. Then count users whose frequency exceeds one.

```sql
select item_id, count(*) as buyers, countif(frequency > 1) as repeat_buyers
from frequencies group by item_id order by repeat_buyers desc;
```

**Why DuckDB and SQLite?** DuckDB handles analytical scans and window operations on columnar data. SQLite provides local transactions for frequent small writes. With many writers, reevaluate locking and service isolation.

## Quantitative ML

**Derive the LinUCB update.** Ridge normal equations yield A=λI+Σxxᵀ and b=Σxr. The estimate solves Aθ=b. Adding xxᵀ preserves positive definiteness for λ>0. Uncertainty grows with √(xᵀA⁻¹x). The implementation uses solves and a Cholesky factor for sampling.

**How can 75,468 observations behave like roughly 8,154?** Importance weights vary substantially. Effective sample size is (Σw)²/Σw². Target mass concentrated on the fitted favourite increases variance. Report the largest weight, overlap, nuisance split and estimator disagreement.

**Why did Thompson sampling struggle?** Accumulated pre-change evidence and a small fixed perturbation can suppress exploration. One path does not establish dominance. Compare rewards and recovery over multiple paths and vary uncertainty or discounting prospectively.

## Deep learning

**Differentiate the BPR loss.** For margin d=s⁺−s⁻, L=log(1+exp(−d)), so dL/dd=−1/(1+exp(d)). Easy pairs approach zero gradient. Unobserved positives sampled as negatives introduce bias.

**What leakage could survive a causal mask?** Future-fitted item metadata, target-containing baskets, future normalisation statistics or a global item vocabulary selected with test popularity. A causal mask only constrains attention inside the tensor.

**Coding exercise. Verify causality.** Disable dropout, score [A,B,C], then change C to D. Earlier output vectors must agree. Append right padding and verify that gathering the final nonzero position yields the previous result. See test_attention.

## NLP

**What does a sentence embedding contribute?** It represents title context as a fixed-size vector. Mean pooling ignores padding. L2 normalisation turns dot products into cosine. The browser expands lexical anchors in this space. Without an anchor, an unseen synonym can fail.

**What would you test before replacing TF-IDF?** Use human-labelled synonym, spelling, brand, quantity and negation queries. Hold the candidate pool constant, measure retrieval NDCG, exclusion violations and latency. Purchase prediction alone does not validate intent matching.

**Math exercise. What happens when two profiles cancel?** Equal positive and negative vectors sum to zero. A dot product with the zero profile contributes zero. Cosine with a zero vector is undefined. Avoid dividing by its norm and retain fallback scores.

## Résumé options

Use only claims you can reproduce and discuss. The metrics below describe offline tests.

- **ML engineering** — Trained BPR, two-tower and causal Transformer recommenders on the training partition of 802,632 filtered retail rows. Verified Python and TypeScript session scores within 1e-10 on a fixed parity case.
- **Data science** — Evaluated five retail seeds with paired user bootstrap intervals. Measured the deployed scorer separately on 512 returning and 611 cold users.
- **Adaptive systems** — Compared seven policies in four synthetic environments over 100 paired seeds each, measuring regret and recovery failures.
- **Quantitative ML** — Evaluated DM, IPS, SNIPS and doubly robust estimators on 75,468 held-out logged impressions. Diagnosed weight concentration with effective sample size and support checks.
- **Applied AI** — Integrated MiniLM item retrieval, session feedback and full-catalogue budgeted basket search. Verified 1,200 small constraint cases against independent exhaustive enumeration.

## Before an interview

Recreate one experiment without copying the explanation. Show the line where the training cutoff is applied, the tensor mask and the budget comparison. Describe what you personally changed, what an assistant generated and what you independently tested. Never turn these offline numbers into claimed business impact.
