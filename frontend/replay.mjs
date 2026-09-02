// Exercise the very same ranking function as the static site, including rounding and ties.
import { readFileSync } from "node:fs";
import { rank } from "./logic.ts";
const items = JSON.parse(
  readFileSync(new URL("./public/catalogue.json", import.meta.url)),
);
const { sessions, validation } = JSON.parse(readFileSync(0, "utf8"));
const results = sessions.map((s) => {
  const events = s.map((i) => [items[i].id, 1]);
  const start = performance.now(),
    rows = rank(items, events, ""),
    ms = performance.now() - start;
  const ids = rows.map((i) => i.j);
  const alternatives = {};
  if (validation)
    for (const factor of [0.5, 1.5]) {
      const score = (r) => r.score + (factor - 1) * r.parts.popularity;
      alternatives[factor] = [...rows]
        .sort((a, b) => score(b) - score(a) || a.j - b.j)
        .map((i) => i.j);
    }
  return { ids, ms, alternatives };
});
process.stdout.write(JSON.stringify(results));
