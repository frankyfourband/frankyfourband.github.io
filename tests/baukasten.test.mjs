import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const B = createRequire(import.meta.url)("../assets/baukasten-logik.js");
const { leiter, vorschlaege, verschiebe, ablauf, lagen, imSong } = B;

const Z = (...el) => ({ notiz: [], el });
const beispiel = () => ({
  v: 1, id: "x1", titel: "Test", ton: { r: "F", moll: true }, takte: 4,
  teile: {
    a: { name: "Intro", ton: null, zeilen: [Z({ p: "F" }, { p: "D#" }), Z({ p: "C#" }), Z({ a: "Fm" })] },
    b: { name: "Bridge", ton: { r: "G", moll: true }, zeilen: [Z({ pause: 1 })] },
    c: { name: "Leer", ton: null, zeilen: [] },
  },
  ablauf: [{ teil: "a" }, { teil: "b" }, { teil: "a", halb: true }, { teil: "c", halb: true }],
});

test("leiter F-Moll", () => assert.deepEqual(leiter({ r: "F", moll: true }), ["F", "G", "G#", "A#", "C", "C#", "D#"]));

test("vorschlaege Fm", () => {
  const v = vorschlaege({ r: "F", moll: true });
  assert.deepEqual(v.toene.slice(0, 7), ["F", "G", "G#", "A#", "C", "C#", "D#"]);
  assert.deepEqual(v.toene.slice(7), ["F#", "A", "B", "D", "E"]);
  assert.deepEqual(v.akkorde, ["Fm", "Gdim", "G#", "A#m", "Cm", "C#", "D#", "C", "A#"]);
});

test("vorschlaege C-Dur", () => assert.deepEqual(vorschlaege({ r: "C", moll: false }).akkorde, ["C", "Dm", "Em", "F", "G", "Am", "Bdim"]));

test("verschiebe Fm +2 = Gm, B +1 = C, C -1 = B", () => {
  assert.deepEqual(verschiebe({ r: "F", moll: true }, 2), { r: "G", moll: true });
  assert.equal(verschiebe({ r: "B", moll: false }, 1).r, "C");
  assert.equal(verschiebe({ r: "C", moll: false }, -1).r, "B");
});

test("ablauf: Verweis, Hälfte aufgerundet, Teil-Tonart", () => {
  const a = ablauf(beispiel());
  assert.deepEqual(a.map((x) => [x.pos, x.id, x.ref, x.halb, x.zeilen.length]), [[0, "a", false, false, 3], [1, "b", false, false, 1], [2, "a", true, true, 2], [3, "c", false, true, 0]]);
  assert.deepEqual(a[0].ton, { r: "F", moll: true });
  assert.deepEqual(a[1].ton, { r: "G", moll: true });
  assert.equal(a[2].name, "Intro");
  const s = beispiel(); s.teile.a.zeilen = [Z({ p: "F" })];
  assert.equal(ablauf(s)[2].zeilen.length, 1);
});

test("lagen: F D# C# in E+A, ohne Power Chords leer", () => {
  const { optimise } = createRequire(import.meta.url)("../assets/powerchords.js");
  // Spielreihenfolge: Intro ganz, Bridge (nur Pause), ½ Intro = 2 von 3 Zeilen
  assert.deepEqual(lagen(beispiel(), "EA"), optimise(["F", "D#", "C#", "F", "D#", "C#"], "EA"));
  assert.deepEqual(lagen(beispiel(), "E").F, { s: "E", f: 1 });
  const s = beispiel(); s.ablauf = [{ teil: "b" }];
  assert.deepEqual(lagen(s, "EA"), {});
});

test("imSong eindeutig in erster Reihenfolge", () => {
  const s = beispiel(); s.teile.b.zeilen.push(Z({ a: "C#" }, { a: "Fm" }, { a: "Am7" }));
  assert.deepEqual(imSong(s), ["Fm", "C#", "Am7"]);
});

// Task 3: Bearbeiten
const { neuerSong, teilNeu, teilVerweis, teil, teilName, teilTon, zeile, notiz, el, verlauf } = B;
const namen = (s) => ablauf(s).map((x) => x.name);

test("neuerSong: leer, mit id und Vorgabe 4 Takte", () => {
  const s = neuerSong({ titel: "A", ton: { r: "E", moll: false } });
  assert.equal(s.v, 1); assert.equal(s.takte, 4); assert.ok(s.id.length >= 6);
  assert.deepEqual(s.ablauf, []); assert.deepEqual(s.teile, {});
  assert.notEqual(neuerSong({ titel: "A", ton: s.ton }).id, s.id);
});

test("teilNeu und teilVerweis setzen hinter pos", () => {
  const s = neuerSong({ titel: "A", ton: { r: "E", moll: false } });
  assert.equal(teilNeu(s, -1, "Verse"), 0);
  assert.equal(teilNeu(s, 0, "Chorus", { r: "G", moll: false }), 1);
  assert.equal(teilNeu(s, -1, "Intro"), 0);
  assert.deepEqual(namen(s), ["Intro", "Verse", "Chorus"]);
  assert.equal(s.teile[s.ablauf[1].teil].zeilen.length, 1);
  assert.equal(teilVerweis(s, 2, s.ablauf[1].teil, true), 3);
  assert.deepEqual(ablauf(s).map((x) => [x.name, x.ref, x.halb]).at(-1), ["Verse", true, true]);
});

test("duplizieren zweimal: Verse 2, Verse 3, Kopie unabhängig", () => {
  const s = beispiel(); s.teile.a.name = "Verse";
  teil(s, 0, "duplizieren"); teil(s, 0, "duplizieren");
  assert.deepEqual(namen(s).slice(0, 3), ["Verse", "Verse 3", "Verse 2"]);
  el(s, { pos: 1, z: 0, i: 0 }, "ersetzen", { p: "G" });
  assert.equal(s.teile.a.zeilen[0].el[0].p, "F");
});

test("eigenstaendig an halb-Verweis: 2 Zeilen, kein halb, Original bleibt", () => {
  const s = beispiel();
  teil(s, 2, "eigenstaendig");
  const x = s.ablauf[2];
  assert.notEqual(x.teil, "a"); assert.ok(!x.halb);
  assert.equal(s.teile[x.teil].zeilen.length, 2);
  assert.equal(s.teile.a.zeilen.length, 3);
  assert.equal(ablauf(s)[2].ref, false);
  assert.equal(s.teile[x.teil].name, s.teile.a.name + " 2"); // eigener Teil, eigener Name
});

test("loeschen: erste Stelle weg → nächste ist Original; letzte weg → Teil weg", () => {
  const s = beispiel();
  teil(s, 0, "loeschen");
  assert.equal(ablauf(s)[1].id, "a"); assert.equal(ablauf(s)[1].ref, false);
  assert.ok(s.teile.a);
  teil(s, 1, "loeschen");
  assert.ok(!s.teile.a);
});

test("hoch/runter für Teile und Zeilen, Ränder ändern nichts", () => {
  const s = beispiel();
  teil(s, 0, "hoch"); assert.equal(s.ablauf[0].teil, "a");
  teil(s, 0, "runter"); assert.deepEqual(s.ablauf.map((x) => x.teil), ["b", "a", "a", "c"]);
  zeile(s, { pos: 1, z: 0 }, "runter");
  assert.deepEqual(s.teile.a.zeilen.map((z) => z.el[0]), [{ p: "C#" }, { p: "F" }, { a: "Fm" }]);
  zeile(s, { pos: 1, z: 2 }, "runter"); assert.deepEqual(s.teile.a.zeilen[2].el[0], { a: "Fm" });
});

test("zeile neu, duplizieren, loeschen", () => {
  const s = beispiel();
  assert.deepEqual(zeile(s, { pos: 0, z: 0 }, "neu"), { pos: 0, z: 1, i: 0 });
  assert.deepEqual(s.teile.a.zeilen[1], { notiz: [], el: [] });
  zeile(s, { pos: 0, z: 0 }, "duplizieren");
  assert.equal(s.teile.a.zeilen.length, 5);
  s.teile.a.zeilen[1].el.push({ p: "E" });
  assert.equal(s.teile.a.zeilen[0].el.length, 2);
  zeile(s, { pos: 0, z: 0 }, "loeschen"); assert.equal(s.teile.a.zeilen.length, 4);
});

test("el einfuegen, links/rechts, loeschen, ungültiger Akkord", () => {
  const s = beispiel();
  const o = { pos: 0, z: 0, i: 1 };
  assert.deepEqual(el(s, o, "einfuegen", { a: "Am7" }), { pos: 0, z: 0, i: 2 });
  assert.deepEqual(s.teile.a.zeilen[0].el, [{ p: "F" }, { a: "Am7" }, { p: "D#" }]);
  el(s, { pos: 0, z: 0, i: 0 }, "links"); assert.deepEqual(s.teile.a.zeilen[0].el[0], { p: "F" });
  assert.deepEqual(el(s, { pos: 0, z: 0, i: 0 }, "rechts"), { pos: 0, z: 0, i: 1 });
  assert.deepEqual(s.teile.a.zeilen[0].el.map((e) => e.p || e.a), ["Am7", "F", "D#"]);
  assert.equal(el(s, { pos: 0, z: 0, i: 0 }, "ersetzen", { a: "Hallo" }), false);
  assert.equal(el(s, { pos: 0, z: 0, i: 0 }, "einfuegen", { p: "H" }), false);
  el(s, { pos: 0, z: 0, i: 0 }, "loeschen"); assert.equal(s.teile.a.zeilen[0].el.length, 2);
});

test("notiz an/aus, gekürzt, leer ignoriert", () => {
  const s = beispiel(); const o = { pos: 0, z: 0 };
  notiz(s, o, "2x"); assert.deepEqual(s.teile.a.zeilen[0].notiz, ["2x"]);
  notiz(s, o, " 2x "); assert.deepEqual(s.teile.a.zeilen[0].notiz, []);
  notiz(s, o, "x".repeat(40)); assert.equal(s.teile.a.zeilen[0].notiz[0].length, 24);
  notiz(s, o, "   "); assert.equal(s.teile.a.zeilen[0].notiz.length, 1);
});

test("teilName, teilTon", () => {
  const s = beispiel();
  teilName(s, 2, "  Intro neu  "); assert.equal(s.teile.a.name, "Intro neu");
  teilName(s, 2, ""); assert.equal(s.teile.a.name, "Intro neu");
  teilTon(s, 0, { r: "A", moll: false }); assert.deepEqual(ablauf(s)[0].ton, { r: "A", moll: false });
  teilTon(s, 0, null); assert.deepEqual(ablauf(s)[0].ton, s.ton);
});

test("verlauf: zurück/vor exakt, höchstens 50 Schritte", () => {
  let s = beispiel(); const v = verlauf();
  const vorher = JSON.stringify(s);
  v.merke(s); teil(s, 0, "loeschen");
  const nachher = JSON.stringify(s);
  s = v.zurueck(s); assert.equal(JSON.stringify(s), vorher);
  s = v.vor(s); assert.equal(JSON.stringify(s), nachher);
  assert.equal(v.vor(s), null);
  for (let k = 0; k < 51; k++) { v.merke(s); notiz(s, { pos: 0, z: 0 }, "n" + k); }
  let n = 0; while ((s = v.zurueck(s) || null)) n++;
  assert.equal(n, 50);
});

// Task 4: Link
const { pruefe, kodiere, dekodiere, transponiere } = B;

test("kodiere/dekodiere: Rundreise mit Verweis, Hälfte, Teil-Tonart, Pause, Notiz", async () => {
  const s = beispiel(); s.teile.a.zeilen[0].notiz = ["2x", "Muted"]; s.titel = "<script>alert(1)</script>";
  const code = await kodiere(s);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(await dekodiere(code), s);
});

test("dekodiere: kaputt, abgeschnitten, v:2 → null", async () => {
  assert.equal(await dekodiere("kaputt"), null);
  assert.equal(await dekodiere(""), null);
  const code = await kodiere(beispiel());
  assert.equal(await dekodiere(code.slice(0, code.length / 2)), null);
  assert.equal(await dekodiere(await kodiere({ ...beispiel(), v: 2 })), null);
});

test("pruefe: Grenzen und ungültige Teile", () => {
  const s = beispiel();
  s.teile.a.zeilen[0].el.push({ a: "Hallo" }, { p: "H" }, { a: "G/B", x: "<b>" });
  s.teile.a.zeilen[0].notiz = ["x".repeat(99), 5];
  s.ablauf.push({ teil: "fehlt" }); s.takte = 99; s.boese = 1; s.titel = "t".repeat(500);
  const p = pruefe(s);
  assert.deepEqual(p.teile.a.zeilen[0].el, [{ p: "F" }, { p: "D#" }, { a: "G/B" }]);
  assert.deepEqual(p.teile.a.zeilen[0].notiz, ["x".repeat(24)]);
  assert.equal(p.ablauf.length, 4); assert.equal(p.takte, 4); assert.equal(p.boese, undefined); assert.equal(p.titel.length, 120);
  const viel = beispiel(); for (let k = 0; k < 10000; k++) viel.teile["z" + k] = { name: "x", ton: null, zeilen: [] };
  assert.equal(pruefe(viel), null);
  assert.equal(pruefe({ ...beispiel(), ton: { r: "X", moll: true } }), null);
  assert.equal(pruefe(null), null);
  assert.equal(pruefe({ ...beispiel(), teile: { a: { name: "x", ton: { r: "Q" }, zeilen: [] } }, ablauf: [{ teil: "a" }] }).teile.a.ton, null);
});

// Abschluss-Review
test("C1: Editor hält die Grenzen ein, Song bleibt gültig", () => {
  const s = neuerSong({ titel: "G", ton: { r: "E", moll: false } });
  teilNeu(s, -1, "Verse");
  let o = { pos: 0, z: 0, i: 0 };
  for (let k = 0; k < 40; k++) o = el(s, o, "einfuegen", { p: "E" }) || o;
  assert.equal(s.teile[s.ablauf[0].teil].zeilen[0].el.length, 32);
  assert.equal(el(s, o, "einfuegen", { p: "E" }), false);
  for (let k = 0; k < 12; k++) notiz(s, { pos: 0, z: 0 }, "n" + k);
  assert.equal(s.teile[s.ablauf[0].teil].zeilen[0].notiz.length, 8);
  for (let k = 0; k < 70; k++) zeile(s, { pos: 0, z: 0 }, k % 2 ? "neu" : "duplizieren");
  assert.equal(s.teile[s.ablauf[0].teil].zeilen.length, 64);
  for (let k = 0; k < 50; k++) teilNeu(s, 0, "T" + k);
  assert.equal(Object.keys(s.teile).length, 40);
  for (let k = 0; k < 120; k++) teilVerweis(s, 0, s.ablauf[0].teil);
  assert.equal(s.ablauf.length, 100);
  assert.equal(teil(s, 0, "duplizieren"), false);
  assert.ok(pruefe(JSON.parse(JSON.stringify(s))));
});

test("I1: Namen von Objekt-Eigenschaften und Nicht-Texte als Teil-Verweis", async () => {
  for (const teil of ["toString", "constructor", "__proto__", ["t1"]]) {
    const p = pruefe({ v: 1, ton: { r: "C" }, teile: {}, ablauf: [{ teil }] });
    assert.ok(p === null || p.ablauf.length === 0, String(teil));
    if (p) assert.doesNotThrow(() => { ablauf(p); lagen(p, "EA"); });
  }
  assert.equal(pruefe({ v: 1, ton: { r: "C" }, teile: { __proto__: null, ["__proto__"]: { name: "x", zeilen: [] } }, ablauf: [] })?.teile.__proto__?.name, undefined);
  assert.equal(pruefe({ v: 1, ton: { r: "C" }, teile: null, ablauf: [] }), null);
  assert.notEqual(pruefe({ ...beispiel(), id: ["abc"] }).id, "abc");
  assert.equal(typeof pruefe({ ...beispiel(), id: ["abc"] }).id, "string");
});

test("transponiere: Akkorde und Tonart eines Teils verschieben", () => {
  const s = beispiel();
  s.teile.a.zeilen.push(Z({ a: "Bbmaj7" }, { a: "G/B" }, { pause: 1 }, { p: "B" }));
  transponiere(s, 0, 1);
  assert.deepEqual(s.teile.a.zeilen.map((z) => z.el.map((e) => e.p || e.a || "P").join(" ")), ["F# E", "D", "F#m", "Bmaj7 G#/C P C"]);
  assert.deepEqual(s.teile.a.ton, { r: "F#", moll: true }); // Teil bekommt eigene Tonart
  transponiere(s, 0, -1);
  assert.deepEqual(s.teile.a.zeilen[0].el, [{ p: "F" }, { p: "D#" }]);
  assert.equal(s.teile.a.zeilen[3].el[0].a, "A#maj7");
});

test("teilNotiz: am Vorkommen, an/aus, Grenzen, bleibt bei Eigenständig, übersteht Link", async () => {
  const s = beispiel();
  B.teilNotiz(s, 2, "2x");
  assert.deepEqual(ablauf(s).map((x) => x.notiz), [[], [], ["2x"], []]);
  B.teilNotiz(s, 2, " 2x "); assert.deepEqual(ablauf(s)[2].notiz, []);
  for (let k = 0; k < 10; k++) B.teilNotiz(s, 0, "n" + k);
  assert.equal(ablauf(s)[0].notiz.length, 8);
  assert.equal(B.teilNotiz(s, 0, "zu viel"), false);
  B.teilNotiz(s, 2, "Laut"); teil(s, 2, "eigenstaendig");
  assert.deepEqual(ablauf(s)[2].notiz, ["Laut"]);
  const r = await dekodiere(await kodiere(s));
  assert.deepEqual(ablauf(r).map((x) => x.notiz), ablauf(s).map((x) => x.notiz));
  assert.deepEqual(pruefe({ ...beispiel(), ablauf: [{ teil: "a", notiz: ["x".repeat(40), 3] }] }).ablauf[0].notiz, ["x".repeat(24)]);
});

test("zeile neu an der Marke teilt die Zeile, Notizen bleiben oben", () => {
  const s = beispiel(); s.teile.a.zeilen[0].notiz = ["2x"];
  assert.deepEqual(zeile(s, { pos: 0, z: 0, i: 1 }, "neu"), { pos: 0, z: 1, i: 0 });
  assert.deepEqual(s.teile.a.zeilen[0], { notiz: ["2x"], el: [{ p: "F" }] });
  assert.deepEqual(s.teile.a.zeilen[1], { notiz: [], el: [{ p: "D#" }] });
  zeile(s, { pos: 0, z: 1, i: 1 }, "neu"); // am Ende: leere neue Zeile
  assert.deepEqual(s.teile.a.zeilen[2], { notiz: [], el: [] });
});

// Zweites Review
test("transponiere: lange Akkordnamen bleiben gültig (bis 16 Zeichen) und überstehen pruefe", () => {
  const s = beispiel(); s.teile.a.zeilen = [Z({ a: "Gmaj7sus4/G" })];
  transponiere(s, 0, 1);
  assert.equal(s.teile.a.zeilen[0].el[0].a, "G#maj7sus4/G#");
  assert.equal(pruefe(JSON.parse(JSON.stringify(s))).teile.a.zeilen[0].el[0].a, "G#maj7sus4/G#");
});

test("verlauf.merke nimmt auch einen fertigen JSON-Stand", () => {
  let s = beispiel(); const v = verlauf();
  const vorher = JSON.stringify(s);
  v.merke(vorher); teil(s, 0, "loeschen");
  assert.equal(JSON.stringify(v.zurueck(s)), vorher);
});

test("dekodiere bricht riesig entpackte Links früh ab", async () => {
  const roh = new Uint8Array(await new Response(new Blob([" ".repeat(3_000_000)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let b = ""; for (const x of roh) b += String.fromCharCode(x);
  const code = btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  assert.ok(code.length < 20000);
  assert.equal(await dekodiere(code), null);
});

test("teilenOk: zu große Songs erkennt die Seite vor dem Teilen", async () => {
  assert.equal(B.teilenOk(await kodiere(beispiel())), true);
  assert.equal(B.teilenOk("x".repeat(20001)), false);
});

// Ziehen und eindeutige Namen
const kette = (s, id) => s.teile[id].zeilen.map((z) => z.el.map((x) => x.p || x.a || "P").join(" "));
test("zieheEl: in derselben Zeile nach rechts, Index richtig", () => {
  const s = beispiel();
  assert.deepEqual(B.zieheEl(s, { pos: 0, z: 0, i: 0 }, { pos: 0, z: 0, i: 2 }), { pos: 0, z: 0, i: 1 });
  assert.deepEqual(kette(s, "a")[0], "D# F");
});
test("zieheEl: in andere Zeile und anderen Teil", () => {
  const s = beispiel();
  assert.deepEqual(B.zieheEl(s, { pos: 0, z: 0, i: 1 }, { pos: 1, z: 0, i: 0 }), { pos: 1, z: 0, i: 0 });
  assert.deepEqual(kette(s, "a")[0], "F"); assert.deepEqual(kette(s, "b")[0], "D# P");
  // verknüpftes Vorkommen derselben Zeile zählt als dieselbe Zeile
  assert.deepEqual(B.zieheEl(s, { pos: 0, z: 1, i: 0 }, { pos: 2, z: 1, i: 1 }), { pos: 2, z: 1, i: 0 });
});
test("zieheEl: volle Zeile lehnt ab", () => {
  const s = beispiel(); s.teile.b.zeilen[0].el = Array(32).fill({ p: "C" });
  assert.equal(B.zieheEl(s, { pos: 0, z: 0, i: 0 }, { pos: 1, z: 0, i: 0 }), false);
  assert.deepEqual(kette(s, "a")[0], "F D#");
});
test("zieheZeile: innerhalb und in anderen Teil", () => {
  const s = beispiel();
  assert.deepEqual(B.zieheZeile(s, { pos: 0, z: 0 }, { pos: 0, z: 3 }), { pos: 0, z: 2 });
  assert.deepEqual(kette(s, "a"), ["C#", "Fm", "F D#"]);
  assert.deepEqual(B.zieheZeile(s, { pos: 0, z: 2 }, { pos: 3, z: 0 }), { pos: 3, z: 0 });
  assert.deepEqual(kette(s, "c"), ["F D#"]); assert.equal(s.teile.a.zeilen.length, 2);
});
test("zieheTeil: Ablauf umsortieren", () => {
  const s = beispiel();
  assert.equal(B.zieheTeil(s, 0, 3), 2);
  assert.deepEqual(s.ablauf.map((x) => x.teil), ["b", "a", "a", "c"]);
  assert.equal(B.zieheTeil(s, 3, 0), 0);
  assert.deepEqual(s.ablauf.map((x) => x.teil), ["c", "b", "a", "a"]);
});
test("Teilnamen sind eindeutig: neu und umbenennen", () => {
  const s = beispiel();
  const p = B.teilNeu(s, 3, "Intro");
  assert.equal(s.teile[s.ablauf[p].teil].name, "Intro 2");
  B.teilName(s, 1, "Intro");
  assert.equal(s.teile.b.name, "Intro 3");
  B.teilName(s, 0, "Intro"); // eigener Name bleibt
  assert.equal(s.teile.a.name, "Intro");
});
test("transponiere zurück auf die Song-Tonart: Teil gilt wieder als „wie Song“", () => {
  const s = beispiel();
  transponiere(s, 0, 1); assert.deepEqual(s.teile.a.ton, { r: "F#", moll: true });
  transponiere(s, 0, -1); assert.equal(s.teile.a.ton, null);
});
test("teilHalb schaltet ½ am Vorkommen, die Akkorde passen sich an", () => {
  const s = beispiel();
  B.teilHalb(s, 2); assert.equal(s.ablauf[2].halb, undefined);
  assert.equal(B.ablauf(s)[2].zeilen.length, 3);
  B.teilHalb(s, 2); assert.equal(s.ablauf[2].halb, true);
  assert.equal(B.ablauf(s)[2].zeilen.length, 2);
});
test("½ halbiert nach Takten: eine Zeile → erste Hälfte der Akkorde, ungerade Zeilen → halbe Mittelzeile", () => {
  const z = (...p) => Z(...p.map((x) => ({ p: x })));
  assert.deepEqual(B.halbe([z("F", "D#", "F", "C#")]).map((x) => x.el.length), [2]);
  assert.deepEqual(B.halbe([z("F", "D#"), z("C", "G", "A", "B"), z("E")]).map((x) => x.el.length), [2, 2]);
  assert.deepEqual(B.halbe([z("F"), z("C")]).map((x) => x.el.length), [1]);
  assert.deepEqual(B.halbe([]), []);
});
test("eigenständig aus ½ einer Zeile kopiert nur die halbe Zeile", () => {
  const s = beispiel(); s.teile.a.zeilen = [Z({ p: "F" }, { p: "D#" }, { p: "F" }, { p: "C#" })];
  teil(s, 2, "eigenstaendig");
  assert.equal(s.teile[s.ablauf[2].teil].zeilen[0].el.length, 2);
});
test("el duplizieren: Kopie direkt dahinter, Grenze beachtet", () => {
  const s = beispiel();
  assert.deepEqual(el(s, { pos: 0, z: 0, i: 0 }, "duplizieren"), { pos: 0, z: 0, i: 1 });
  assert.deepEqual(s.teile.a.zeilen[0].el.map((x) => x.p), ["F", "F", "D#"]);
  s.teile.a.zeilen[0].el = Array(32).fill({ p: "C" });
  assert.equal(el(s, { pos: 0, z: 0, i: 0 }, "duplizieren"), false);
});

// Takte: Länge der Akkorde in einer Zeile
test("laengen: automatisch gleichmäßig verteilt", () => {
  const L = (el, notiz = []) => B.laengen({ notiz, el }, 4);
  assert.deepEqual(L([{ p: "C" }, { p: "G" }]).l, [2, 2]);
  assert.deepEqual(L([{ p: "C" }]).l, [4]);
  const acht = L(Array(8).fill({ p: "C" }));
  assert.deepEqual([acht.l[0], acht.k, acht.aus], [0.5, 2, "ok"]);
  assert.deepEqual(L([]), { T: 4, l: [], frei: 4, k: 2, aus: "ok" });
  assert.deepEqual(L([{ p: "C" }, { p: "G" }], ["½"]).l, [1, 1]); // ½ = halbe Taktzahl
});
test("laengen: feste Längen, Rest automatisch, Fehler markiert", () => {
  const L = (el) => B.laengen({ notiz: [], el }, 4);
  assert.deepEqual(L([{ p: "C", t: 3 }, { p: "G" }]).l, [3, 1]);
  assert.deepEqual(L([{ p: "C", t: 1 }, { p: "G", t: 1 }]).frei, 2);
  const drei = L([{ p: "C" }, { p: "G" }, { p: "A" }]);
  assert.equal(drei.aus, "unklar"); assert.equal(Math.round(drei.l[0] * drei.k), drei.l[0] * drei.k); // ganze Spalten
  assert.equal(L([{ p: "C", t: 4 }, { p: "G", t: 2 }]).aus, "zuviel");
  assert.equal(L([{ p: "C", t: 4 }, { p: "G" }]).aus, "zuviel");
});
test("el laenge: setzen, zurück auf automatisch, bleibt bei Ersetzen und Transponieren", () => {
  const s = beispiel(), o = { pos: 0, z: 0, i: 0 };
  el(s, o, "laenge", 3); assert.equal(s.teile.a.zeilen[0].el[0].t, 3);
  el(s, o, "ersetzen", { p: "G" }); assert.deepEqual(s.teile.a.zeilen[0].el[0], { p: "G", t: 3 });
  B.transponiere(s, 0, 2); assert.equal(s.teile.a.zeilen[0].el[0].t, 3);
  assert.equal(B.pruefe(JSON.parse(JSON.stringify(s))).teile.a.zeilen[0].el[0].t, 3);
  assert.equal(el(s, o, "laenge", 0.3), false);
  el(s, o, "laenge", null); assert.equal("t" in s.teile.a.zeilen[0].el[0], false);
});

test("Tonart in der Überschrift nur bei fremder Tonart oder beim Wechsel zurück", () => {
  const s = beispiel(); // F-Moll-Song; Ablauf: Intro, Bridge (Gm), …
  const T = (...t) => { s.ablauf = t.map((teil) => ({ teil })); return ablauf(s).map((x) => x.tonZeigen); };
  s.teile.c = { name: "Verse", ton: { r: "F", moll: true }, zeilen: [] }; // ausdrücklich Songtonart
  assert.deepEqual(T("a", "c"), [false, false]); // alles in Songtonart: nichts zeigen
  assert.deepEqual(T("a", "b", "b", "a", "c"), [false, true, true, true, false]); // fremd zeigen, Rückwechsel einmal zeigen
  s.teile.c.ton = { r: "F", moll: false };
  assert.deepEqual(T("c"), [true]); // F-Dur ≠ F-Moll
});
