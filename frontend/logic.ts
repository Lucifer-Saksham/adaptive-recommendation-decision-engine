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
export function solve(
  rows: Row[],
  budget: number,
  count: number,
  required: string[],
  bonus: number,
) {
  const best: { items: Row[]; cost: number; utility: number }[] = [];
  function visit(k: number, group: Row[], cost: number, s: number) {
    if (group.length === count) {
      const cats = new Set(group.map((i) => i.category));
      if (required.some((c) => !cats.has(c))) return;
      const utility = s + cats.size * bonus;
      if (best.length < 2 || utility > best[1].utility) {
        best.push({ items: group, cost, utility });
        best.sort((a, b) => b.utility - a.utility);
        best.length = Math.min(2, best.length);
      }
      return;
    }
    for (let j = k; j < rows.length; j++) {
      const i = rows[j];
      if (i.price && cost + i.price <= budget)
        visit(j + 1, [...group, i], cost + i.price, s + i.score);
    }
  }
  if (Number.isSafeInteger(budget) && budget >= 0) visit(0, [], 0, 0);
  return best;
}
