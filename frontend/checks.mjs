import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rank, solve, parse } from "./logic.ts";
const items = JSON.parse(readFileSync("public/catalogue.json"));
test("session exclusion and hard cap", () => {
  const rows = rank(items, [[items[0].id, -1]], "under £3 without candles");
  assert(
    rows.length > 5 &&
      rows.every(
        (i) =>
          i.price < 300 && !/candle/i.test(i.title) && i.id !== items[0].id,
      ),
  );
  assert.equal(parse("under £3.123").error, true);
  assert.equal(parse("under £1,000").error, true);
  assert.deepEqual(parse("excluding s").exclude, []);
  assert.deepEqual(parse("excluding gifts").exclude, ["gift"]);
  assert.deepEqual(rank([], [], ""), []);
  assert.equal(solve(rows.slice(0, 10), 0, 2, [], 0).length, 0);
  assert(solve(rows.slice(0, 10), 600, 2, [], 0)[0].cost <= 600);
});
import { optimise } from "./logic.ts";
test("tail-only feasibility, deadline and unknown states", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    id: String(i),
    category: i < 24 ? "A" : "B",
    price: i < 24 ? 75 : 10,
    score: 40 - i,
  }));
  const answer = optimise(rows, 20, 2, ["B"], 0.2);
  assert.equal(answer.status, "optimal");
  assert.deepEqual(
    answer.solutions[0].items.map((i) => i.id),
    ["24", "25"],
  );
  assert.equal(optimise(rows, 20, 2, [], 0, 0).status, "feasible");
  assert.equal(optimise(rows, 19, 2, [], 0).status, "infeasible");
  assert.equal(optimise(rows, NaN, 2, [], 0).status, "unresolved");
});
