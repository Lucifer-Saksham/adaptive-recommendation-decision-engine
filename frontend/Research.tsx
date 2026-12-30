import { useState } from "react";
import { Art } from "./Art";
import { rank, type Item, type Row } from "./logic";
const num = (v: number) => v.toFixed(4);
function Plot({
  series,
  step = 1,
  label,
  bands,
  changes = [],
}: {
  series: Record<string, number[]>;
  step?: number;
  label: string;
  bands?: Record<string, any>;
  changes?: number[];
}) {
  const names = Object.keys(series),
    [choice, set] = useState(names.includes("LinUCB") ? "LinUCB" : names[0]),
    values = series[choice] || series[names[0]],
    [pos, at] = useState(100);
  const band = bands?.[choice];
  const max =
      Math.max(...Object.values(series).flat(), ...(band?.high || []), 0.0001) *
      1.1,
    len = Math.max(...Object.values(series).map((v) => v.length)),
    idx = Math.round((pos / 100) * (values.length - 1));
  const x = (i: number) => 35 + (i * 500) / Math.max(1, len - 1),
    y = (v: number) => 177 - (v / max) * 152;
  return (
    <div className="plot">
      <div className="flex">
        <label>
          {label}
          <select value={choice} onChange={(e) => set(e.target.value)}>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <strong>
          {step === 1 ? "Epoch" : "Step"} {(idx + 1) * step} ·{" "}
          {step === 1 ? num(values[idx]) : values[idx]}
        </strong>
      </div>
      <svg
        viewBox="0 0 560 206"
        role="img"
        aria-label={choice + " " + label + " " + values.join(", ")}
      >
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <path d={`M35 ${y(v * max)}h500`} stroke="var(--line)" />
            <text x="1" y={y(v * max) + 4}>
              {(v * max).toFixed(step === 1 ? 2 : 0)}
            </text>
          </g>
        ))}
        {Array.from({ length: len }, (_, i) =>
          (i % Math.ceil(len / 6) === 0 &&
            i < len - 1 - Math.floor(len / 14)) ||
          i === len - 1 ? (
            <text key={i} x={x(i)} y="199" textAnchor="middle">
              {(i + 1) * step}
            </text>
          ) : null,
        )}
        {changes.map((t) => (
          <path
            key={t}
            d={`M${x(t / 50 - 1)} 20v157`}
            stroke="currentColor"
            opacity=".55"
            strokeDasharray="4 4"
          />
        ))}
        {band && (
          <polygon
            fill="var(--accent)"
            opacity=".21"
            points={[
              ...band.high.map((v: number, i: number) => x(i) + "," + y(v)),
              ...band.low
                .map((v: number, i: number) => x(i) + "," + y(v))
                .reverse(),
            ].join(" ")}
          />
        )}
        {names.map((n) => (
          <polyline
            key={n}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            opacity=".23"
            points={series[n].map((v, i) => x(i) + "," + y(v)).join(" ")}
          />
        ))}
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          points={values.map((v, i) => x(i) + "," + y(v)).join(" ")}
        />
        {values.map((v, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(v)}
            r={idx === i ? 6 : 3}
            fill="var(--accent)"
          />
        ))}
      </svg>
      {band && (
        <div className="bandread" aria-live="polite">
          Mean reward · 95% interval {band.low[idx].toFixed(1)} –{" "}
          {band.high[idx].toFixed(1)}
        </div>
      )}
      <input
        type="range"
        aria-label={"Inspect " + label}
        aria-valuetext={String(values[idx])}
        value={idx}
        min={0}
        max={values.length - 1}
        disabled={values.length < 2}
        onChange={(e) =>
          at((100 * Number(e.target.value)) / Math.max(1, values.length - 1))
        }
      />
      <p>
        Drag to inspect {step === 1 ? "each epoch" : "50-step intervals"}. Grey
        lines show the other runs.
      </p>
    </div>
  );
}
function Comparison({ report: r }: { report: any }) {
  const [cold, C] = useState(false);
  const d = r.replay,
    a = r.study,
    cohort = cold ? d.cold : d.returning;
  const list: [string, any][] = [
    ["Deployed scorer", cohort.metrics],
    ["Popularity", cold ? cohort.popularity : r.test.Popularity],
  ];
  if (!cold)
    list.push(
      ["ItemKNN", r.test.ItemKNN],
      [
        "Hybrid · mean",
        Object.fromEntries(
          Object.entries(a.metrics.Hybrid).map(([k, v]: any) => [k, v.mean]),
        ),
      ],
    );
  const pop = d.cohorts[1];
  return (
    <section className="evidence">
      <div className="flex">
        <h2>Deployed scorer vs offline models</h2>
        <div className="modes">
          <button aria-pressed={!cold} onClick={() => C(false)}>
            Returning
          </button>
          <button aria-pressed={cold} onClick={() => C(true)}>
            Cold start
          </button>
        </div>
      </div>
      <p>
        UCI Online Retail II · Exploratory test · {cohort.n} of{" "}
        {cold ? pop.coldEligible : pop.eligible} eligible users · 600
        training-selected products
      </p>
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="Historical scorer comparison"
      >
        <table>
          <thead>
            <tr>
              {[
                "Method",
                "Recall@5",
                "Recall@10",
                "NDCG@5",
                "NDCG@10",
                "MRR@10",
                "Coverage",
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map(([k, m]) => (
              <tr key={k}>
                <td>{k}</td>
                {[
                  "Recall5",
                  "Recall10",
                  "NDCG5",
                  "NDCG10",
                  "MRR",
                  "coverage",
                ].map((v) => (
                  <td key={v}>{num(m[v])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {cold
          ? "No training history. The deployed scorer defaults to popularity. ID models cannot score unseen users."
          : "Prior purchases stand in for likes. The browser scorer uses frozen item exports. Hybrid is the five-seed offline mean."}{" "}
        Of {pop.total} test users, {pop.cold} had no in-catalogue training
        history and {pop.total - pop.eligible - pop.coldEligible} lacked an
        eligible first target.
      </p>
      {!cold && (
        <details>
          <summary>Seed variation and paired comparisons</summary>
          <p>
            Offline hybrid Recall@10 · {num(a.metrics.Hybrid.Recall10.mean)} ±{" "}
            {num(a.metrics.Hybrid.Recall10.sd)} sample SD. Paired user bootstrap
            95% intervals average each user’s differences over five fits.
          </p>
          {Object.entries(a.paired).map(([k, v]: any) => (
            <div className="line" key={k}>
              Hybrid minus {k}
              <strong>
                {num(v.mean)} [{v.ci.map(num).join(", ")}]
              </strong>
            </div>
          ))}
          <p>
            Frozen TypeScript replay · Node P50 {d.returning.ms[0].toFixed(2)}{" "}
            ms / P95 {d.returning.ms[1].toFixed(2)} ms. These measurements
            exclude rendering and network time.
          </p>
        </details>
      )}
    </section>
  );
}
export function Lab({ report: r }: { report: any }) {
  const [metric, M] = useState("NDCG10"),
    [split, S] = useState("test"),
    [selected, H] = useState("Hybrid");
  if (!r)
    return (
      <section>
        {r === null
          ? "Loading experiment…"
          : "No temporal report. Train a catalogue with returning users and timestamps."}
      </section>
    );
  const keys = Object.keys(r[split]).sort(
      (a, b) => r[split][b][metric] - r[split][a][metric],
    ),
    best = r[split][keys[0]][metric] || 1;
  return (
    <>
      {r.study && <Comparison report={r} />}
      <small>Offline research · Seed {r.seed}</small>
      <p>
        {r.catalogue} candidates · {r.encoder} · {r.seconds.toFixed(1)} s total
        · Validation selected {r.winner}
      </p>
      <div className="split">
        <section>
          <h2>Ranking comparison</h2>
          <div className="controls">
            <label>
              Partition
              <select value={split} onChange={(e) => S(e.target.value)}>
                <option>test</option>
                <option>validation</option>
              </select>
            </label>
            <label>
              Metric
              <select value={metric} onChange={(e) => M(e.target.value)}>
                {Object.keys(r.test.Hybrid).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          {keys.map((k, i) => (
            <button
              key={k}
              className="metric"
              aria-pressed={selected === k}
              onClick={() => H(k)}
            >
              <small>{String(i + 1).padStart(2, "0")}</small>
              <span>{k}</span>
              <i>
                <b style={{ left: (100 * r[split][k][metric]) / best + "%" }} />
              </i>
              <strong>{num(r[split][k][metric])}</strong>
            </button>
          ))}
          <p>
            {selected} · Validation {num(r.validation[selected][metric])} / Test{" "}
            {num(r.test[selected][metric])}
          </p>
        </section>
        <section>
          <h2>Training trajectory</h2>
          <Plot
            label="Validation NDCG@10"
            series={Object.fromEntries(
              Object.entries(r.curves).map(([k, v]: any) => [
                k,
                v.map((z: number[]) => z[1]),
              ]),
            )}
          />
          {Object.entries(r.models).map(([k, v]: any) => (
            <div className="line" key={k}>
              {k}
              <span>
                {r.stopping?.[k] && (
                  <>
                    Best {r.stopping[k].best} of {r.stopping[k].ran} ·{" "}
                    {r.stopping[k].reason} ·{" "}
                  </>
                )}
                {v[0].toFixed(2)} s · {v[2]}
              </span>
            </div>
          ))}
          <p>
            Hybrid minus popularity · paired 95% Recall@10 interval [
            {r.ci.map(num).join(", ")}]
          </p>
          <p>
            Test users · {r.cohorts[1].total} total, {r.cohorts[1].cold} unseen,{" "}
            {r.cohorts[1].eligible} eligible. Up to 512 sampled.
          </p>
        </section>
      </div>
    </>
  );
}
export function Policy({
  pol,
  alpha,
  A,
}: {
  pol: any;
  alpha: number;
  A: (v: number) => void;
}) {
  const [regime, change] = useState("Abrupt");
  const marks: Record<string, number[]> = {
    Stationary: [],
    Abrupt: [500],
    Gradual: [400, 600],
    Repeated: [250, 500, 750],
  };
  const synthetic = pol?.scenarios[regime];
  if (!pol) return <p>Waiting for policy data…</p>;
  return (
    <>
      <div className="split">
        <section>
          <small>Synthetic · {pol.seeds} paired seeds</small>
          <label className="scenario">
            Preference pattern
            <select value={regime} onChange={(e) => change(e.target.value)}>
              {Object.keys(marks).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <h2>Reward over 1,000 decisions</h2>
          <Plot
            step={50}
            bands={synthetic}
            changes={marks[regime]}
            series={Object.fromEntries(
              Object.entries(synthetic).map(([k, v]: any) => [k, v.curve]),
            )}
            label="Cumulative reward"
          />
        </section>
        <section>
          <h2>Response to drift</h2>
          <p>
            {regime === "Stationary"
              ? "No change, so recovery is undefined."
              : regime === "Gradual"
                ? "The best arm transitions between steps 400 and 600. Recovery starts at 600."
                : "Preference changes at " +
                  marks[regime].join(", ") +
                  "."}{" "}
            Recovery requires 40 correct choices in 50 steps. The shaded region
            shows pointwise 95% intervals for the mean.
          </p>
          <div
            className="scroll"
            role="region"
            aria-label="Policy comparison"
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  {[
                    "Policy",
                    "Reward ± SD",
                    "Regret",
                    "Recovery¹",
                    "Failed",
                    "Best / tied",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(synthetic).map(([k, v]: any) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>
                      {v.reward.mean.toFixed(1)} ± {v.reward.sd.toFixed(1)}
                    </td>
                    <td>{v.regret.mean.toFixed(1)}</td>
                    <td>
                      {v.recovery?.median ?? (v.attempts ? "Never" : "—")}
                    </td>
                    <td>
                      {v.failure === null
                        ? "—"
                        : (100 * v.failure).toFixed(1) + "%"}
                    </td>
                    <td>{(v.best * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            ¹ Median steps among successful recoveries. Failures count missed
            changes. Ties count for every winner. Simulations do not measure
            customer outcomes.
          </p>
          <details>
            <summary>Reward distribution across seeds</summary>
            {Object.entries(synthetic).map(([k, v]: any) => (
              <p key={k}>
                <strong>{k}</strong> · Median {v.reward.median}, middle half{" "}
                {v.reward.q1}–{v.reward.q3}, range {v.reward.minimum}–
                {v.reward.maximum}, 95% mean interval {v.reward.low.toFixed(1)}–
                {v.reward.high.toFixed(1)}
              </p>
            ))}
          </details>
        </section>
      </div>
      <div className="split">
        <section>
          <small>Live session</small>
          <h2>Exploration in your feed</h2>
          <label>
            LinUCB bonus · {alpha.toFixed(2)}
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
            Higher values favour less familiar categories. Zero disables the
            bonus. This only changes your feed.
          </p>
        </section>
        <section>
          <small>Real logs · Offline estimates</small>
          <h2>Open Bandit</h2>
          <p>
            Men’s campaign, left position, random logging. Model error and
            uneven weights can shift estimates.
          </p>
          {Object.entries(pol.real).map(([k, v]: any) => (
            <div className="line" key={k}>
              {k}
              <strong>{Number.isInteger(v) ? v : v.toFixed(6)}</strong>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
export function Inspector({
  rows,
  pick,
  H,
  catalogue,
}: {
  rows: Row[];
  pick: Row | undefined;
  H: (v: string) => void;
  catalogue: Item[];
}) {
  if (!pick) return <p>No eligible items. Clear your filters in Discover.</p>;
  const peak = Math.max(...Object.values(pick.parts).map(Math.abs), 0.001);
  return (
    <div className="split">
      <section>
        <label>
          Inspect candidate
          <select value={pick.id} onChange={(e) => H(e.target.value)}>
            {rows.map((r, j) => (
              <option key={r.id} value={r.id}>
                {j + 1}. {r.title}
              </option>
            ))}
          </select>
        </label>
        <Art item={pick} />
        <h2>{pick.title.toLowerCase()}</h2>
        <p>
          Initial rank{" "}
          {rank(catalogue, [], "").findIndex((r) => r.id === pick.id) + 1} →
          Current rank {rows.indexOf(pick) + 1} after filters and feedback
        </p>
      </section>
      <section>
        <small>Deployed session scorer · LinUCB 1</small>
        <h2>Inside the score</h2>
        {Object.entries(pick.parts).map(([k, v], j) => (
          <div key={k} className="metric part">
            <span>
              {
                [
                  "Popularity",
                  "Category feedback",
                  "Exploration bonus",
                  "Text similarity",
                  "Two-tower similarity",
                  "Collaborative similarity",
                  "Search terms",
                ][j]
              }
            </span>
            <i>
              <em
                style={{
                  width: (Math.abs(v) / peak) * 50 + "%",
                  left: v < 0 ? 50 + (v / peak) * 50 + "%" : "50%",
                  background: v < 0 ? "var(--accent)" : "var(--ink)",
                }}
              />
            </i>
            <strong>
              {v > 0 ? "+" : ""}
              {num(v)}
            </strong>
          </div>
        ))}
        <div className="line">
          <b>Ranking score</b>
          <h2>{num(pick.score)}</h2>
        </div>
        <p>
          Contributions add to a score, not a probability. Basket limits apply
          separately across all eligible products. Model Lab reports the
          deployed scorer separately from the offline hybrid.
        </p>
      </section>
    </div>
  );
}
