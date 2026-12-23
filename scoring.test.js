import test from "node:test";
import assert from "node:assert/strict";
import { applyDelivery, emptyInnings, formatOvers, runRate, nextContext } from "./scoring.js";

test("legal ball adds runs and counts as a ball", () => {
  const r = applyDelivery(emptyInnings(), { runsBat: 4, extraType: null, extraRuns: 0, wicket: false });
  assert.deepEqual(r, { runs: 4, wickets: 0, legalBalls: 1 });
});

test("wide adds a run but is not a legal ball", () => {
  const r = applyDelivery(emptyInnings(), { runsBat: 0, extraType: "wide", extraRuns: 1, wicket: false });
  assert.deepEqual(r, { runs: 1, wickets: 0, legalBalls: 0 });
});

test("no-ball: bat runs plus one extra, not legal", () => {
  const r = applyDelivery(emptyInnings(), { runsBat: 4, extraType: "noball", extraRuns: 1, wicket: false });
  assert.deepEqual(r, { runs: 5, wickets: 0, legalBalls: 0 });
});

test("wicket counts", () => {
  const r = applyDelivery(emptyInnings(), { runsBat: 0, extraType: null, extraRuns: 0, wicket: true });
  assert.deepEqual(r, { runs: 0, wickets: 1, legalBalls: 1 });
});

test("overs use legal balls only", () => {
  assert.equal(formatOvers(0), "0.0");
  assert.equal(formatOvers(19), "3.1");
  assert.equal(formatOvers(120), "20.0");
});

test("run rate", () => {
  assert.equal(runRate(156, 111), 8.43);
  assert.equal(runRate(0, 0), 0);
});

test("innings 1 end starts innings 2 with a target", () => {
  const last = { cycle: 1, innings: 1, target: null, innings_runs: 150, innings_wickets: 10, innings_legal: 90 };
  const c = nextContext(last);
  assert.equal(c.innings, 2);
  assert.equal(c.target, 151);
  assert.equal(c.inn.runs, 0);
});

test("finished chase starts a new cycle", () => {
  const last = { cycle: 1, innings: 2, target: 151, innings_runs: 152, innings_wickets: 3, innings_legal: 100 };
  const c = nextContext(last);
  assert.equal(c.cycle, 2);
  assert.equal(c.innings, 1);
});