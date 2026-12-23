# Learning ARDIE from first principles

Work through the examples with a pencil before opening the corresponding code. Each chapter ends with a check you can reproduce. [Methods](METHODS.md) is the reference for measurements. [Engineering](ENGINEERING.md) follows a live request.

Numbers in the worked examples below come from the archived four-epoch experiment. Use the [final study](FINAL.md) for current measurements.

## 1. What a recommendation predicts

Imagine a shop with mugs A, tea B and lamps C. A customer has previously bought A and B. You must predict their next basket. Ranking estimates a score s(u,i) and orders eligible items. A score of 0.8 does not imply an 80% chance of purchase. A shopper who never saw C did not reject it.

An interaction matrix might contain [2,1,0] for this customer. The entries count distinct purchasing times. A rating adapter instead asks whether a rating meets a declared threshold. A one-star rating is excluded from positive-only training, never silently converted into a purchase. Explicit dislikes in the UI have a different meaning and remove an item immediately.

Read [sources.py](../sources.py), [studio.validate](../studio.py) and [engine.prepare](../engine.py). Explicit ratings regression is a reasonable alternative when the task is to predict stars. Here the output is an ordered list. **Check** why total source rows, positive rows, unique user-item pairs and evaluation users differ. In retail there were 802,632 retained rows and 351,111 distinct training user-item pairs before catalogue restriction.

## 2. Time, leakage and SQL

A model deciding on Monday must not know Tuesday's most popular item. Sort events globally into t &lt; a, a ≤ t &lt; b and t ≥ b. Fit transformations and category statistics on the first interval. Use the second to choose weights. Inspect the third only after choices are frozen.

If A and B share a timestamp, predicting B from A can reward arbitrary file order. ARDIE groups the pair before constructing sequences. With baskets [{A,B},{C},{A}], the first prefix targets C and the second targets A. Neither A nor B is treated as preceding the other in basket one.

In [analytics.sql](../analytics.sql), each distinct time is a row. LAG finds the previous time and a running sum counts gaps over 30 minutes. Times 10:00, 10:12, 11:00 produce sessions 1, 1, 2. Frequency counts distinct times and recency subtracts last activity from training end. Invoice IDs could define sessions instead, but may be absent in other domains. **Check** whether a join to a future catalogue title could leak information even when all training events precede a. It could, so title mode is fitted on training rows only.

## 3. Baselines and neighbours

Popularity gives a sensible default to a new visitor. Its score is the sum of positive occurrences across training baskets. It ignores personal tastes and can concentrate exposure. Time decay could privilege recent trends, at the cost of another tuning parameter.

Collaborative filtering asks which products share buyers. Suppose columns A=[1,1,0] and B=[1,0,1]. Their dot product is 1, each norm is √2 and cosine is 0.5. Normalisation stops a frequent product winning simply because its column is long. In [engine.run](../engine.py), sparse X becomes normalised item rows V, S=VVᵀ and user scores XS. A user with counts [2,1] gets [2.5,2] when off-diagonal similarity is .5. Keeping the diagonal is deliberate for repeat purchases.

A new item with no buyers needs text or another prior. Scaling full S to a million items requires roughly four terabytes at float32. A production alternative keeps only nearest neighbours. **Check** the actual 600×600 matrix occupies about 1.44 MB as float32 before JSON encoding. ItemKNN scored .2215 NDCG@10 on both seeds.

## 4. Embeddings, factorisation and BPR

An embedding is a learned lookup row. Coordinates acquire meaning together. Rotating all user and item vectors by the same orthogonal matrix preserves every dot product. Do not label one coordinate “likes blue” without evidence.

Let p=[1,.5], positive q=[.8,.2], unseen z=[.2,.2]. Scores are .9 and .3. The margin is .6. Bayesian personalised ranking minimises −log σ(.6)=log(1+exp(−.6))≈.4375. The derivative with respect to the margin is −σ(−.6)≈−.354. Gradient descent tends to increase that margin.

[Towers and the BPR branch](../engine.py) use 32-dimensional lookups. A proposed uniform negative is dropped if already observed by the user. The algorithm skips fully dense training sets. An unobserved item is a comparison sample, not an explicit dislike. Exposure bias and a low acceptance rate for frequent users remain. Weighted implicit least squares would avoid drawing individual triples. **Check** seed 7 BPR Recall@10 .1427 versus seed 19 .1548. Different negative samples matter.

## 5. Two towers and optimisation

Think of two functions that translate shoppers and products into the same vector space. Each branch maps an ID embedding through linear, GELU and linear layers. Compute a batch of scores UVᵀ. For logits [2,1,0], softmax gives approximately [.665,.245,.090]. The first target incurs −log(.665)≈.408. Its gradient on the first logit is .665−1. Scores for the other candidates are pushed down, even when another candidate is relevant.

The 600-class universe makes full softmax practical. Sampled softmax or in-batch negatives would reduce cost at larger scales. AdamW tracks moving first and second gradient moments and applies decoupled weight decay. A large learning rate can overshoot. A falling training loss does not establish ranking quality. Restore the best validation checkpoint rather than the latest one. The [training loop](../engine.py) stores each loss and validation NDCG pair. Seed 7 retail tower training took 2.35 seconds on MPS.

**Check** why the public scorer uses the item tower only. A new visitor has no fitted user ID. An average of reacted-to item vectors provides a usable session representation, but it differs from the trained user tower. Its performance cannot be inferred from the offline two-tower table.

## 6. Causal attention and next-basket learning

A recurrent network compresses history into one evolving state. Attention lets a later position directly weight earlier baskets. With token matrix H, linear projections give Q, K and V. Each head computes softmax(QKᵀ/√d + mask)V. For a two-element visible row [0,log 3], weights are [.25,.75]. If the second key is future, its logit becomes negative infinity and the first takes all mass.

[Sequence.forward](../engine.py) mean-pools products inside each basket, adds positions and applies two blocks. Each of two heads has width 32. Feed-forward layers transform each token, residual paths retain information and layer normalisation stabilises scale. Right-padding zeros identify missing baskets. The model masks padding keys and gathers the final real output, not the last array slot. An empty sequence would have no valid query, so cold users stay outside this branch.

The training target is one random member of the next basket. A multi-label loss could represent all members but needs careful treatment of unknown negatives. Limiting history to 50 baskets can hide long cycles. [test_attention](../tests/test_ardie.py) changes a future token and checks earlier outputs, then appends padding. **Check** why removing sequence helped seed 19 NDCG (.2265 versus .2238). A useful representation can still add redundant or noisy evidence.

## 7. Semantic search and hybrid scores

Text gives an item a representation before anyone buys it. [content](../engine.py) tokenises a training title, computes contextual token vectors and averages only unmasked positions. For valid vectors [1,0] and [0,1], masked mean [.5,.5] becomes [1/√2,1/√2] after normalisation. Cosine then equals dot product. Character TF-IDF instead weights frequent local spelling patterns by inverse document frequency. It is cheap and offline but weaker on paraphrases.

The browser identifies titles with maximal lexical matches and averages their pretrained vectors. It then scores other items by similarity. This provides related results without shipping the encoder, but arbitrary synonyms may find no anchor. Try “decorative gifts” and compare “ornamental presents”. The parser recognises a limited English grammar and never executes user text. A term such as “under £3” sets a hard maximum of 299 pence. Relevance cannot override it.

Hybrid scores must share a scale. For [3,5,7], min-max gives [0,.5,1]. With normalised popularity [.8,.2] and similarity [.1,.9], a .25/.75 mix gives [.275,.725]. A constant component contributes zero. Outliers can compress the rest. Rank fusion is an alternative when magnitudes are unreliable. The validation grid in [run](../engine.py) tries equal emphasis and one favoured signal at a time. **Check** content removal changed seed 7 test NDCG from .2159 to .1904. This is conditional on the fixed weights, not a fully retuned comparison.

## 8. Feedback and contextual bandits

A bandit chooses an action, observes its reward and updates a preference estimate. Ordinary ranking may repeatedly show the same category and never learn about others. Uniform exploration ignores known preferences. Epsilon-greedy uses a random action with probability ε. For four actions and ε=.1, the greedy winner gets .925 and each alternative .025 under uniform random exploration and a unique greedy winner.

[Bandit](../policy.py) stores A=I+Σxxᵀ and b=Σxr. Ridge least squares minimises Σ(r−xᵀθ)²+||θ||². Differentiating gives Aθ=b. Solve this system without explicitly inverting A. LinUCB adds α√(xᵀA⁻¹x) to xᵀθ. One positive reaction to category one gives A=diag(2,1), b=[1,0] and predicted rewards [.5,0]. Confidence radii before α are [.707,1]. The browser implements this diagonal case exactly with counts. Its score scales the mean by .28 and adds a separate bonus. With α=.15 the two category contributions are approximately .246 and .15.

Gaussian Thompson sampling draws a plausible parameter and acts greedily under it. If A=LLᵀ, perturb θ by .25 L⁻ᵀz for standard normal z. The covariance is .25²A⁻¹. This linear Gaussian approximation is not a calibrated Bernoulli posterior. A Beta-Bernoulli model is another choice for independent binary arms. UI reactions are signed. Synthetic rewards are 0 or 1. The interactive policy is deterministic and has no invented propensity.

**Check** In [the paired experiment](../drift.py), multiply past counts and rewards by .97 each step. After 100 decisions a sample retains about .048 of its weight. Compare stationary regret with repeated changes. Always read recovery delays alongside failure rates, since delays omit failed recoveries.

## 9. Off-policy evaluation

A log tells us what happened to the chosen action. We never observe the same visitor's simultaneous response to every alternative. Let p be the logging probability and π the target probability of that logged action. Define w=π/p. Overlap requires positive logging support wherever the target acts. Conditional exchangeability and consistent reward definitions are also essential.

Use two events with rewards [0,1], p=[.5,.5] and π=[.25,.75]. Weights [.5,1.5] give IPS=(0+1.5)/2=.75 and SNIPS=1.5/2=.75. Effective sample size (Σw)²/Σw²=1.6. Direct method averages the target-weighted outcome predictions. If both predictions under the target are .6 and logged-action predictions are [.2,.8], DR=.6+(.5×−.2+1.5×.2)/2=.7.

[ope and logged](../policy.py) separate nuisance fitting from evaluation. DR combines a prediction and a weighted residual. Under standard assumptions it is consistent when either the reward model or propensity model is correct. Lack of overlap cannot be repaired by this slogan. Weight clipping may lower variance but introduces bias. **Check** the real maximum weight 17.5 and ESS near 8,154 despite 75,468 evaluation rows. Retail lacks exposure probabilities, so these estimators are never run on purchases.

## 10. Constrained decisions

Ranking individual items can waste a budget. Suppose A costs 600 pence and scores 9, while B and C each cost 400 and score 7. With 800 pence and exactly two items, choosing A first fails. B+C scores 14 and is feasible.

Use binary xᵢ. Enforce Σxᵢ=k, Σpriceᵢxᵢ≤budget, and Σxᵢ≥1 inside each required category. Set unavailable decisions to zero. Maximise Σscoreᵢxᵢ + λ times the number of represented categories. This bonus is soft, the budget is hard. Both solvers process categories in groups and retain the two best affordable prefixes for each spend and count. Every extension of a dominated prefix also works for two better or tied prefixes of equal or lower cost in that state. This preserves a runner-up as well as the winner.

**Check** Put the only required item last. Can a search of 24 products prove infeasibility? Instead choose the cheapest required representatives, then fill from the cheapest remaining items. No other valid selection costs less. A timeout after finding that witness permits a feasible answer without an optimality claim.

## 11. Evaluation, uncertainty and engineering

A truth set {A,B,C} and ranking [B,X,A] give Recall@3=2/3, hit=1 and reciprocal rank=1. Binary DCG is 1+1/log₂4=1.5. Ideal DCG is 1+1/log₂3+1/log₂4≈2.131, so NDCG≈.704. Coverage asks how many distinct candidates were surfaced across users. Novelty rewards rare products. Diversity rewards dissimilar items within a list. A list of irrelevant rarities can score well on both.

For paired bootstrap, keep both models' scores for each user together. Differences [.1,−.1,.3] have mean .1. A resample selecting indices [2,2,1] yields .167. Repeat and take percentile bounds. This estimates variability across users conditional on training. A time-block or multi-seed design addresses other questions. Two seeds alone cannot establish statistical superiority. See [metrics](../engine.py) and the actual [experiment table](METHODS.md).

For browser export, .327 rounds to 33 and reconstructs as .33. The test compares implementations using the same quantised vectors. A second experiment would be needed to measure quantisation loss. [browser.py](../browser.py) measures a full interaction, whereas [bench.py](../bench.py) isolates Python ranking. Their numbers answer different questions. Keep private IDs, feature fitting and long-running jobs behind the local boundary. Use the browser for inexpensive dot products and disposable state.

## Reading the final evidence

Compare seed 7 Transformer validation at epochs 4 and 20. Check the restored score against the entire curve. Validation selects checkpoints and blend weights. Reusing the same test period makes this comparison exploratory. Average each shopper’s paired difference across runs before resampling shoppers. Counting five observations per shopper would exaggerate precision.

Replay a basket as positive feedback with no search terms. Remove the profile and verify the popularity fallback. The validation weight probe is evidence about a purchase proxy. Explicit likes and dislikes can have different distributions.

## Capstone

Reproduce the tiny unfamiliar-schema fixture in [test_flow](../tests/test_ardie.py). Draw one user's baskets, locate the cutoffs and calculate one Recall@10 by hand. Next change the price limit, inspect the chosen group and verify the pence sum. Finally run a new synthetic drift seed in a separate experiment and explain why the original numbers need not repeat. Defending those decisions is more valuable than memorising a leaderboard.
