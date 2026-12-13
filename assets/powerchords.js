// Power-Chord-Umwandler: macht aus jedem Akkord X5 und wählt pro Akkord eine feste Lage (E- oder A-Saite),
// damit die Hand über den Song möglichst wenig wandert. Reine Funktionen oben (Node-Tests), Browser-Teil unten.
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
function pc(tok) {
  const m = tok.match(TOK);
  if (!m) return null;
  return (m[1] === "H" ? "B" : m[1]) + "5";
}
// Akkordzeile umwandeln, Spalten bleiben ausgerichtet
function convLine(l, used, marks) {
  let out = "", html = "", i = 0, m;
  const re = /\S+/g;
  while ((m = re.exec(l))) {
    // ursprüngliche Spalte halten; nur wenn kein Platz ist, mindestens ein Leerzeichen
    const gap = " ".repeat(Math.max(m.index - out.length, i ? 1 : 0));
    const p = pc(m[0]);
    const w = p || m[0];
    if (p) { used.push(p); marks.push([out.length + gap.length, used.length - 1]); }
    out += gap + w;
    html += esc(gap) + (p ? `<b data-i="${used.length - 1}">${w}</b>` : esc(w));
    i = m.index + m[0].length;
  }
  return html;
}
// ChordPro: [Am] mitten im Text
function inline(l, used) {
  return esc(l).replace(/\[([A-H][^\]\s]*)\]/g, (a, c) => {
    const p = TOK.test(c) ? pc(c) : null;
    if (!p) return a;
    used.push(p);
    return `[<b data-i="${used.length - 1}">${p}</b>]`;
  });
}
function cands(r, openOk) {
  const out = [];
  for (const s of ["E", "A"]) {
    const f = fretOn(r, s);
    if (f === 0) { if (openOk) out.push({ s, f: 0 }); out.push({ s, f: 12 }); } else out.push({ s, f });
  }
  return out;
}
const pos = (g) => (g.f === 0 ? 1 : g.f); // Leersaite ≈ 1. Lage
const cost = (a, b) => Math.abs(pos(a) - pos(b)) + (a.s !== b.s ? 0.4 : 0);
const high = (g) => (g.f > 9 ? (g.f - 9) * 0.6 : 0);
// eine feste Lage pro Akkord, Summe der Handwege über den Song minimal
function optimise(seq, openOk) {
  const uniq = [...new Set(seq)];
  const C = uniq.map((c) => cands(c.slice(0, -1), openOk));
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
  uniq.forEach((c, j) => (res[c] = { best: C[j][pick[j]], alts: C[j].filter((_, o) => o !== pick[j]) }));
  let maxJ = 0;
  for (let i = 1; i < idx.length; i++) maxJ = Math.max(maxJ, Math.abs(pos(res[seq[i - 1]].best) - pos(res[seq[i]].best)));
  return { res, maxJ };
}

if (typeof module !== "undefined") {
  module.exports = { pc, isChordLine, convLine, inline, optimise };
} else {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const song = (q.get("song") || "").slice(0, 120);
  const ak = q.get("ak") || "";
  if (song) { $("song").textContent = song; document.title = `${song} – Power Chords – Franky Four`; }
  if (ak.startsWith("https://")) $("holen").href = ak; // nur echte Links, kein javascript:
  else $("holen").hidden = true;
  const KEY = "pc:" + song;

  function neck(g, three) {
    const S = ["e", "B", "G", "D", "A", "E"], L = 30, W = 20, T = 10, H = 12, FR = 12, w = L + FR * W + 4, h = T + 5 * H + 26;
    const y = (s) => T + S.indexOf(s) * H, x = (f) => L + (f - 0.5) * W;
    let o = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Griffbild">`;
    for (const f of [3, 5, 7, 9]) o += `<circle cx="${x(f)}" cy="${T + 2.5 * H}" r="4" class="inl"/>`;
    o += `<circle cx="${x(12)}" cy="${T + 1.5 * H}" r="4" class="inl"/><circle cx="${x(12)}" cy="${T + 3.5 * H}" r="4" class="inl"/>`;
    for (let f = 1; f <= FR; f++) o += `<line x1="${L + f * W}" x2="${L + f * W}" y1="${T}" y2="${T + 5 * H}" class="fr"/>`;
    o += `<line x1="${L}" x2="${L}" y1="${T - 1}" y2="${T + 5 * H + 1}" class="nut"/>`;
    S.forEach((s, i) => { o += `<line x1="${L}" x2="${L + FR * W}" y1="${y(s)}" y2="${y(s)}" class="st" stroke-width="${0.6 + i * 0.25}"/><text x="9" y="${y(s) + 4}">${s}</text>`; });
    for (const f of [3, 5, 7, 9, 12]) o += `<text x="${x(f)}" y="${T + 5 * H + 16}">${f}</text>`;
    const s2 = g.s === "E" ? ["A", "D"] : ["D", "G"];
    const notes = [[g.s, g.f, true], [s2[0], g.f + 2]];
    if (three) notes.push([s2[1], g.f + 2]);
    for (const [s, f, root] of notes) {
      o += f === 0 ? `<circle cx="${L - 1}" cy="${y(s)}" r="5" class="offen"/>` : `<circle cx="${x(f)}" cy="${y(s)}" r="6" class="${root ? "rt" : "dt"}"/>`;
    }
    return o + "</svg>";
  }
  function words(g, three) {
    const s2 = g.s === "E" ? ["A", "D"] : ["D", "G"];
    const root = g.f === 0 ? `${g.s}-Saite leer anschlagen` : `Zeigefinger: ${g.s}-Saite, ${g.f}. Bund`;
    const f2 = g.f + 2;
    const rest = g.f === 0
      ? `Zeige- und Mittelfinger: ${s2[0]}${three ? " und " + s2[1] : ""}-Saite, 2. Bund`
      : `Ringfinger: ${s2[0]}-Saite, ${f2}. Bund${three ? `<br>Kleiner Finger: ${s2[1]}-Saite, ${f2}. Bund` : ""}`;
    return `${root} <span class="grundton">(Grundton)</span><br>${rest}`;
  }
  const lage = (g) => (g.f === 0 ? "leer" : g.f + ". Bund");

  function run() {
    const used = [], three = $("shape").value === "3", openOk = $("open").checked;
    const parts = $("inp").value.split("\n").map((l) => {
      if (isChordLine(l)) { const marks = []; return { html: convLine(l, used, marks), marks }; }
      return { html: inline(l, used) };
    });
    try { localStorage.setItem(KEY, $("inp").value); } catch (e) {}
    const order = [...new Set(used)];
    if (!order.length) {
      $("out").innerHTML = parts.map((x) => x.html).join("\n");
      $("list").innerHTML = "<p>Noch keine Akkorde gefunden.</p>";
      $("flow").innerHTML = ""; $("sum").textContent = "";
      return;
    }
    const { res, maxJ } = optimise(used, openOk);
    const code = (i) => { const g = res[used[i]].best; return g.s + "·" + g.f; };
    const cls = (i) => (res[used[i]].best.s === "E" ? "gE" : "gA");
    $("out").innerHTML = parts.map((x) => {
      const h = x.html.replace(/<b data-i="(\d+)">([^<]*)<\/b>(\])?/g, (m, i, n, br) => (x.marks ? m : `<b>${n}</b> <i class="${cls(+i)}">${code(+i)}</i>${br || ""}`));
      if (!x.marks) return h;
      let line = "", hl = "";
      for (const [col, i] of x.marks) {
        const c = code(i), at = Math.max(col, line.length ? line.length + 1 : 0);
        hl += " ".repeat(at - line.length) + `<i class="${cls(i)}">${c}</i>`;
        line += " ".repeat(at - line.length) + c;
      }
      return h + "\n" + hl;
    }).join("\n");
    $("sum").textContent = `${order.length} Power Chords, größter Sprung im Song: ${maxJ} ${maxJ === 1 ? "Bund" : "Bünde"}.`;
    const steps = used.filter((c, i) => c !== used[i - 1]).slice(0, 24);
    $("flow").innerHTML = steps.map((c) => { const g = res[c].best; return `<li><b>${c}</b><span>${g.s}-Saite</span><span>${lage(g)}</span></li>`; }).join("");
    const big = (g) => `<div class="gross"><span>${g.s}-Saite</span><strong>${lage(g)}</strong></div>`;
    const grip = (g) => `${big(g)}${neck(g, three)}<p class="wie">${words(g, three)}</p>`;
    $("list").innerHTML = order.map((c) => {
      const { best, alts } = res[c];
      return `<div class="griff"><h3>${c}</h3>${grip(best)}${alts.length ? `<details><summary>Andere Lage</summary>${alts.map(grip).join("")}</details>` : ""}</div>`;
    }).join("");
  }

  try { const s = localStorage.getItem(KEY); if (s) $("inp").value = s; } catch (e) {}
  let t;
  $("inp").addEventListener("input", () => { clearTimeout(t); t = setTimeout(run, 300); });
  $("shape").addEventListener("change", run);
  $("open").addEventListener("change", run);
  $("clear").addEventListener("click", () => { $("inp").value = ""; run(); $("inp").focus(); });
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("out").textContent); $("copy").textContent = "Kopiert ✓"; } catch (e) { $("copy").textContent = "Geht nicht"; }
    setTimeout(() => ($("copy").textContent = "Ergebnis kopieren"), 1600);
  });
  run();
}
