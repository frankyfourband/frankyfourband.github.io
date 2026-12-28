// Akkorde: Namen zerlegen, Kapo umrechnen, Griffe aus assets/griffe.json (chords-db, MIT) suchen, Griffbild als SVG.
// Reine Funktionen, in Node testbar; im Browser global.
const AK_KREUZ = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const AK_BE = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const AK_DB = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]; // Schreibweise der Tabelle
const AK_NAME = /^([A-H])([#b]?)((?:maj|min|m|M|dim|aug|sus|add|[0-9]|\+|-|°|ø|\(|\)|#|b)*)(?:\/([A-H][#b]?))?$/;
// UG-Schreibweise → chords-db, wo sie abweicht
const AK_ZUSATZ = { "": "major", m: "minor", min: "minor", M: "major", M7: "maj7", "+": "aug", "°": "dim", ø: "m7b5", sus: "sus4", "2": "sus2", add2: "add9", m7b5: "m7b5", "7sus": "7sus4" };

function akIndex(ton) {
  const t = ton[0] === "H" ? "B" + ton.slice(1) : ton;
  let i = AK_KREUZ.indexOf(t[0]);
  if (t[1] === "#") i++;
  if (t[1] === "b") i--;
  return (i + 12) % 12;
}

function zerlege(name) {
  const m = AK_NAME.exec(String(name).replace(/^\((.*)\)$/, "$1"));
  if (!m) return null;
  const h = (t) => (t[0] === "H" ? "B" + t.slice(1) : t);
  return { root: h(m[1] + m[2]), suffix: m[3], bass: m[4] ? h(m[4]) : null };
}

// Griffname bei Kapo im Bund n (Song klingt gleich, gegriffen wird n Halbtöne tiefer)
function kapo(name, n, flats) {
  const z = zerlege(name);
  if (!z || !n) return z ? z.root + z.suffix + (z.bass ? "/" + z.bass : "") : name;
  const N = flats ? AK_BE : AK_KREUZ;
  const t = (ton) => N[(akIndex(ton) - n + 120) % 12];
  return t(z.root) + z.suffix + (z.bass ? "/" + t(z.bass) : "");
}

function griffe(db, name) {
  const z = zerlege(name);
  const leer = { pos: [], ca: false };
  if (!z) return leer;
  const k = db[AK_DB[akIndex(z.root)]];
  if (!k) return leer;
  const s = AK_ZUSATZ[z.suffix] ?? z.suffix;
  const moll = s === "minor" || (/^m(?!aj)/.test(s));
  const zuPos = (liste) => liste.map(([f, g, b, r]) => ({ f, g, b, r }));
  const vor = { major: "", minor: "m" }[s]; // Tabelle kennt Slash-Akkorde nur für Dur und Moll
  if (z.bass && vor !== undefined) {
    const i = akIndex(z.bass);
    for (const b of [AK_KREUZ[i], AK_BE[i]]) if (k[vor + "/" + b]) return { pos: zuPos(k[vor + "/" + b]), ca: false }; // Bass mal mit #, mal mit b
  }
  if (k[s]) return { pos: zuPos(k[s]), ca: !!z.bass };
  return { pos: zuPos(k[moll ? "minor" : "major"]), ca: true };
}

// Griffbild: 6 Saiten (tief links), 5 Bünde; f relativ zu b (Bund 1 = b)
function svg(p) {
  const x = (s) => 20 + s * 12, y = (f) => 18 + f * 16;
  const teile = [];
  for (let s = 0; s < 6; s++) teile.push(`<line x1="${x(s)}" y1="${y(0)}" x2="${x(s)}" y2="${y(5)}"/>`);
  for (let f = 0; f <= 5; f++) teile.push(`<line x1="${x(0)}" y1="${y(f)}" x2="${x(5)}" y2="${y(f)}"${f === 0 && p.b === 1 ? ' stroke-width="3"' : ""}/>`);
  if (p.b > 1) teile.push(`<text x="12" y="${y(0) + 12}" font-size="9" text-anchor="end">${p.b}</text>`);
  for (const r of p.r) {
    const auf = p.f.map((f, s) => (f === r ? s : -1)).filter((s) => s >= 0);
    teile.push(`<rect class="punkt" x="${x(auf[0]) - 5}" y="${y(r) - 13}" width="${x(auf[auf.length - 1]) - x(auf[0]) + 10}" height="10" rx="5"/>`);
  }
  p.f.forEach((f, s) => {
    if (f < 0) teile.push(`<text x="${x(s)}" y="12" font-size="10" text-anchor="middle">×</text>`);
    else if (f === 0) teile.push(`<circle cx="${x(s)}" cy="9" r="3.5" fill="none"/>`);
    else if (!p.r.includes(f)) teile.push(`<circle class="punkt" cx="${x(s)}" cy="${y(f) - 8}" r="5"/>`);
  });
  return `<svg class="griffbild" viewBox="0 0 92 102" width="92" height="102" role="img" aria-label="Griffbild" stroke="currentColor" fill="currentColor">${teile.join("")}</svg>`;
}

const akEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Griffkarte: Name, Griffbild der Variante i (begrenzt), Blätter-Knöpfe data-v; ohne Griff nur der Name
function karte(db, name, i) {
  const g = griffe(db, name), n = akEsc(name);
  if (!g.pos.length) return `<div class="karte" data-a="${n}"><b>${n}</b></div>`;
  i = Math.min(g.pos.length - 1, Math.max(0, i | 0));
  return `<div class="karte" data-a="${n}"><b>${n}${g.ca ? ' <span title="ähnlicher Griff">≈</span>' : ""}</b>${svg(g.pos[i])}` +
    (g.pos.length > 1 ? `<span class="var"><button type="button" data-v="-1" aria-label="Vorige Variante von ${n}">‹</button>${i + 1}/${g.pos.length}<button type="button" data-v="1" aria-label="Nächste Variante von ${n}">›</button></span>` : "") + "</div>";
}

if (typeof module !== "undefined") module.exports = { zerlege, kapo, griffe, svg, karte };
