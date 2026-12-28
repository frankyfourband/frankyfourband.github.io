import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { zerlege, kapo, griffe, svg, karte } = createRequire(import.meta.url)("../assets/akkorde.js");
const db = JSON.parse(readFileSync(new URL("../assets/griffe.json", import.meta.url)));

test("zerlege trennt Grundton, Zusatz und Bass", () => {
  assert.deepEqual(zerlege("F#m7"), { root: "F#", suffix: "m7", bass: null });
  assert.deepEqual(zerlege("G/B"), { root: "G", suffix: "", bass: "B" });
  assert.equal(zerlege("(Am)").root, "A");
  assert.equal(zerlege("H7").root, "B");
  assert.equal(zerlege("Hallo"), null);
});

test("kapo verschiebt Griffnamen um n Halbtöne nach unten, auch über die Oktave", () => {
  assert.equal(kapo("C", 3, false), "A");
  assert.equal(kapo("C", 5, false), "G");
  assert.equal(kapo("A", 3, false), "F#");
  assert.equal(kapo("A", 3, true), "Gb");
  assert.equal(kapo("D/F#", 2, false), "C/E");
  assert.equal(kapo("Am7", 0, false), "Am7");
});

test("griffe: mehrere Varianten, Enharmonik, Slash, Näherung, unbekannt", () => {
  assert.ok(griffe(db, "Am").pos.length >= 2);
  assert.deepEqual(griffe(db, "Am").pos[0].f, [-1, 0, 2, 2, 1, 0]);
  assert.ok(griffe(db, "A#m").pos.length && griffe(db, "Bbm").pos.length);
  assert.equal(griffe(db, "G/B").ca, false);
  assert.ok(griffe(db, "G/B").pos.length);
  const nah = griffe(db, "Cadd11");
  assert.equal(nah.ca, true);
  assert.ok(nah.pos.length);
  assert.deepEqual(griffe(db, "Hallo").pos, []);
});

test("svg zeichnet ein Griffbild", () => {
  assert.match(svg(griffe(db, "F").pos[0]), /^<svg[^>]*>[\s\S]*<\/svg>$/);
});

test("svg: zweistellige Bundzahl ragt nicht ins Griffbild", () => {
  const t = /<text x="([\d.]+)"[^>]*text-anchor="end"[^>]*>12<\/text>/.exec(svg({ f: [1, 3, 3, 2, 1, 1], g: [], b: 12, r: [1] }));
  assert.ok(t && +t[1] <= 13, "Bundzahl rechtsbündig vor den Punkten der tiefen E-Saite (ab x=15)");
});

test("karte zeigt Name, SVG und Variante 1/n", () => {
  const k = karte(db, "Am", 0);
  assert.ok(k.includes('data-a="Am"') && k.includes("<svg") && k.includes("1/"));
  assert.ok(karte(db, "Am", 99).includes(`${griffe(db, "Am").pos.length}/`)); // Index wird begrenzt
  const x = karte(db, "Xyz", 0);
  assert.ok(x.includes("<b>Xyz</b>") && !x.includes("<svg"));
  assert.ok(!karte(db, "<b>", 0).includes("<b><b>"));
});
