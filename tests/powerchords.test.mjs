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

test("parse: Akkordzeile + Textzeile werden eine Reihe mit Spalten, ohne Kopf und Tabs", () => {
  const [strophe, refrain, intro] = parse(EIN);
  assert.equal(strophe.name, "Strophe");
  assert.deepEqual(strophe.rows, [{ akk: [{ col: 0, t: "A", c: true, o: "Am" }, { col: 11, t: "F#", c: true, o: "F#m7" }], text: "Ich lauf die Straße lang" }]);
  assert.deepEqual(refrain.rows.map((r) => [r.akk.map((k) => k.t).join(" "), r.text]), [["F G A x2", "Laut, lauter"]]);
  assert.deepEqual(intro.rows.map((r) => [r.akk.map((k) => `${k.t}@${k.col}`).join(" "), r.text]), [["E@0 C@3", ""], ["A@0 G@6", "Hallo Welt"]]);
  assert.equal(parse(EIN).length, 3);
});

test("optimise hält die Hand zusammen und bleibt unten", () => {
  const res = optimise(["A", "F", "C", "G"]);
  assert.ok(Object.values(res).every((g) => g.f <= 5), JSON.stringify(res));
});

test("render: Akkord über seinem Textstück, Bund am Akkord, escaped", () => {
  const r = render("[<x>]\nAm F x2");
  assert.match(r.blatt, /<h2>&lt;x&gt;<\/h2><p class="a"><b class="gA">A <small>0<\/small><\/b> <b class="gE">F <small>1<\/small><\/b> <span class="x">x2<\/span><\/p>/);
  assert.match(r.legende, /<li><b class="gA">A<\/b> A·0<\/li>/);
  assert.equal(r.text, false);
  const m = render("Am     F\nIch <lauf> weiter\nnur Text");
  assert.equal(m.text, true);
  const S = (k, w) => `<span class="s"><span class="k">${k}</span><span class="w">${w}</span></span>`;
  const A0 = '<b class="gA">A <small>0</small></b>', F1 = '<b class="gE">F <small>1</small></b>';
  assert.ok(m.blatt.includes(`<p class="z">${S(A0, "Ich ")}<span class="g">${S("", "&lt;la")}${S(F1, "uf&gt; ")}</span>${S("", "weiter")}</p><p class="t">nur Text</p>`), m.blatt);
  const vorne = render("    C\nHallo du");
  assert.ok(vorne.blatt.includes(`<span class="g">${S("", "Hall")}${S('<b class="gA">C <small>3</small></b>', "o ")}</span>${S("", "du")}`), vorne.blatt);
  assert.deepEqual(render(""), { legende: "", blatt: "", text: false, wege: null, namen: [] });
});

test("Griffweisen: nur E/A/Drop D bleiben auf ihrer Saite, Handweg wird verglichen", () => {
  const seq = ["A", "F", "C", "G"];
  for (const m of ["E", "A", "D"]) assert.ok(Object.values(optimise(seq, m)).every((g) => g.s === m), m);
  assert.deepEqual(optimise(["D", "A"], "D"), { D: { s: "D", f: 0 }, A: { s: "D", f: 7 } });
  const r = render("A F C G", "D");
  assert.deepEqual(Object.keys(r.wege), ["EA", "E", "A", "D"]);
  assert.ok(r.wege.EA <= r.wege.E && r.wege.EA <= r.wege.A, JSON.stringify(r.wege));
  assert.match(r.legende, /<li><b class="gE">A<\/b> D·7<\/li>/);
  assert.equal(render("").wege, null);
});

test("render im Akkorde-Modus: volle Namen als tippbare Chips, ohne Power-Legende", () => {
  const r = render("Am     F#m7\nIch lauf\n(G/B) H7", "EA", "akkorde", 0);
  assert.ok(r.blatt.includes('<button type="button" class="akk" data-a="Am">Am</button>'), r.blatt);
  assert.deepEqual(r.namen, ["Am", "F#m7", "G/B", "B7"]);
  assert.equal(r.legende, "");
  assert.equal(r.wege, null);
  assert.deepEqual(render("Am F", "EA").namen, []);
});

test("render mit Kapo: Griffnamen wandern, Schreibweise folgt dem Sheet", () => {
  assert.deepEqual(render("C G", "EA", "akkorde", 5).namen, ["G", "D"]);
  assert.deepEqual(render("Bb F", "EA", "akkorde", 1).namen, ["A", "E"]);
  assert.deepEqual(render("Bb C", "EA", "akkorde", 3).namen, ["G", "A"]);
  assert.deepEqual(render("Eb Ab", "EA", "akkorde", 1).namen, ["D", "G"]);
  assert.deepEqual(render("Eb C", "EA", "akkorde", 2).namen, ["Db", "Bb"]);
  assert.deepEqual(render("E C", "EA", "akkorde", 2).namen, ["D", "A#"]);
});

test("Klammern über mehrere Akkorde: Kapo verschiebt alle, Klammer stört nicht", () => {
  assert.deepEqual(render("(Am   G)  C/G", "EA", "akkorde", 2).namen, ["Gm", "F", "A#/F"]);
});

test("optimise bevorzugt tiefe Lagen: F im Beispiel-Song auf E 1, nicht A 8", () => {
  const seq = "F D# F C# F D# F G# G F F D# D# C# G# D# F D# C# C# D# D# C# D# G# D#".split(" ");
  const r = optimise(seq, "EA");
  assert.deepEqual(r.F, { s: "E", f: 1 });
  for (const [t, g] of Object.entries(r)) assert.ok(g.f <= 7, `${t} auf Bund ${g.f}`);
});

test("optimise: auch kurze Folge F D# F C# → F auf E 1", () => assert.deepEqual(optimise(["F", "D#", "F", "C#"], "EA").F, { s: "E", f: 1 }));
