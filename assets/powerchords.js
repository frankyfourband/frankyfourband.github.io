// Power Chords: macht aus einem Akkord-Sheet Teile mit Power Chords (nur Grundton) und Liedtext daneben
// und wählt pro Akkord eine feste Lage (E- oder A-Saite), damit die Hand möglichst wenig wandert.
// Reine Funktionen oben (Node-Tests), Browser-Teil unten.
const N = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FL = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B", Fb: "E", Hb: "A#", H: "B" };
const TOK = /^\(?([A-H][#b]?)(maj|min|m|M|dim|aug|sus|add|[0-9]|\+|-|°|ø|\(|\)|#|b)*(\/[A-H][#b]?)?\)?$/;
const norm = (r) => FL[r] || r;
const fretOn = (root, open) => (N.indexOf(norm(root)) - N.indexOf(open) + 12) % 12;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isChordLine = (l) => {
  const t = l.trim().split(/\s+/).filter(Boolean);
  return t.length > 0 && t.every((x) => TOK.test(x) || /^[|x\d%-]+$/.test(x)) && t.some((x) => TOK.test(x));
};
// Akkord → Grundton (Power Chord ohne die 5), sonst null
function pc(tok) {
  const m = tok.match(TOK);
  return m ? (m[1] === "H" ? "B" : m[1]) : null;
}
const chords = (l) => l.trim().split(/\s+/).map((t) => pc(t) || t).join(" ");
// Zeile → Tokens mit Spalte: {col, t: Grundton oder Original, c: ist Akkord}
const ohneKlammer = (x) => x.replace(/^\(/, "").replace(/\)$/, ""); // auch „(Am   G)“ über mehrere Akkorde
const toks = (line) => [...line.matchAll(/\S+/g)].map((m) => ({ col: m.index, t: pc(m[0]) || m[0], c: !!pc(m[0]), o: ohneKlammer(m[0]) }));
const akk = typeof module !== "undefined" ? require("./akkorde.js") : { kapo }; // im Browser global aus akkorde.js
// Sheet → Teile [{name, rows: [{akk: Tokens, text}]}]; Akkordzeile + folgende Textzeile werden eine Reihe.
// Tabs und Kopf ohne Akkorde fallen weg.
function parse(text) {
  const S = [{ name: "", rows: [] }];
  const rows = () => S[S.length - 1].rows;
  let wait = null; // Akkordzeile, die auf ihre Textzeile wartet
  const flush = () => { if (wait) rows().push({ akk: wait, text: "" }); wait = null; };
  for (const raw of text.split(/\r?\n/)) {
    const r = raw.trimEnd();
    const l = r.trim();
    const lab = /^([^:\[\]]{1,24}):\s*(.*)$/.exec(l); // UG-Stil: "Intro: Am F C G"
    if (!l || /^[eBGDAE]\|/.test(l)) { flush(); continue; }
    if (isChordLine(l)) { flush(); wait = toks(r); continue; }
    if (/^\[[^\]]+\]$/.test(l) && !TOK.test(l.slice(1, -1))) { flush(); S.push({ name: l.slice(1, -1).trim(), rows: [] }); continue; }
    if (lab && isChordLine(lab[2])) { flush(); S.push({ name: lab[1].trim(), rows: [{ akk: toks(lab[2]), text: "" }] }); continue; }
    let t = "";
    const akk = [];
    for (const m of r.split(/(\[[^\]\s]+\])/)) { // ChordPro: [Am] mitten im Text
      const c = /^\[(.+)\]$/.exec(m);
      if (c && pc(c[1])) akk.push({ col: t.length, t: pc(c[1]), c: true, o: ohneKlammer(c[1]) }); else t += m;
    }
    if (akk.length) flush();
    rows().push({ akk: akk.length ? akk : wait || [], text: t });
    wait = null;
  }
  flush();
  return S.filter((x, i) => i || x.rows.some((r) => r.akk.length));
}
// Griffweisen: beide Saiten, nur E, nur A, Drop D (tiefe Saite auf D, Ein-Finger-Griff)
const MODI = { EA: ["E", "A"], E: ["E"], A: ["A"], D: ["D"] };
function cands(r, modus = "EA") {
  const out = [];
  for (const s of MODI[modus]) {
    const f = fretOn(r, s);
    if (f === 0) out.push({ s, f: 0 }, { s, f: 12 }); else out.push({ s, f });
  }
  return out;
}
const pos = (g) => (g.f === 0 ? 1 : g.f); // Leersaite ≈ 1. Lage
const cost = (a, b) => Math.abs(pos(a) - pos(b)) + (a.s !== b.s ? 0.4 : 0);
const high = (g) => (g.f > 9 ? (g.f - 9) * 0.6 : 0) + pos(g) * 0.01; // hohe Lagen meiden, bei Gleichstand die tiefere
// eine feste Lage pro Grundton, Summe der Handwege über den Song minimal
function optimise(seq, modus = "EA") {
  const uniq = [...new Set(seq)];
  const C = uniq.map((r) => cands(r, modus));
  const idx = seq.map((c) => uniq.indexOf(c));
  const score = (pick) => {
    let t = 0;
    for (let i = 0; i < idx.length; i++) {
      const g = C[idx[i]][pick[idx[i]]];
      t += high(g);
      if (i) t += cost(C[idx[i - 1]][pick[idx[i - 1]]], g);
    }
    return t;
  };
  let pick = uniq.map(() => 0), best = score(pick);
  const total = C.reduce((p, c) => p * c.length, 1);
  if (total <= 200000) {
    const cur = uniq.map(() => 0);
    for (let n = 0; n < total; n++) {
      let k = n;
      for (let j = 0; j < C.length; j++) { cur[j] = k % C[j].length; k = Math.floor(k / C[j].length); }
      const s = score(cur);
      if (s < best) { best = s; pick = [...cur]; }
    }
  } else { // sehr viele verschiedene Akkorde: schrittweise verbessern
    let better = true;
    while (better) {
      better = false;
      for (let j = 0; j < C.length; j++) for (let o = 0; o < C[j].length; o++) {
        const t = [...pick]; t[j] = o;
        const s = score(t);
        if (s < best - 1e-9) { best = s; pick = t; better = true; }
      }
    }
  }
  const res = {};
  uniq.forEach((c, j) => (res[c] = C[j][pick[j]]));
  return res;
}
// Handweg in Bünden über den ganzen Song (zum Vergleich der Griffweisen)
const weg = (seq, res) => seq.reduce((t, r, i) => t + (i ? Math.abs(pos(res[r]) - pos(res[seq[i - 1]])) : 0), 0);
// Sheet → HTML: Akkorde über dem Text wie bei Ultimate Guitar. Die Textzeile wird an den Akkordspalten
// geteilt, jedes Stück steht unter seinem Akkord; so überlappt nichts und die Zeile darf umbrechen.
// art "akkorde": volle Namen (mit Kapo umgerechnet) als tippbare Chips statt Power Chords
function render(original, modus = "EA", art = "power", kapoN = 0) {
  const teile = parse(original);
  const alle = teile.flatMap((x) => x.rows.flatMap((r) => r.akk.filter((k) => k.c)));
  const seq = alle.map((k) => k.t);
  if (!seq.length) return { legende: "", blatt: "", text: false, wege: null, namen: [] };
  const flats = alle.some((k) => /^[A-H]b/.test(k.o)); // Sheet schreibt b → Griffnamen mit b
  const voll = art === "akkorde";
  const name = (k) => akk.kapo(k.o, kapoN, flats);
  const res = voll ? {} : optimise(seq, modus);
  const wege = voll ? null : Object.fromEntries(Object.keys(MODI).map((m) => [m, weg(seq, m === modus ? res : optimise(seq, m))]));
  const chip = (r, bund) => `<b class="${res[r].s === "A" ? "gA" : "gE"}">${esc(r)}${bund ? ` <small>${res[r].f}</small>` : ""}</b>`;
  const top = (k) => (!k.c ? `<span class="x">${esc(k.t)}</span>` : voll ? `<button type="button" class="akk" data-a="${esc(name(k))}">${esc(name(k))}</button>` : chip(k.t, true));
  const seg = (k, w) => `<span class="s"><span class="k">${k}</span><span class="w">${esc(w)}</span></span>`;
  const reihe = ({ akk, text }) => {
    if (!akk.length) return `<p class="t">${esc(text)}</p>`;
    if (!text.trim()) return `<p class="a">${akk.map(top).join(" ")}</p>`;
    const stuecke = akk[0].col > 0 ? [["", text.slice(0, akk[0].col)]] : [];
    akk.forEach((k, j) => stuecke.push([top(k), text.slice(k.col, j + 1 < akk.length ? akk[j + 1].col : undefined)]));
    // Umbruch nur zwischen Wörtern: jedes Wort ein Block; steht ein Akkord mitten im Wort, bleibt das Wort zusammen
    const gruppen = [];
    let offen = false; // letztes Stück endete mitten im Wort
    for (const [k, w] of stuecke) {
      w.split(/(?<=\s)(?=\S)/).forEach((x, i) => {
        const s = seg(i ? "" : k, x);
        if (offen && x && /^\S/.test(x)) gruppen[gruppen.length - 1].push(s); else gruppen.push([s]);
        offen = /\S$/.test(x);
      });
    }
    return `<p class="z">${gruppen.map((g) => (g.length > 1 ? `<span class="g">${g.join("")}</span>` : g[0])).join("")}</p>`;
  };
  return {
    legende: voll ? "" : [...new Set(seq)].map((r) => `<li>${chip(r)} ${res[r].s}·${res[r].f}</li>`).join(""),
    blatt: teile.map((x) => `<section class="teil">${x.name ? `<h2>${esc(x.name)}</h2>` : ""}${x.rows.map(reihe).join("")}</section>`).join(""),
    text: teile.some((x) => x.rows.some((r) => r.text.trim())),
    wege,
    namen: voll ? [...new Set(alle.map(name))] : [],
  };
}

if (typeof module !== "undefined") {
  module.exports = { pc, isChordLine, parse, optimise, render };
} else {
  const $ = (id) => document.getElementById(id);
  const merk = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const hol = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const q = new URLSearchParams(location.search);
  const song = (q.get("song") || "").slice(0, 120);
  const ak = q.get("ak") || "";
  const KEY = "pc:" + song; // eingefügtes Sheet bleibt nur auf diesem Gerät
  if (song) { $("song").textContent = song; document.title = `${song} – Akkorde – Franky Four`; }
  if (ak.startsWith("https://")) $("holen").href = ak; // nur echte Links, kein javascript:
  else $("holen").hidden = true;

  let textAn = hol("pc-text") !== "aus";
  let modus = hol("pc-modus") || "EA";
  const modusKnoepfe = [...document.querySelectorAll("#modus button")];
  if (!modusKnoepfe.some((b) => b.dataset.m === modus)) modus = "EA";
  let art = hol("pc-art") === "power" ? "power" : "akkorde";
  const KAPO = "pc-kapo:" + song;
  let kapoN = Math.min(12, Math.max(0, Math.round(+hol(KAPO) || 0)));
  const gr = { text: +hol("pc-text-gr") || 1, akk: +hol("pc-akk-gr") || 1 };
  let db = null, laedt = false, r = null;
  const ladeGriffe = () => { // Tabelle erst laden, wenn der Akkorde-Modus gebraucht wird
    if (db || laedt) return;
    laedt = true;
    fetch("/assets/griffe.json").then((x) => x.json()).then((d) => { db = d; zeichnen(); }).catch(() => {}).finally(() => (laedt = false));
  };
  const variante = (name, n) => Math.min(n - 1, Math.max(0, +hol("pc-griff:" + name) || 0));
  const karte = (name) => {
    const g = griffe(db, name);
    if (!g.pos.length) return `<div class="karte" data-a="${esc(name)}"><b>${esc(name)}</b></div>`;
    const i = variante(name, g.pos.length);
    return `<div class="karte" data-a="${esc(name)}"><b>${esc(name)}${g.ca ? ' <span title="ähnlicher Griff">≈</span>' : ""}</b>${svg(g.pos[i])}` +
      (g.pos.length > 1 ? `<span class="var"><button type="button" data-v="-1" aria-label="Vorige Variante von ${esc(name)}">‹</button>${i + 1}/${g.pos.length}<button type="button" data-v="1" aria-label="Nächste Variante von ${esc(name)}">›</button></span>` : "") + "</div>";
  };
  let gezeigt = null; // Akkord im Einblend-Feld
  const zeige = () => {
    $("zeige").hidden = !gezeigt || !db || art !== "akkorde";
    if (!$("zeige").hidden) $("zeige").innerHTML = karte(gezeigt) + '<button type="button" class="zu" aria-label="Griffbild schließen">✕</button>';
  };
  const zeichnen = () => {
    if (art === "akkorde") ladeGriffe();
    r = render($("inp").value, modus, art, art === "akkorde" ? kapoN : 0);
    const power = art === "power";
    for (const b of document.querySelectorAll("#art button")) b.setAttribute("aria-pressed", String(b.dataset.art === art));
    $("kopf").textContent = power ? "Power Chords" : "Akkorde";
    $("modus").hidden = !r.wege;
    $("saiten").hidden = !power;
    $("kapo").hidden = power;
    $("kapowert").textContent = kapoN;
    $("kapohinweis").hidden = power || !kapoN;
    $("kapohinweis").textContent = `Kapo ${kapoN}. Bund`;
    $("saiten").innerHTML = modus === "D" ? '<span class="gE">D</span>-Saite (Drop D)' : modus === "E" ? '<span class="gE">E</span>-Saite' : modus === "A" ? '<span class="gA">A</span>-Saite' : '<span class="gE">E</span>-Saite <span class="gA">A</span>-Saite';
    const min = r.wege && Math.min(...Object.values(r.wege));
    for (const b of modusKnoepfe) {
      b.setAttribute("aria-pressed", String(b.dataset.m === modus));
      if (r.wege) b.querySelector("small").textContent = `${r.wege[b.dataset.m]} Bünde${r.wege[b.dataset.m] === min ? " ★" : ""}`;
    }
    $("legende").innerHTML = r.legende;
    $("griffe").innerHTML = db && !power ? r.namen.map(karte).join("") : "";
    $("blatt").innerHTML = r.blatt;
    $("blatt").classList.toggle("ohne-text", !textAn);
    for (const el of [$("blatt"), $("griffe"), $("zeige")]) { el.style.setProperty("--pc-text", gr.text); el.style.setProperty("--pc-akk", gr.akk); }
    $("textknopf").hidden = !r.text;
    $("textknopf").setAttribute("aria-pressed", String(textAn));
    if (gezeigt && !r.namen.includes(gezeigt)) gezeigt = null;
    zeige();
  };
  for (const b of modusKnoepfe) b.addEventListener("click", () => { modus = b.dataset.m; merk("pc-modus", modus); zeichnen(); });
  for (const b of document.querySelectorAll("#art button")) b.addEventListener("click", () => { art = b.dataset.art; merk("pc-art", art); zeichnen(); });
  for (const b of document.querySelectorAll("#kapo button")) b.addEventListener("click", () => { kapoN = Math.min(12, Math.max(0, kapoN + +b.dataset.k)); merk(KAPO, kapoN); gezeigt = null; zeichnen(); });
  for (const b of document.querySelectorAll("[data-g]")) b.addEventListener("click", () => {
    const k = b.dataset.g;
    gr[k] = Math.round(Math.min(2, Math.max(0.7, gr[k] + 0.1 * b.dataset.d)) * 10) / 10;
    merk(k === "text" ? "pc-text-gr" : "pc-akk-gr", gr[k]);
    zeichnen();
  });
  $("blatt").addEventListener("click", (e) => { // Tippen auf einen Akkord zeigt den Griff
    const a = e.target.closest(".akk");
    if (!a) return;
    gezeigt = gezeigt === a.dataset.a ? null : a.dataset.a;
    zeige();
  });
  const blaettern = (e) => { // Varianten in Leiste und Einblendung
    if (e.target.closest(".zu")) { gezeigt = null; return zeige(); }
    const v = e.target.closest("[data-v]");
    if (!v) return;
    const name = v.closest(".karte").dataset.a;
    const n = griffe(db, name).pos.length;
    merk("pc-griff:" + name, (variante(name, n) + +v.dataset.v + n) % n);
    zeichnen();
  };
  $("griffe").addEventListener("click", blaettern);
  $("zeige").addEventListener("click", blaettern);
  const hellAnzeigen = () => {
    const an = document.documentElement.classList.contains("hell");
    $("hell").setAttribute("aria-pressed", String(an));
    $("hell").textContent = an ? "☾ Dunkel" : "☀ Hell";
  };
  $("hell").addEventListener("click", () => { merk("pc-hell", document.documentElement.classList.toggle("hell") ? "an" : "aus"); hellAnzeigen(); });
  hellAnzeigen();
  $("textknopf").addEventListener("click", () => { textAn = !textAn; merk("pc-text", textAn ? "an" : "aus"); zeichnen(); });
  $("inp").value = hol(KEY) || $("inp").value;
  let t;
  $("inp").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { merk(KEY, $("inp").value); zeichnen(); }, 300); });
  zeichnen();

  // Autoscroller
  let v = Math.min(100, Math.max(5, +hol("pc-tempo") || 20)), an = false, last = null, acc = 0, lock = null;
  const tempo = () => { $("tempo").textContent = v; merk("pc-tempo", v); };
  const stop = () => { an = false; $("los").textContent = "▶ Scrollen"; lock?.release().catch(() => {}); lock = null; };
  const step = (ts) => {
    if (!an) return;
    if (last !== null) {
      acc += (v * (ts - last)) / 1000;
      const d = Math.floor(acc);
      if (d) { window.scrollBy({ top: d, behavior: "instant" }); acc -= d; }
    }
    last = ts;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 1) return stop();
    requestAnimationFrame(step);
  };
  $("los").addEventListener("click", () => {
    if (an) return stop();
    an = true; last = null; acc = 0; $("los").textContent = "❚❚ Stopp";
    navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {}); // Bildschirm bleibt an
    requestAnimationFrame(step);
  });
  $("langsamer").addEventListener("click", () => { v = Math.max(5, v - 5); tempo(); });
  $("schneller").addEventListener("click", () => { v = Math.min(100, v + 5); tempo(); });
  tempo();
}
