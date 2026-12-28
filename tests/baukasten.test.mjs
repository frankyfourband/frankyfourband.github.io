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
