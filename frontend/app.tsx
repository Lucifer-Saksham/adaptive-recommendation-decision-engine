import React, { useState as state, useMemo, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Heart,
  Sun,
  Moon,
  Search,
  ThumbsDown,
  ArrowRight,
  RotateCcw,
  Database,
  ShoppingBasket,
  ArrowUpRight,
  ChevronDown,
  PanelsTopLeft,
  Check,
} from "lucide-react";
import { Art, Still } from "./Art";
import { Lab, Policy, Inspector } from "./Research";
import { rank, parse, optimise, type Event, type Item } from "./logic";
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
        <Database size={29} />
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
      <ol className="steps">
        {["Choose file", "Map columns", "Validate data", "Train & review"].map(
          (v, j) => (
            <li
              key={v}
              aria-current={
                (status ? 3 : quality ? 2 : data ? 1 : 0) === j
                  ? "step"
                  : undefined
              }
            >
              {j + 1} / {v}
            </li>
          ),
        )}
      </ol>
      <input
        disabled={status.startsWith("training")}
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
          <div
            className="scroll"
            tabIndex={0}
            role="region"
            aria-label="Uploaded sample"
          >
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
              <dl>
                {Object.entries(quality).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>
                      {typeof v === "boolean"
                        ? v
                          ? "Enabled"
                          : "Disabled"
                        : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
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
          <p role="status">
            {status.startsWith("training") && (
              <progress aria-label="Training in progress" />
            )}
            {status.replace(/\d{13}$/, "")}
          </p>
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
      {err && <p role="alert">{err}</p>}
    </section>
  );
}
function App() {
  const current = () =>
    Math.max(
      0,
      pages.findIndex(
        (t) => location.hash === "#" + t.toLowerCase().replaceAll(" ", "-"),
      ),
    );
  const [page, setPage] = state(current),
    [menu, toggle] = state(false),
    [notice, tell] = state(""),
    [dark, D] = state(localStorage.theme === "dark"),
    [catalogue, C] = state<Item[]>([]),
    [q, Q] = state(""),
    [cat, K] = state("All"),
    [events, E] = state<Event[]>(() =>
      JSON.parse(sessionStorage.ardie || "[]"),
    ),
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
    Promise.all(
      ["policy", "drift"].map((file) =>
        fetch("./" + file + ".json").then((r) => r.json()),
      ),
    )
      .then(([logged, simulation]) => ({ real: logged.real, ...simulation }))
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
      ? Promise.all(
          ["study-" + seed, "study", "replay"].map((file) =>
            fetch("./" + file + ".json").then((r) => r.json()),
          ),
        ).then(([detail, study, replay]) => ({ ...detail, study, replay }))
      : api("reports/" + id)
    )
      .then((a) => {
        if (active) R(a);
      })
      .catch(() => {
        if (active) R(false);
      });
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
    tell(
      e.length
        ? e.at(-1)?.[1] === 1
          ? "Liked · Feed updated"
          : "Hidden · Feed updated"
        : "Preferences reset",
    );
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
  const initial = useMemo(
    () =>
      page === 1 && events.length
        ? rank(catalogue, [], q, alpha).filter(
            (i) => cat === "All" || i.category === cat,
          )
        : [],
    [page, catalogue, q, cat, alpha, events.length],
  );
  const pick = rows.find((i) => i.id === selected) || rows[0];
  const cents = /^\d{1,5}(\.\d{1,2})?$/.test(budget)
    ? Math.max(0, Math.min(parsed.cap, Math.round(+budget * 100)))
    : NaN;
  const decision = useMemo(
    () =>
      page === 2
        ? optimise(rows, cents, count, required ? [required] : [], bonus)
        : null,
    [page, rows, cents, count, required, bonus],
  );
  const solutions = decision?.solutions ?? [];
  function P(n: number) {
    setPage(n);
    toggle(false);
    location.hash = pages[n].toLowerCase().replaceAll(" ", "-");
    window.scrollTo(0, 0);
    requestAnimationFrame(() =>
      document.querySelector("main")?.focus({ preventScroll: true }),
    );
  }
  useEffect(() => {
    function back() {
      setPage(current());
      toggle(false);
    }
    function shortcuts(e: KeyboardEvent) {
      if (e.key === "Escape" && document.querySelector(".menu")) {
        toggle(false);
        document.querySelector<HTMLButtonElement>(".switch")?.focus();
      }
      if (
        e.key === "/" &&
        !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>(".search input")?.focus();
      }
    }
    window.addEventListener("hashchange", back);
    window.addEventListener("keydown", shortcuts);
    return () => {
      window.removeEventListener("hashchange", back);
      window.removeEventListener("keydown", shortcuts);
    };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => tell(""), 2200);
    return () => clearTimeout(t);
  }, [notice, events]);
  const [suggest, showTips] = state(false);
  useEffect(() => {
    showTips(false);
    document
      .querySelector(".sub [aria-current]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [page]);
  const search = (
    <div
      className="finder"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) showTips(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") showTips(false);
      }}
    >
      <div className="search">
        <Search size={21} />
        <input
          type="text"
          aria-label="Search products"
          onFocus={() => showTips(true)}
          placeholder="Try “gifts under £30”"
          value={q}
          maxLength={180}
          onChange={(e) => {
            Q(e.target.value);
            W(12);
          }}
        />
        {q ? <button onClick={() => Q("")}>Clear</button> : <kbd>/</kbd>}
      </div>
      {suggest && !q && id === "r" && (
        <div className="suggest">
          <small>Try a search</small>
          {[
            "Decorative gifts under £30, excluding candles",
            "Bags under £5",
            "Tea sets without mugs",
          ].map((v) => (
            <button
              key={v}
              onClick={() => {
                Q(v);
                K("All");
                showTips(false);
                W(12);
              }}
            >
              {v}
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const tabs = (
    <>
      <div className="tabs" aria-label="Categories">
        {cats.map((c, j) => (
          <button
            key={c}
            aria-pressed={cat === c}
            onClick={() => {
              K(c);
              W(12);
            }}
          >
            {j ? c : "All items"}
          </button>
        ))}
      </div>
      {parsed.error ? (
        <p role="alert">
          Use one price limit, such as under £30 or up to £30.50.
        </p>
      ) : (
        q && (
          <p className="query">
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
  function nav(n: number) {
    return (
      <button
        key={n}
        aria-current={page === n ? "page" : undefined}
        onClick={() => P(n)}
      >
        {pages[n]}
      </button>
    );
  }
  const history = events.map(([id, v]) => ({
    item: catalogue.find((i) => i.id === id),
    v,
  }));
  const label = id === "r" ? "UCI Online Retail II" : "Private catalogue";
  const empty = (
    <div className="empty">
      {catalogue.length ? (
        <>
          <h2>No matching products</h2>
          <p>
            Clear the search and category, or review hidden items in Preference
            Studio.
          </p>
          <button
            className="action"
            onClick={() => {
              Q("");
              K("All");
            }}
          >
            Clear filters
          </button>
        </>
      ) : error ? (
        "Catalogue unavailable"
      ) : (
        <span role="status">Loading the catalogue…</span>
      )}
    </div>
  );
  return (
    <div
      className={"shell " + (dark ? "dark " : "") + (page >= 3 ? "lab" : "")}
    >
      <a
        href="#content"
        className="skip"
        onClick={(e) => {
          e.preventDefault();
          document.querySelector("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <header
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
        }}
      >
        <div className="wrap top">
          <button className="brand" onClick={() => P(0)}>
            <img width="36" height="36" src="./favicon.svg" alt="" />
            ardie
          </button>
          <nav aria-label="Discovery">{[0, 1, 2].map(nav)}</nav>
          <div className="tools">
            <button
              className="switch"
              aria-expanded={menu}
              onClick={() => toggle(!menu)}
            >
              <PanelsTopLeft size={17} />
              Workstation
              <ChevronDown size={15} />
            </button>
            <button
              className="theme"
              onClick={() => {
                D(!dark);
                localStorage.theme = dark ? "light" : "dark";
              }}
            >
              {dark ? <Sun size={19} /> : <Moon size={19} />}
              <span className="sr">{dark ? "Light theme" : "Dark theme"}</span>
            </button>
          </div>
          {menu && (
            <div className="menu">
              {pages.slice(3).map((_, i) => nav(i + 3))}
            </div>
          )}
        </div>
        {page >= 3 && (
          <nav className="wrap sub" aria-label="Research tools">
            {pages.slice(3).map((_, i) => nav(i + 3))}
          </nav>
        )}
      </header>
      <main id="content" tabIndex={-1} onClick={() => toggle(false)}>
        {error && (
          <div role="alert" className="wrap">
            {error} <button onClick={() => location.reload()}>Retry</button>
          </div>
        )}
        {page === 0 && (
          <div className="mast">
            <div className="wrap">
              <div className="copy">
                <small>
                  <span className="star">✳</span>{" "}
                  {id === "r" ? "Retail discovery" : "Your catalogue"}
                </small>
                <h1>Find your next favourite.</h1>
                <p>
                  Start with the products below. Like a few or hide those you
                  dislike to update your recommendations.
                </p>
                {search}
              </div>
              <Still />
            </div>
          </div>
        )}
        <div className="wrap view">
          {page !== 0 && (
            <div className="heading">
              <small>
                {page >= 3 ? "Intelligence workstation" : "Personal discovery"}{" "}
                &nbsp; / &nbsp; {local ? "Local studio" : "Browser demo"}
              </small>
              <div className="flex">
                <h1>{pages[page]}</h1>
                {page === 4 && id === "r" && (
                  <label>
                    Seed{" "}
                    <select
                      aria-label="Seed"
                      value={seed}
                      onChange={(e) => Z(+e.target.value)}
                    >
                      <option>7</option>
                      <option>19</option>
                      <option>31</option>
                      <option>43</option>
                      <option>59</option>
                    </select>
                  </label>
                )}
                {page === 6 && (
                  <button className="action" onClick={() => P(0)}>
                    Back to discovery
                  </button>
                )}
              </div>
            </div>
          )}
          {id !== "r" && (
            <div className="line">
              <span>
                {label} · {catalogue.length} items
              </span>
              <button onClick={() => open("r")}>Return to retail</button>
            </div>
          )}
          {page === 0 && (
            <>
              <div className="flex feed">
                <div>
                  <h2>
                    {q
                      ? "Search results"
                      : events.length
                        ? "Picked for you"
                        : "Popular finds"}{" "}
                    <sup>{rows.length}</sup>
                  </h2>
                  <p>
                    {id === "r"
                      ? "Historical UK prices · Stock unknown"
                      : "Ranked from your catalogue"}
                  </p>
                </div>
                <button className="action" onClick={() => P(2)}>
                  <ShoppingBasket size={18} />
                  Build a basket
                </button>
              </div>
              {tabs}
              {!rows.length && empty}
              <div className="products">
                {rows.slice(0, limit).map((i) => {
                  const liked =
                    events.filter((e) => e[0] === i.id).at(-1)?.[1] === 1;
                  return (
                    <article key={i.id}>
                      <Art item={i} />
                      <button
                        className="love"
                        aria-label={"Like " + i.title}
                        aria-pressed={liked}
                        onClick={() => feedback([...events, [i.id, 1]])}
                      >
                        <Heart
                          size={19}
                          fill={liked ? "currentColor" : "none"}
                        />
                      </button>
                      <div className="meta">
                        <small>{i.category}</small>
                        <strong>{money(i.price)}</strong>
                      </div>
                      <h3>{title(i)}</h3>
                      <div className="flex">
                        <button
                          className="why"
                          onClick={() => {
                            H(i.id);
                            P(6);
                          }}
                        >
                          Why this? <ArrowUpRight size={14} />
                        </button>
                        <button
                          aria-label={"Dislike " + i.title}
                          onClick={() => feedback([...events, [i.id, -1]])}
                        >
                          <ThumbsDown size={16} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              {rows.length > limit && (
                <button className="more" onClick={() => W(limit + 12)}>
                  Show more <ChevronDown size={16} />
                </button>
              )}
            </>
          )}
          {page === 1 && (
            <div className="split">
              <section>
                <h2>What shapes your feed</h2>
                <p>
                  Every reaction changes your session profile and category
                  confidence. The trained neural weights stay fixed.
                </p>
                {events.length ? (
                  <>
                    <div className="key">
                      − Hidden <span>Liked +</span>
                    </div>
                    {cats.slice(1).map((c) => {
                      const group = history.filter(
                          (h) => h.item?.category === c,
                        ),
                        pos = group.filter((h) => h.v === 1).length,
                        neg = group.length - pos;
                      return (
                        <div key={c} className="metric part">
                          <span>{c}</span>
                          <i>
                            <em
                              style={{
                                right: "50%",
                                width: (50 * neg) / events.length + "%",
                              }}
                            />
                            <em
                              style={{
                                left: "50%",
                                width: (50 * pos) / events.length + "%",
                                background: "var(--ink)",
                              }}
                            />
                          </i>
                          <strong>
                            −{neg} / +{pos}
                          </strong>
                        </div>
                      );
                    })}
                    {rows.length > 0 && (
                      <div className="moves">
                        <h2>How your top picks moved</h2>
                        <p>
                          Before and after your reactions, using the same
                          search, category and exploration setting.
                        </p>
                        {rows.slice(0, 3).map((r, j) => (
                          <button
                            className="line"
                            key={r.id}
                            onClick={() => {
                              H(r.id);
                              P(6);
                            }}
                          >
                            <Art item={r} />
                            <span>{title(r)}</span>
                            <strong>
                              #{initial.findIndex((i) => i.id === r.id) + 1} → #
                              {j + 1}
                            </strong>
                          </button>
                        ))}
                      </div>
                    )}
                    <button className="more" onClick={() => feedback([])}>
                      <RotateCcw size={15} />
                      Reset preferences
                    </button>
                  </>
                ) : (
                  <Still />
                )}
              </section>
              <section>
                <h2>Session history</h2>
                <p>{events.length} of 100 recent reactions · Newest first</p>
                {!events.length && (
                  <p>Like or hide an item to start your history.</p>
                )}
                {history
                  .slice()
                  .reverse()
                  .map(
                    ({ item, v }, j) =>
                      item && (
                        <div key={j} className="line">
                          <Art item={item} />
                          <span>{title(item)}</span>
                          <strong>{v === 1 ? "Liked" : "Hidden"}</strong>
                        </div>
                      ),
                  )}
                <button className="action" onClick={() => P(0)}>
                  Continue discovering <ArrowRight size={16} />
                </button>
              </section>
            </div>
          )}
          {page === 2 && (
            <>
              {search}
              {tabs}
              <div className="split basket">
                <section>
                  <h2>Basket constraints</h2>
                  <div className="controls">
                    <label>
                      Budget (£)
                      <input
                        inputMode="decimal"
                        value={budget}
                        onChange={(e) => B(e.target.value)}
                      />
                    </label>
                    <label>
                      Exact count
                      <select
                        value={count}
                        onChange={(e) => N(+e.target.value)}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Required category
                      <select
                        value={required}
                        onChange={(e) => U(e.target.value)}
                      >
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
                    All {rows.length} filtered products are considered. Unpriced
                    items cannot enter a basket. The lower of the search limit
                    and budget applies. {id === "r" && "Prices are historical."}
                  </p>
                </section>
                <section>
                  {!solutions.length && !parsed.error && (
                    <div role="alert">
                      <h2>
                        {!Number.isFinite(cents)
                          ? "Check your budget"
                          : decision?.status === "unresolved"
                            ? "Result unresolved"
                            : "No feasible basket"}
                      </h2>
                      {!Number.isFinite(cents)
                        ? "Use pounds with up to two decimal places."
                        : decision?.reason}
                    </div>
                  )}
                  {decision?.status === "feasible" && (
                    <p role="status">{decision.reason}</p>
                  )}{" "}
                  {solutions.map((s, j) => (
                    <div key={j} className="result">
                      <div className="flex">
                        <h2>
                          {j
                            ? "Alternative"
                            : decision?.status === "optimal"
                              ? "Optimal basket"
                              : "Feasible basket"}
                        </h2>
                        <h2>{money(s.cost)}</h2>
                      </div>
                      <meter
                        min={0}
                        max={cents}
                        value={s.cost}
                        aria-label="Budget used"
                      />
                      <p>
                        {money(cents - s.cost)} remaining · {fmt(s.utility)}{" "}
                        utility
                      </p>
                      {s.items.map((i) => (
                        <div className="line" key={i.id}>
                          <Art item={i} />
                          <span>{title(i)}</span>
                          <strong>{money(i.price)}</strong>
                        </div>
                      ))}
                      <p>
                        <Check size={16} /> All constraints met
                      </p>
                    </div>
                  ))}
                </section>
              </div>
            </>
          )}
          <div hidden={page !== 3} className="dataset">
            <Studio local={local} open={open} />
            {!local && (
              <ol className="process">
                {[
                  "Import CSV or Parquet",
                  "Map and validate fields",
                  "Train on chronological splits",
                  "Compare validation results",
                ].map((v, i) => (
                  <li key={v}>
                    <small>0{i + 1}</small>
                    {v}
                  </li>
                ))}
              </ol>
            )}
          </div>
          {page === 4 && <Lab report={report} />}
          {page === 5 && <Policy pol={pol} alpha={alpha} A={A} />}
          {page === 6 && (
            <Inspector rows={rows} pick={pick} H={H} catalogue={catalogue} />
          )}
          {page === 7 && (
            <div className="split">
              <section>
                <h2>From baskets to rankings</h2>
                <ol className="process">
                  {[
                    "DuckDB · Chronological baskets",
                    "PyTorch · Offline model training",
                    "Export · Retail item vectors",
                    "Browser · Session feedback",
                    "Optimiser · Feasible baskets",
                  ].map((v, j) => (
                    <li key={v}>
                      <small>0{j + 1}</small>
                      {v}
                    </li>
                  ))}
                </ol>
              </section>
              <section>
                <h2>What runs here</h2>
                <p>
                  The browser combines exported item vectors, collaborative item
                  similarity and session feedback. Model Lab reports separate
                  offline experiments. Training requires the local studio.
                </p>
                <p>
                  Retail prices use training-period medians. Categories are
                  keyword rules. Illustrations are indicative. Purchases reveal
                  neither impressions nor live availability.
                </p>
                <p>
                  Adapted from D. Chen,{" "}
                  <a href="https://doi.org/10.24432/C5CG6D">Online Retail II</a>
                  , UCI, and Saito et al.,{" "}
                  <a href="https://research.zozo.com/data.html">
                    Open Bandit Dataset
                  </a>
                  , under{" "}
                  <a href="https://creativecommons.org/licenses/by/4.0/">
                    CC BY 4.0
                  </a>
                  .
                </p>
                {["METHODS", "DATA", "ENGINEERING", "LEARNING"].map((v, j) => (
                  <a
                    className="line"
                    key={v}
                    href={repo + "/blob/main/docs/" + v + ".md"}
                  >
                    {
                      [
                        "Model cards and results",
                        "Data and reproduction",
                        "Architecture and API",
                        "Learning handbook",
                      ][j]
                    }
                    <ArrowUpRight size={16} />
                  </a>
                ))}
              </section>
            </div>
          )}
        </div>
      </main>
      <footer className="wrap">
        <div className="flex">
          <span>
            {id === "r"
              ? label + " · " + catalogue.length + " items"
              : "Session ranking · Private data"}
          </span>
          <a href={repo}>
            {local ? "Local studio" : "Browser demo"} · GitHub ↗
          </a>
        </div>
        <nav aria-label="Workstation links">
          {pages.slice(3).map((_, i) => nav(i + 3))}
        </nav>
      </footer>
      <div className="toast" role="status">
        {notice}
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
