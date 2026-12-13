import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { pc, isChordLine, sheet, optimise, render } = createRequire(import.meta.url)("../assets/powerchords.js");

test("pc macht aus jedem Akkord den Grundton, ohne 5", () => {
  for (const [a, b] of [["Am", "A"], ["F#m7", "F#"], ["G/B", "G"], ["Bbmaj7", "Bb"], ["H7", "B"], ["Gsus4", "G"]]) assert.equal(pc(a), b, a);
  assert.equal(pc("Hallo"), null);
});

test("isChordLine trennt Akkord- von Textzeilen", () => {
  assert.ok(isChordLine("Am         F"));
  assert.ok(!isChordLine("Ich lauf die Straße lang"));
  assert.ok(!isChordLine("[Refrain]"));
});

test("sheet behält Teile und Akkorde, wirft Liedtext weg", () => {
  const ein = "[Strophe]\nAm         F#m7\nIch lauf die Straße lang\n\n\n[Refrain]\nF   G   Am  x2\nLaut, lauter\nIntro: Em C\n[Am]Hallo [G/B]Welt";
  assert.equal(sheet(ein), "[Strophe]\nA F#\n\n[Refrain]\nF G A x2\n\n[Intro]\nE C\nA G");
});

test("optimise hält die Hand zusammen und bleibt unten", () => {
  const res = optimise(["A", "F", "C", "G"]);
  assert.ok(Object.values(res).every((g) => g.f <= 5), JSON.stringify(res));
});

test("render färbt nach Saite, escaped und zeigt Lagen", () => {
  const r = render("[<x>]\nA F x2");
  assert.match(r.blatt, /<h2>&lt;x&gt;<\/h2>/);
  assert.match(r.blatt, /<b class="gA">A<small>0<\/small><\/b> <b class="gE">F<small>1<\/small><\/b> <span>x2<\/span>/);
  assert.match(r.legende, /<li><b class="gA">A<\/b> A·0<\/li>/);
  assert.deepEqual(render(""), { legende: "", blatt: "" });
});
