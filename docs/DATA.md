# Data register and reproduction

Downloaded 23 December 2026. [The machine-readable source manifest](../fetch.py) pairs every direct URL with its SHA-256, including the three encoder files. It fails closed on changed bytes. [Notices and citations](../THIRD_PARTY_NOTICES.md) apply separately from the MIT code licence.

|Source and version|Archive bytes|Observed data and transformation|Release boundary|
|---|---:|---|---|
|[Daqing Chen, UCI Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii), DOI 10.24432/C5CG6D|45,622,418|1,067,371 rows on two sheets. Invoice, stock code, description, quantity, date, unit price, customer, country. 802,632 retained. Train 561,839, validation 120,388, test 120,405.|CC BY 4.0 permits adaptation and sharing with attribution. Publish only the 600-item reduced catalogue, quantised item vectors, similarities, aggregate experiments and screenshots. No customer or invoice identifiers.|
|[GroupLens MovieLens 1M](https://grouplens.org/datasets/movielens/1m/)|5,917,549|1,000,209 user, movie, star and Unix-time ratings. Join titles on movie ID. 575,281 ratings of at least four stars. Train 402,696, validation 86,292, test 86,293.|Archive README research licence requires citation, prohibits implied endorsement, requires permission for redistribution and prior faculty permission for commercial or revenue-bearing use. Keep rows, exports, checkpoints and generated evaluation files local.|
|[ZOZO Open Bandit Dataset 1.0](https://research.zozo.com/data.html), 18 August 2020|412,931,917|Random/men partition 452,949 impressions. Timestamp, item action, position, click, propensity, user features and affinity. Position one yields 150,936 observations split evenly. Other campaigns and BTS excluded.|Archive README CC BY 4.0. Publish attributed aggregate estimates only. The Apache 2.0 licence of the separate [OBP software](https://github.com/st-tech/zr-obp) is distinct.|
|[sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)|See manifest|Apache 2.0 model. BERT, masked mean pooling, normalised 384-dimensional vectors, 64-token limit.|Local weights only. Item outputs are quantised. No hosted inference.|

## Interpret the inputs

The UCI adapter requires a customer, title, positive quantity and price, a non-cancelled invoice and five digits plus optional letters in a stock code. This conservative code rule may remove unusual products. Do not assume perfect return matching or complete removal of administrative lines. No global row deduplication is applied. Duplicate exports can affect frequency and median prices. A customer and timestamp define a set for training, including coincident invoices. Repeated events on different timestamps remain. Country is discarded. No impression, stock or negative label is inferred.

Movie ratings are positive evidence conditional on rating activity. A timestamp may be a batch of ratings, not a viewing time. The release makes no claim that movies and retail have identical behaviour. Open Bandit is a different task with a different action space. Random exposures at one position support per-position policy evaluation, not a joint slate intervention.

## Reproduce on an empty checkout

After the [local setup](../README.md#local-studio), review the research conditions first. Run from the repository root.

```sh
source .venv/bin/activate
python fetch.py
python sources.py
python preflight.py
python engine.py
python -c 'import engine; engine.run("r",7,epochs=5,patience=4,lr_scale=.5,decay=.03,pilot=True)'
python replay.py
python drift.py
python summarise.py
python experiments.py
python benchmark_baskets.py
python analytics.py
python policy.py
python bench.py
```

The study uses Python 3.14.2, Node 22.20.0 and MacBook Pro M3 Pro, 18 GiB, macOS 27.2.1. Set ARDIE_CPU=1 to force CPU. Use the committed retail export for replay. Install frontend dependencies and Chrome before benchmarking. Study outputs and private paired arrays live under data/final. The validation probe is separate. Run summarise.py after both domains finish and review generated retail reports before publication. Random seeds 7, 19, 31, 43 and 59 control initialisation, batches and target selection. Floating-point and accelerator kernels can vary. For a repeat run use a new directory. Existing seed reports are completion markers, not automatic invalidation when source code changes. MiniLM embeddings are keyed by title-list hash. Generic runs add a dataset namespace. A new encoder requires a fresh cache.

The raw paths are data/{r,m,o}.zip. The conversion writes r.csv and m.csv, then Parquet, safe tensor files, item exports and seed reports under data/. Only manually reviewed retail outputs are copied to frontend/public. Never replace that folder wholesale with data/. A downloaded MovieLens archive includes the original usage terms in ml-1m/README.
