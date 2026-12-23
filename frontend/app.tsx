import React, { useState as state, useMemo, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  Heart,
  ShoppingBasket,
  Database,
  ChartNoAxesCombined,
  Orbit,
  ScanSearch,
  Layers,
  Sun,
  Moon,
  Search,
  ThumbsDown,
  ShoppingBag,
  Lamp,
  Coffee,
  Flower2,
  Notebook,
  Package,
  ArrowRight,
  RotateCcw,
  AudioLines,
} from "lucide-react";
import { rank, parse, solve, type Event, type Item, type Row } from "./logic";
import "./style.css";
const pages = [
  "Discover",
  "Preference Studio",
  "Basket Optimiser",
  "Dataset Studio",
  "Model Lab",
  "Policy Lab",
  "Decision Inspector",
  "System Overview",
];
const icons = [
  Compass,
  Heart,
  ShoppingBasket,
  Database,
  ChartNoAxesCombined,
  Orbit,
  ScanSearch,
  Layers,
];
const art: Record<string, typeof Coffee> = {
  Bags: ShoppingBag,
  Lighting: Lamp,
  Kitchen: Coffee,
  Decor: Flower2,
  Stationery: Notebook,
  Other: Package,
};
const money = (p: number | null) =>
  p === null ? "Unpriced" : "£" + (p / 100).toFixed(2);
const fmt = (n: number) => n.toFixed(4);
const title = (i: Item) =>
  i.title.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const repo =
  "https://github.com/Lucifer-Saksham/adaptive-recommendation-decision-engine";
async function api(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
) {
  const res = await fetch("/api/" + path, {
    method,
    body: body instanceof FormData ? body : JSON.stringify(body),
    headers:
      body instanceof FormData ? {} : { "Content-Type": "application/json" },
  });
  const d = await res.json();
  if (!res.ok) throw Error(JSON.stringify(d.detail));
  return d;
}
function Studio({
  local,
  open,
}: {
  local: boolean;
  open: (id: string) => void;
}) {
  const [data, set] = state<any>(),
    [cols, map] = state<Record<string, string>>({}),
    [quality, show] = state<any>(),
    [status, update] = state(""),
    [event, kind] = state("purchase"),
    [err, fail] = state("");
  async function act(fn: () => Promise<void>) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    }
  }
  useEffect(() => {
    if (!status.startsWith("training")) return;
    const t = setTimeout(
      () =>
        act(async () => {
          const d = await api("jobs/" + data.id);
          update(d.status + " " + d.stage + " " + Date.now());
        }),
      1200,
    );
    return () => clearTimeout(t);
  }, [status]);
  if (!local)
    return (
      <section>
        <Database />
        <h2>Train on your own machine</h2>
        <p>
          CSV and Parquet imports stay on your computer. Launch the local studio
          to map fields, check data quality, train models and inspect results.
        </p>
        <a href={repo + "#local-studio"}>Local setup ↗</a>
      </section>
    );
  return (
    <section>
      <h2>Import positive interactions</h2>
      <p>
        CSV or Parquet · 8 MB · 50,000 rows · GBP prices only. Without users or
        times, only catalogue discovery is available.
      </p>
      <input
        aria-label="Dataset"
        type="file"
        accept=".csv,.parquet"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f)
            act(async () => {
              const form = new FormData();
              form.append("file", f);
              const d = await api("datasets", form);
              set(d);
              show(null);
              update("");
              const a: Record<string, string> = {};
              for (const c of d.columns)
                a[
                  (
                    {
                      user_id: "u",
                      item_id: "i",
                      timestamp: "t",
                      quantity: "qty",
                      description: "title",
                    } as any
                  )[c.toLowerCase()] || c.toLowerCase()
                ] = c;
              map(a);
            });
        }}
      />
      {data && (
        <>
          <h3>{data.rows} rows</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {data.columns.map((c: string) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.sample.map((r: string[], j: number) => (
                  <tr key={j}>
                    {r.map((v, k) => (
                      <td key={k}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="controls">
            <label>
              Event
              <select
                value={event}
                onChange={(e) => {
                  kind(e.target.value);
                  show(null);
                }}
              >
                {["purchase", "rating", "click", "like"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {Object.entries({
              u: "User",
              i: "Item",
              t: "Time",
              title: "Title",
              price: "Price",
              currency: "Currency",
              rating: "Rating",
              qty: "Quantity",
              basket: "Invoice",
              event_id: "Event ID",
              category: "Category",
              available: "Available",
              context: "Context",
              reward: "Reward",
              logged_propensity: "Logged propensity",
            }).map(([k, v]) => (
              <label key={k}>
                {v}
                <select
                  value={cols[k] || ""}
                  onChange={(e) => {
                    map({ ...cols, [k]: e.target.value });
                    show(null);
                  }}
                >
                  <option value="">Skip</option>
                  {data.columns.map((c: string) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button
            onClick={() =>
              act(async () =>
                show(
                  await api("datasets/" + data.id + "/validate", {
                    columns: cols,
                    event,
                  }),
                ),
              )
            }
          >
            Validate
          </button>
          {quality && (
            <>
              <p>
                {Object.entries(quality)
                  .map(([k, v]) => k + " " + String(v))
                  .join(" · ")}
              </p>
              {quality.training &&
                !status.startsWith("ready") &&
                !status.startsWith("training") && (
                  <button
                    onClick={() =>
                      act(async () =>
                        update((await api("jobs/" + data.id, {})).status),
                      )
                    }
                  >
                    Train models
                  </button>
                )}
              {status.startsWith("training") && (
                <button
                  onClick={() =>
                    act(async () => {
                      await api("jobs/" + data.id, undefined, "DELETE");
                    })
                  }
                >
                  Cancel
                </button>
              )}
              {(!quality.training || status.startsWith("ready")) && (
                <button onClick={() => open(data.id)}>Open in Discover</button>
              )}
            </>
          )}
          <p role="status">{status.replace(/\d{13}$/, "")}</p>
          <button
            onClick={() =>
              act(async () => {
                await api("datasets/" + data.id, undefined, "DELETE");
                set(null);
                open("r");
              })
            }
          >
            Delete dataset
          </button>
        </>
      )}
      <p role="alert">{err}</p>
    </section>
  );
}
function Lab({ report: r }: { report: any }) {
  const [metric, M] = state("NDCG10"),
    [split, S] = state("test");
  if (!r)
    return <section>No temporal run available for this catalogue.</section>;
  const rows = Object.keys(r[split]).sort(
    (a, b) => r[split][b][metric] - r[split][a][metric],
  );
  return (
    <>
      <section>
        <h2>Full ranking · {r.catalogue} candidates</h2>
        <p>
          Seed {r.seed} · validation choice {r.winner} · {r.encoder} ·{" "}
          {r.seconds.toFixed(1)} s total
        </p>
        <div className="controls">
          <select
            aria-label="Split"
            value={split}
            onChange={(e) => S(e.target.value)}
          >
            <option>test</option>
            <option>validation</option>
          </select>
          <select
            aria-label="Metric"
            value={metric}
            onChange={(e) => M(e.target.value)}
          >
            {Object.keys(r.test.Hybrid).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        {rows.map((k) => (
          <div className="bar" key={k}>
            <span>{k}</span>
            <div>
              <b
                style={{
                  width:
                    (100 * r[split][k][metric]) /
                      (r[split][rows[0]][metric] || 1) +
                    "%",
                }}
              />
            </div>
            {fmt(r[split][k][metric])}
          </div>
        ))}
        <p>
          Hybrid minus popularity · paired 95% Recall@10 interval [
          {r.ci.map(fmt).join(", ")}]
        </p>
      </section>
      <section>
        <h2>Validation NDCG@10 by epoch</h2>
        {Object.keys(r.curves).map((k) => (
          <p key={k}>
            <strong>{k}</strong> ·{" "}
            {r.curves[k].map((z: number[]) => fmt(z[1])).join(" → ")} ·{" "}
            {r.models[k][0].toFixed(2)} s on {r.models[k][2]}
          </p>
        ))}
        <p>
          Test users · {r.cohorts[1].total} total, {r.cohorts[1].cold} unseen,{" "}
          {r.cohorts[1].eligible} eligible. Up to 512 sampled.
        </p>
      </section>
    </>
  );
}
function App() {
  const [page, P] = state(0),
    [dark, D] = state(false),
    [catalogue, C] = state<Item[]>([]),
    [q, Q] = state(""),
    [cat, K] = state("All"),
    [events, E] = state<Event[]>(JSON.parse(sessionStorage.ardie || "[]")),
    [id, I] = state("r"),
    [local, L] = state(false),
    [report, R] = state<any>(),
    [pol, Y] = state<any>(),
    [error, F] = state(""),
    [seed, Z] = state(7),
    [alpha, A] = state(0.15),
    [selected, H] = state(""),
    [budget, B] = state("15"),
    [count, N] = state(3),
    [required, U] = state(""),
    [bonus, V] = state(0.1),
    [limit, W] = state(12);
  useEffect(() => {
    if (["localhost", "127.0.0.1"].includes(location.hostname))
      api("health")
        .then((x) => L(x.local))
        .catch(() => {});
    fetch("./policy.json")
      .then((r) => r.json())
      .then(Y)
      .catch(() => F("Policy report unavailable"));
  }, []);
  useEffect(() => {
    let active = true;
    C([]);
    F("");
    (id === "r"
      ? fetch("./catalogue.json").then((r) => r.json())
      : api("catalogue/" + id)
    )
      .then((a) => {
        if (active) C(a);
      })
      .catch(() => F("Catalogue unavailable. Reload or switch to retail."));
    return () => {
      active = false;
    };
  }, [id]);
  useEffect(() => {
    let active = true;
    R(null);
    (id === "r"
      ? fetch("./r-" + seed + ".json").then((r) => r.json())
      : api("reports/" + id)
    )
      .then((a) => {
        if (active) R(a);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id, seed]);
  function open(key: string) {
    I(key);
    E([]);
    sessionStorage.removeItem("ardie");
    sessionStorage.removeItem("sid");
    K("All");
    Q("");
    U("");
    P(0);
  }
  function feedback(e: Event[]) {
    if (local) {
      const session = (sessionStorage.sid ||= crypto.randomUUID());
      const action = e.at(-1);
      const request = action
        ? api("feedback/" + id, { session, item: action[0], reward: action[1] })
        : api("session/" + id + "/" + session, undefined, "DELETE");
      request.catch(() =>
        F("Could not save local feedback. Session ranking still works."),
      );
    }
    E(e.slice(-100));
    if (id === "r") sessionStorage.ardie = JSON.stringify(e.slice(-100));
  }
  const parsed = parse(q),
    cats = ["All", ...new Set(catalogue.map((i) => i.category))];
  const rows = useMemo(
    () =>
      rank(catalogue, events, q, alpha).filter(
        (i) => cat === "All" || i.category === cat,
      ),
    [catalogue, events, q, cat, alpha],
  );
  const pick = rows.find((i) => i.id === selected) || rows[0];
  const cents = /^\d{1,5}(\.\d{1,2})?$/.test(budget)
    ? Math.min(parsed.cap, Math.round(+budget * 100))
    : NaN;
  const solutions =
    page === 2
      ? solve(
          rows.slice(0, 24),
          cents,
          count,
          required ? [required] : [],
          bonus,
        )
      : [];
  const search = (
    <>
      <div className="search">
        <Search size={20} />
        <input
          aria-label="Search products"
          maxLength={180}
          value={q}
          onChange={(e) => Q(e.target.value)}
          placeholder="Find decorative gifts under £30, excluding candles"
        />
        {q && <button onClick={() => Q("")}>Clear</button>}
      </div>
      <div className="chips">
        {cats.map((c) => (
          <button key={c} aria-pressed={cat === c} onClick={() => K(c)}>
            {c}
          </button>
        ))}
      </div>
      {parsed.error ? (
        <p role="alert">Use one limit such as under £30 or up to £30.50.</p>
      ) : (
        q && (
          <p>
            {parsed.terms.join(" · ") || "All items"}{" "}
            {Number.isFinite(parsed.cap) && " · maximum " + money(parsed.cap)}{" "}
            {parsed.exclude.length > 0 &&
              " · excluding " + parsed.exclude.join(", ")}{" "}
            · Matches first, then related items
          </p>
        )
      )}
    </>
  );
  return (
    <div className={dark ? "shell dark" : "shell"}>
      <aside>
        <div className="logo">
          <AudioLines />
          ARDIE
        </div>
        <nav>
          {pages.map((v, i) => {
            const Icon = icons[i];
            return (
              <React.Fragment key={v}>
                {(i === 0 || i === 3) && (
                  <small>{i ? "ENGINEERING" : "WORKSPACE"}</small>
                )}
                <button
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => {
                    P(i);
                    window.scrollTo(0, 0);
                  }}
                >
                  <Icon size={18} />
                  {v}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="bottom">
          <small>SESSION</small>
          <p>{events.length} reactions</p>
          <button onClick={() => D(!dark)}>
            {dark ? <Sun /> : <Moon />}
            {dark ? "Light" : "Dark"} theme
          </button>
        </div>
      </aside>
      <main>
        <header>
          <span>
            <i /> {local ? "Local studio" : "Browser demo"}
          </span>
          <span>
            {id === "r" ? "UCI Online Retail II" : "Private catalogue"} ·{" "}
            {catalogue.length} items
          </span>
          {id !== "r" && (
            <button onClick={() => open("r")}>Return to retail</button>
          )}
        </header>
        <h1>{pages[page]}</h1>
        {error && <p role="alert">{error}</p>}
        {page === 0 && (
          <>
            <p>
              {events.length
                ? "Your reactions shape this ranking."
                : "Choose a category or like an item to personalise your feed."}{" "}
              {id === "r" && "Prices are historical. Stock is unknown."}
            </p>
            {search}
            <div className="between">
              <h2>
                {q
                  ? "Search results"
                  : events.length
                    ? "Picked for you"
                    : "Popular finds"}
              </h2>
              <button className="link" onClick={() => P(2)}>
                Build a basket <ArrowRight size={16} />
              </button>
            </div>
            {!rows.length && (
              <p>
                {catalogue.length
                  ? "No eligible products. Clear your filters or reset preferences."
                  : "Loading catalogue…"}
              </p>
            )}
            <div className="grid">
              {rows.slice(0, limit).map((i) => {
                const Icon = Object.hasOwn(art, i.category)
                  ? art[i.category]
                  : Package;
                const liked =
                  events.filter((e) => e[0] === i.id).at(-1)?.[1] === 1;
                return (
                  <article key={i.id}>
                    <div className={"art " + i.category}>
                      <Icon size={50} strokeWidth={1.3} />
                      <button
                        aria-label={"Like " + i.title}
                        aria-pressed={liked}
                        onClick={() => feedback([...events, [i.id, 1]])}
                      >
                        <Heart
                          size={18}
                          fill={liked ? "currentColor" : "none"}
                        />
                      </button>
                    </div>
                    <div className="body">
                      <small>{i.category.toUpperCase()}</small>
                      <h3>{title(i)}</h3>
                      <div className="between">
                        <strong>{money(i.price)}</strong>
                        <button
                          className="link"
                          onClick={() => {
                            H(i.id);
                            P(6);
                          }}
                        >
                          Why this?
                        </button>
                        <button
                          aria-label={"Dislike " + i.title}
                          onClick={() => feedback([...events, [i.id, -1]])}
                        >
                          <ThumbsDown size={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            {rows.length > limit && (
              <button className="more" onClick={() => W(limit + 12)}>
                Show more
              </button>
            )}
          </>
        )}
        {page === 1 && (
          <section>
            <h2>Session history</h2>
            <p>
              Likes and dislikes update your item profile and category
              confidence immediately. Neural weights stay fixed. Your last 100
              reactions count.
            </p>
            <button onClick={() => feedback([])}>
              <RotateCcw size={16} /> Reset preferences
            </button>
            {[...events].reverse().map(([k, v], j) => (
              <p key={j}>
                {v > 0 ? "Liked" : "Hidden"} ·{" "}
                {catalogue.find((i) => i.id === k)?.title}
              </p>
            ))}
          </section>
        )}
        {page === 2 && (
          <>
            {search}
            <section>
              <h2>Basket constraints</h2>
              <div className="controls">
                <label>
                  Budget (£)
                  <input value={budget} onChange={(e) => B(e.target.value)} />
                </label>
                <label>
                  Exact count
                  <select value={count} onChange={(e) => N(+e.target.value)}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Required category
                  <select value={required} onChange={(e) => U(e.target.value)}>
                    <option value="">Any</option>
                    {cats.slice(1).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Diversity +{bonus}
                  <input
                    type="range"
                    min="0"
                    max=".5"
                    step=".05"
                    value={bonus}
                    onChange={(e) => V(+e.target.value)}
                  />
                </label>
              </div>
              <p>
                Exact search over the first {Math.min(24, rows.length)} filtered
                candidates. The lower of the search limit and basket budget
                applies.
              </p>
              {!solutions.length && (
                <p role="alert">
                  {!Number.isFinite(cents)
                    ? "Enter pounds with up to two decimals."
                    : "Infeasible. Check prices, increase the budget, reduce count or change the category."}
                </p>
              )}
              {solutions.map((s, j) => (
                <div key={j}>
                  <h2>
                    {j ? "Alternative" : "Optimal"} · {money(s.cost)}
                  </h2>
                  {s.items.map((i) => (
                    <p className="between" key={i.id}>
                      {title(i)} <b>{money(i.price)}</b>
                    </p>
                  ))}
                  <strong>
                    {money(cents - s.cost)} left · utility {fmt(s.utility)} ·
                    constraints met
                  </strong>
                </div>
              ))}
            </section>
          </>
        )}
        <div hidden={page !== 3}>
          <Studio local={local} open={open} />
        </div>
        {page === 4 && (
          <>
            {id === "r" && (
              <button onClick={() => Z(seed === 7 ? 19 : 7)}>
                Switch to seed {seed === 7 ? 19 : 7}
              </button>
            )}
            <Lab report={report} />
          </>
        )}
        {page === 5 && pol && (
          <>
            <section>
              <h2>Exploration in your feed</h2>
              <label>
                LinUCB bonus · {alpha}
                <input
                  type="range"
                  min="0"
                  max=".6"
                  step=".01"
                  value={alpha}
                  onChange={(e) => A(+e.target.value)}
                />
              </label>
              <p>
                Higher values favour categories with fewer reactions. Zero
                disables the bonus.
              </p>
            </section>
            <section>
              <h2>Synthetic · preference change at step 500</h2>
              <p>
                Rewards over 1,000 decisions · regret vs oracle · steps to
                recover
              </p>
              {Object.entries(pol.synthetic).map(([k, v]: [string, any]) => (
                <p className="between" key={k}>
                  {k}
                  <strong>
                    {v.reward} / {v.regret} / {v.delay ?? "unrecovered"}
                  </strong>
                </p>
              ))}
            </section>
            <section>
              <h2>Real logs · Open Bandit</h2>
              <p>
                Men campaign, left position, random logging. Offline estimates
                only. The highest weight is 17.5. Model error and uneven weights
                can change the estimate.
              </p>
              {Object.entries(pol.real).map(([k, v]: [string, any]) => (
                <p className="between" key={k}>
                  {k}
                  <b>{Number.isInteger(v) ? v : v.toFixed(6)}</b>
                </p>
              ))}
            </section>
          </>
        )}
        {page === 6 && (
          <section>
            <h2>Session ranker · LinUCB 1</h2>
            {pick ? (
              <>
                <select
                  aria-label="Inspect candidate"
                  value={pick.id}
                  onChange={(e) => H(e.target.value)}
                >
                  {rows.map((r, j) => (
                    <option key={r.id} value={r.id}>
                      {j + 1}. {title(r)}
                    </option>
                  ))}
                </select>
                <p>
                  Current rank {rows.indexOf(pick) + 1} · initial unfiltered
                  rank{" "}
                  {rank(catalogue, [], "").findIndex((i) => i.id === pick.id) +
                    1}{" "}
                  · score {fmt(pick.score)}
                </p>
                {Object.entries(pick.parts).map(([k, v], j) => (
                  <p key={k} className="between">
                    {
                      [
                        "Popularity",
                        "Category feedback",
                        "Exploration bonus",
                        "Text similarity",
                        "Two-tower similarity",
                        "Co-purchase",
                        "Search terms",
                      ][j]
                    }
                    <b>{fmt(v)}</b>
                  </p>
                ))}
                <p>
                  These contributions sum to a ranking score, not a probability.
                  Category and text filters apply before basket selection.
                </p>
              </>
            ) : (
              <p>No eligible items.</p>
            )}
          </section>
        )}
        {page === 7 && (
          <section>
            <h2>How ARDIE works</h2>
            <p>
              DuckDB prepares chronological baskets. PyTorch learns item
              representations. The browser combines exported item vectors,
              co-purchases and local session feedback. Model Lab reports
              separate offline experiments.
            </p>
            <p>
              Retail prices use training-period medians. Categories are keyword
              rules. Product symbols are illustrative. Purchases do not reveal
              impressions or availability.
            </p>
            <p>
              Adapted from D. Chen,{" "}
              <a href="https://doi.org/10.24432/C5CG6D">Online Retail II</a>,
              UCI, and Saito et al.,{" "}
              <a href="https://research.zozo.com/data.html">
                Open Bandit Dataset
              </a>
              , under{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/">
                CC BY 4.0
              </a>
              .
            </p>
            <a href={repo}>Code, model cards and reproducibility ↗</a>
          </section>
        )}
        <footer>
          ARDIE · Adaptive Recommendation &amp; Decision Intelligence Engine
        </footer>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
