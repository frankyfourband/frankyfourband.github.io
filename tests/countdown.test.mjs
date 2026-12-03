import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { parseProbe, rest } = createRequire(import.meta.url)("../assets/countdown.js");

test("parseProbe liest Datum und Uhrzeit", () => {
  const d = parseProbe("2026-12-10 19:30");
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()], [2026, 11, 10, 19, 30]);
});

test("parseProbe gibt null bei Unsinn", () => {
  for (const s of ["", "morgen", undefined, null, "2026-13-40 99:99"]) assert.equal(parseProbe(s), null, String(s));
});

test("rest zerlegt Millisekunden", () => {
  assert.deepEqual(rest(((2 * 24 + 3) * 60 + 4) * 60000 + 5000), { t: 2, h: 3, m: 4, s: 5 });
});

test("rest ist null wenn vorbei", () => {
  assert.equal(rest(0), null);
  assert.equal(rest(-5), null);
});
