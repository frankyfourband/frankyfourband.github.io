import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { pc, isChordLine, parse, optimise, render } = createRequire(import.meta.url)("../assets/powerchords.js");

const EIN = "Perfekte Welle Chords by Juli\n[Strophe]\nAm         F#m7\nIch lauf die Straße lang\n\n\n[Refrain]\nF   G   Am  x2\nLaut, lauter\ne|---3---|\nIntro: Em C\n[Am]Hallo [G/B]Welt";

test("pc macht aus jedem Akkord den Grundton, ohne 5", () => {
  for (const [a, b] of [["Am", "A"], ["F#m7", "F#"], ["G/B", "G"], ["Bbmaj7", "Bb"], ["H7", "B"], ["Gsus4", "G"]]) assert.equal(pc(a), b, a);
  assert.equal(pc("Hallo"), null);
});

test("isChordLine trennt Akkord- von Textzeilen", () => {
  assert.ok(isChordLine("Am         F"));
  assert.ok(!isChordLine("Ich lauf die Straße lang"));
  assert.ok(!isChordLine("[Refrain]"));
});

test("parse teilt in Teile mit Akkorden und Text, ohne Kopf und Tabs", () => {
  assert.deepEqual(parse(EIN), [
    { name: "Strophe", akk: ["A F#"], text: ["Ich lauf die Straße lang"] },
    { name: "Refrain", akk: ["F G A x2"], text: ["Laut, lauter"] },
    { name: "Intro", akk: ["E C", "A G"], text: ["Hallo Welt"] },
  ]);
});

test("optimise hält die Hand zusammen und bleibt unten", () => {
  const res = optimise(["A", "F", "C", "G"]);
  assert.ok(Object.values(res).every((g) => g.f <= 5), JSON.stringify(res));
});

test("render: Bund am Akkord, escaped, Text daneben nur wenn vorhanden", () => {
  const r = render("[<x>]\nAm F x2");
  assert.match(r.blatt, /<h2>&lt;x&gt;<\/h2>/);
  assert.match(r.blatt, /<p class="a"><b class="gA">A<small>0<\/small><\/b> <b class="gE">F<small>1<\/small><\/b> <span>x2<\/span><\/p><\/section>/);
  assert.match(r.legende, /<li><b class="gA">A<\/b> A·0<\/li>/);
  assert.equal(r.text, false);
  const m = render(EIN);
  assert.equal(m.text, true);
  assert.match(m.blatt, /<h2>Refrain<\/h2><p class="a">.*?<\/p><p class="t">Laut, lauter<\/p><\/section>/);
  assert.deepEqual(render(""), { legende: "", blatt: "", text: false });
});
