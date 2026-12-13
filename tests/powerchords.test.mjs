import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { pc, isChordLine, convLine, inline, optimise } = createRequire(import.meta.url)("../assets/powerchords.js");

test("pc macht aus jedem Akkord X5", () => {
  for (const [a, b] of [["Am", "A5"], ["F#m7", "F#5"], ["G/B", "G5"], ["Bbmaj7", "Bb5"], ["H7", "B5"], ["Gsus4", "G5"]]) assert.equal(pc(a), b, a);
  assert.equal(pc("Hallo"), null);
});

test("isChordLine trennt Akkord- von Textzeilen", () => {
  assert.ok(isChordLine("Am         F"));
  assert.ok(isChordLine("C        Gsus4   E7"));
  assert.ok(!isChordLine("Ich lauf die Straße lang"));
  assert.ok(!isChordLine("[Refrain]"));
});

test("convLine behält die Spalten", () => {
  const used = [];
  assert.equal(convLine("Am  F#m7 C", used, []).replace(/<[^>]+>/g, ""), "A5  F#5  C5");
  assert.deepEqual(used, ["A5", "F#5", "C5"]);
});

test("inline wandelt ChordPro und escaped Text", () => {
  const used = [];
  assert.equal(inline("<x> [Am]Hallo", used), '&lt;x&gt; [<b data-i="0">A5</b>]Hallo');
});

test("optimise hält die Hand zusammen", () => {
  const { res, maxJ } = optimise(["A5", "F5", "C5", "G5"], true);
  assert.ok(Object.values(res).every((r) => r.best.f <= 9));
  assert.ok(maxJ <= 3, String(maxJ));
});
