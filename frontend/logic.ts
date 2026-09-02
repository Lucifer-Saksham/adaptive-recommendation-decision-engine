export type Item = {
  id: string;
  title: string;
  price: number | null;
  category: string;
  available?: boolean;
  pop: number;
  near: number[];
  vec: number[];
  tower: number[];
};
export type Event = [string, number];
export function parse(input: string) {
  let q = input.toLowerCase(),
    cap = Infinity;
  const m = q.match(
    /\b(under|below|up to)\s*£?\s*(\d{1,5})(?:\.(\d{1,2}))?(?![\d.])/,
  );
  if (m) {
    cap =
      Number(m[2]) * 100 +
      Number((m[3] || "").padEnd(2, "0")) -
      Number(m[1] != "up to");
    q = q.replace(m[0], "");
  }
  const error = /£|\b(under|below|up to)\b/.test(q);
  const words = (s: string) =>
    (s.match(/[a-z]+/g) || ([] as string[]))
      .filter(
        (w) =>
          ![
            "find",
            "show",
            "me",
            "and",
            "or",
            "the",
            "for",
            "gifts",
            "a",
          ].includes(w),
      )
      .map((w) => w.replace(/s+$/, ""));
  const [first, ...rest] = q.split(/\b(?:excluding|without|except)\b/);
  return { terms: words(first), exclude: words(rest.join(" ")), cap, error };
}
export function rank(
  items: Item[],
  events: Event[],
  query: string,
  alpha = 0.15,
) {
  const { terms, exclude, cap, error } = parse(query);
  if (!items.length || error) return [];
  const last = new Map<number, number>(),
    stats = new Map<string, [number, number]>();
  for (const [id, v] of events) {
    const j = items.findIndex((i) => i.id === id);
    if (j < 0) continue;
    last.set(j, v);
    const c = items[j].category,
      [n, r] = stats.get(c) || [1, 0];
    stats.set(c, [n + 1, r + v]);
  }
  const texts = items.map((i) => (i.title + " " + i.category).toLowerCase());
  const matches = texts.map(
    (t) =>
      terms.filter((w) => t.includes(w === "decorative" ? "decor" : w)).length,
  );
  const max = Math.max(...matches),
    anchors = matches.filter((v) => v === max).length;
  function profile(key: "vec" | "tower") {
    const a = new Float64Array(items[0][key].length);
    function add(j: number, v: number) {
      items[j][key].forEach((z, k) => (a[k] += (z * v) / 100));
    }
    last.forEach((v, j) => add(j, v / last.size));
    if (max && key === "vec")
      matches.forEach((v, j) => {
        if (v === max) add(j, 1 / anchors);
      });
    return (item: Item) =>
      item[key].reduce((s, z, k) => s + (z * a[k]) / 100, 0);
  }
  const vec = profile("vec"),
    tower = profile("tower");
  return items
    .map((i, j) => {
      let near = 0;
      last.forEach(
        (v, k) => (near += (items[k].near[j] * v * 0.0045) / last.size),
      );
      const [n, r] = stats.get(i.category) || [1, 0];
      const parts = {
        popularity: i.pop * 0.32,
        feedback: (r / n) * 0.28,
        explore: alpha / Math.sqrt(n),
        vec: vec(i) * 0.36,
        tower: tower(i) * 0.16,
        near,
        match: matches[j] * 0.65,
      };
      return {
        ...i,
        j,
        parts,
        score: Object.values(parts).reduce((a, b) => a + b, 0),
      };
    })
    .filter(
      (i) =>
        i.available !== false &&
        last.get(i.j) !== -1 &&
        !exclude.some((w) => texts[i.j].includes(w)) &&
        (cap === Infinity || (i.price && i.price <= cap)),
    )
    .sort((a, b) => b.score - a.score);
}
export type Row = ReturnType<typeof rank>[number];
type Solution = { items: Row[]; cost: number; utility: number };
type Outcome = {
  status: "optimal" | "feasible" | "infeasible" | "unresolved";
  solutions: Solution[];
  reason: string;
};
// Keep a prefix unless two distinct, no more expensive prefixes already
// match its utility. Every future suffix is shared inside a state.
function frontier(states: Solution[]) {
  let best = -Infinity,
    second = -Infinity;
  return states
    .sort((a, b) => a.cost - b.cost || b.utility - a.utility)
    .filter(({ utility: v }) => {
      if (v <= second) return false;
      second = Math.max(second, Math.min(best, v));
      best = Math.max(best, v);
      return true;
    });
}
export function optimise(
  rows: Row[],
  budget: number,
  count: number,
  required: string[],
  bonus: number,
  ms = 65,
): Outcome {
  if (
    !Number.isSafeInteger(budget) ||
    budget < 0 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 5
  )
    return {
      status: "unresolved",
      solutions: [],
      reason: "Enter a non-negative budget and one to five items.",
    };
  const valid = rows
    .filter(
      (i) =>
        i.available !== false &&
        Number.isSafeInteger(i.price) &&
        i.price! > 0 &&
        i.price! <= budget,
    )
    .sort((a, b) => a.price! - b.price!);
  const groups = new Map<string, Row[]>(),
    need = new Set(required);
  for (const i of valid) {
    if (!groups.has(i.category)) groups.set(i.category, []);
    groups.get(i.category)!.push(i);
  }
  if (
    need.size > count ||
    valid.length < count ||
    [...need].some((c) => !groups.has(c))
  )
    return {
      status: "infeasible",
      solutions: [],
      reason:
        "Too few eligible priced products or a required category cannot be covered. Adjust the filters or count.",
    };
  const fixed = [...need].map((c) => groups.get(c)![0]);
  const items = fixed.concat(
    valid.filter((r) => !fixed.includes(r)).slice(0, count - fixed.length),
  );
  const cost = items.reduce((s, r) => s + r.price!, 0);
  if (cost > budget)
    return {
      status: "infeasible",
      solutions: [],
      reason:
        "The least expensive qualifying basket costs £" +
        (cost / 100).toFixed(2) +
        ". Increase the limit or reduce the count.",
    };
  const witness = {
    items,
    cost,
    utility:
      items.reduce((s, r) => s + r.score, 0) +
      bonus * new Set(items.map((r) => r.category)).size,
  };
  const end = performance.now() + ms;
  const blank = (): Solution[][] => Array.from({ length: count + 1 }, () => []);
  let dp = blank();
  dp[0] = [{ cost: 0, utility: 0, items: [] }];
  for (const [cat, group] of groups) {
    const used = blank();
    for (const i of group) {
      if (performance.now() >= end)
        return {
          status: "feasible",
          reason:
            "Time limit reached. This basket meets all constraints but may not maximise utility.",
          solutions: [witness],
        };
      for (let k = count; k > 0; k--) {
        const candidates = used[k].slice();
        for (const source of [dp[k - 1], used[k - 1]])
          for (const s of source) {
            const cost = s.cost + i.price!;
            if (cost > budget) break;
            candidates.push({
              cost,
              items: [...s.items, i],
              utility: s.utility + i.score + (source === dp[k - 1] ? bonus : 0),
            });
          }
        used[k] = frontier(candidates);
      }
    }
    dp = need.has(cat) ? used : dp.map((x, j) => frontier(x.concat(used[j])));
  }
  if (!dp[count].length)
    return {
      status: "unresolved",
      solutions: [],
      reason: "Could not verify this result.",
    };
  return {
    status: "optimal",
    solutions: dp[count].sort((a, b) => b.utility - a.utility).slice(0, 2),
    reason: "Full catalogue verified.",
  };
}
export function solve(
  rows: Row[],
  budget: number,
  count: number,
  required: string[],
  bonus: number,
) {
  return optimise(rows, budget, count, required, bonus).solutions;
}
