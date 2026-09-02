import { useState } from "react";
import { Art } from "./Art";
import { rank, type Item, type Row } from "./logic";
const num = (v: number) => v.toFixed(4);
function Plot({
  series,
  step = 1,
  label,
}: {
  series: Record<string, number[]>;
  step?: number;
  label: string;
}) {
  const names = Object.keys(series),
    [choice, set] = useState(names.includes("LinUCB") ? "LinUCB" : names[0]),
    values = series[choice] || series[names[0]],
    [pos, at] = useState(100);
  const max = Math.max(...Object.values(series).flat(), 0.0001) * 1.1,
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
          i % Math.ceil(len / 6) === 0 || i === len - 1 ? (
            <text key={i} x={x(i)} y="199" textAnchor="middle">
              {(i + 1) * step}
            </text>
          ) : null,
        )}
        {step > 1 && (
          <g>
            <path
              d={`M${x(9)} 22v156`}
              stroke="currentColor"
              strokeDasharray="4 4"
            />
            <text x={x(9) + 6} y="14">
              Preference change
            </text>
          </g>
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
  if (!pol) return <p>Waiting for policy data…</p>;
  return (
    <>
      <div className="split">
        <section>
          <small>Synthetic experiment</small>
          <h2>Reward over 1,000 decisions</h2>
          <Plot
            step={50}
            series={Object.fromEntries(
              Object.entries(pol.synthetic).map(([k, v]: any) => [k, v.curve]),
            )}
            label="Cumulative reward"
          />
        </section>
        <section>
          <h2>Response to drift</h2>
          <p>
            The preferred action changes at step 500. Recovery requires 40
            correct choices in a 50-step window.
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {["Policy", "Reward", "Regret", "Recovery"].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(pol.synthetic).map(([k, v]: any) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v.reward}</td>
                    <td>{v.regret}</td>
                    <td>{v.delay ?? "Never"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
        <small>Session ranker · LinUCB 1</small>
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
                  "Co-purchase",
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
          separately. The full offline hybrid runs during evaluation.
        </p>
      </section>
    </div>
  );
}
