// Power Chords: macht aus einem Akkord-Sheet ein reines Akkordblatt (Teile + Grundtöne, kein Liedtext)
// und wählt pro Akkord eine feste Lage (E- oder A-Saite), damit die Hand möglichst wenig wandert.
// Reine Funktionen oben (Node-Tests), Browser-Teil unten: Umwandeln-Seite (#inp) und Song-Seite (#roh).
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
// Sheet → Teile [{name, akk: Akkordzeilen, text: Liedtextzeilen}]; Tabs und Kopf ohne Akkorde fallen weg
function parse(text) {
  const S = [{ name: "", akk: [], text: [] }];
  const cur = () => S[S.length - 1];
  const teil = (name) => S.push({ name, akk: [], text: [] });
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    const lab = /^([^:\[\]]{1,24}):\s*(.*)$/.exec(l); // UG-Stil: "Intro: Am F C G"
    if (!l || /^[eBGDAE]\|/.test(l)) continue;
    if (isChordLine(l)) cur().akk.push(chords(l));
    else if (/^\[[^\]]+\]$/.test(l) && !TOK.test(l.slice(1, -1))) teil(l.slice(1, -1).trim());
    else if (lab && isChordLine(lab[2])) { teil(lab[1].trim()); cur().akk.push(chords(lab[2])); }
    else {
      const c = [...l.matchAll(/\[([^\]\s]+)\]/g)].map((m) => pc(m[1])).filter(Boolean); // ChordPro [Am]Text
      if (c.length) cur().akk.push(c.join(" "));
      const t = l.replace(/\[[^\]]*\]/g, "").trim();
      if (t) cur().text.push(t);
    }
  }
  return S.filter((t, i) => i || t.akk.length); // Kopf vor dem ersten Teil nur, wenn er Akkorde hat
}
// Sheet → Akkordblatt zum Speichern: nur Teile und Akkorde, kein Liedtext
const sheet = (text) => parse(text).map((t) => [...(t.name ? [`[${t.name}]`] : []), ...t.akk].join("\n")).join("\n\n");
function cands(r) {
  const out = [];
  for (const s of ["E", "A"]) {
    const f = fretOn(r, s);
    if (f === 0) out.push({ s, f: 0 }, { s, f: 12 }); else out.push({ s, f });
  }
  return out;
}
const pos = (g) => (g.f === 0 ? 1 : g.f); // Leersaite ≈ 1. Lage
const cost = (a, b) => Math.abs(pos(a) - pos(b)) + (a.s !== b.s ? 0.4 : 0);
const high = (g) => (g.f > 9 ? (g.f - 9) * 0.6 : 0);
// eine feste Lage pro Grundton, Summe der Handwege über den Song minimal
function optimise(seq) {
  const uniq = [...new Set(seq)];
  const C = uniq.map(cands);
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
// Akkordblatt (+ optional Original mit Text) → HTML; Teile nebeneinander: links Akkorde, rechts Text
function render(s, original = "") {
  const teile = parse(s);
  const lied = parse(original); // gleiche Teile in gleicher Reihenfolge, weil das Blatt daraus entstand
  const zeilen = teile.map((t) => t.akk.map((l) => l.split(" ")));
  const seq = zeilen.flat(2).map(pc).filter(Boolean);
  if (!seq.length) return { legende: "", blatt: "", text: false };
  const res = optimise(seq);
  const chip = (r, bund) => `<b class="${res[r].s === "E" ? "gE" : "gA"}">${esc(r)}${bund ? `<small>${res[r].f}</small>` : ""}</b>`;
  const text = lied.some((t) => t.text.length);
  return {
    legende: [...new Set(seq)].map((r) => `<li>${chip(r)} ${res[r].s}·${res[r].f}</li>`).join(""),
    // Akkordreihe j und Textzeile j liegen in derselben Rasterzeile, damit sie auch bei Umbruch nebeneinander bleiben
    blatt: teile.map((t, i) => {
      const a = zeilen[i].map((z) => z.map((x) => (pc(x) ? chip(pc(x), true) : `<span>${esc(x)}</span>`)).join(" "));
      const tx = text ? (lied[i]?.text || []).map(esc) : [];
      const reihen = Array.from({ length: Math.max(a.length, tx.length) }, (_, j) => `<p class="a">${a[j] || ""}</p>${text ? `<p class="t">${tx[j] || ""}</p>` : ""}`);
      return `<section class="teil">${t.name ? `<h2>${esc(t.name)}</h2>` : ""}${reihen.join("")}</section>`;
    }).join(""),
    text,
  };
}

if (typeof module !== "undefined") {
  module.exports = { pc, isChordLine, parse, sheet, optimise, render };
} else {
  const $ = (id) => document.getElementById(id);
  const merk = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const hol = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const roh = $("roh"); // nur auf gespeicherten Song-Seiten: das Akkordblatt
  const q = new URLSearchParams(location.search);
  const song = roh ? document.body.dataset.titel : (q.get("song") || "").slice(0, 120);
  const id = /^[a-z0-9-]{1,80}$/.test(q.get("id") || "") ? q.get("id") : "";
  const ak = roh ? $("holen").dataset.quelle : q.get("ak") || "";
  const repo = "https://github.com/frankyfourband/frankyfourband.github.io";
  const KEY = "pc:" + song; // eingefügtes Original (mit Liedtext) bleibt nur auf diesem Gerät
  if (!roh && song) { $("song").textContent = song; document.title = `${song} – Power Chords – Franky Four`; }
  if (ak.startsWith("https://")) $("holen").href = ak; // nur echte Links, kein javascript:
  else $("holen").hidden = true;

  let blatt = "", textAn = hol("pc-text") !== "aus";
  const zeichnen = () => {
    const original = $("inp").value;
    blatt = roh ? roh.textContent.trim() : sheet(original);
    const r = render(blatt, original);
    $("legende").innerHTML = r.legende;
    $("blatt").innerHTML = r.blatt;
    $("blatt").classList.toggle("mit-text", r.text && textAn);
    $("textknopf").hidden = !r.text;
    $("textknopf").setAttribute("aria-pressed", String(textAn));
    if ($("speichern")) $("speichern").hidden = !(id && blatt);
  };
  $("textknopf").addEventListener("click", () => { textAn = !textAn; merk("pc-text", textAn ? "an" : "aus"); zeichnen(); });
  $("inp").value = hol(KEY) || $("inp").value;
  let t;
  $("inp").addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { merk(KEY, $("inp").value); zeichnen(); }, 300); });
  zeichnen();

  $("speichern")?.addEventListener("click", async () => {
    const datei = `---\ntitel: ${JSON.stringify(song || id)}\n${ak.startsWith("https://") ? `quelle: ${JSON.stringify(ak)}\n` : ""}akkorde: |\n${blatt.split("\n").map((l) => (l ? "  " + l : "")).join("\n")}\n---\n`;
    if (q.get("da") === "1") { // Datei gibt's schon: GitHub kann Bearbeiten nicht vorausfüllen
      try { await navigator.clipboard.writeText(datei); } catch (e) {}
      alert("Inhalt ist kopiert. Auf GitHub alles markieren, einfügen, dann „Commit changes“.");
      window.open(`${repo}/edit/main/_pc/${id}.md`, "_blank", "noopener");
    } else {
      window.open(`${repo}/new/main/_pc?filename=${id}.md&value=${encodeURIComponent(datei)}`, "_blank", "noopener");
    }
  });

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
