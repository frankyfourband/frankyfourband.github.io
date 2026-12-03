// shortcut: Termin gilt in der Ortszeit des Browsers (Band sitzt in Bonn), bei Zuschauern in anderen Zeitzonen auf Europe/Berlin umstellen.
function parseProbe(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(String(s ?? "").trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  return date.getMonth() === mo - 1 && date.getDate() === d && date.getHours() === h && date.getMinutes() === mi ? date : null;
}

function rest(ms) {
  if (!(ms > 0)) return null;
  const s = Math.floor(ms / 1000);
  return { t: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}

if (typeof module !== "undefined") {
  module.exports = { parseProbe, rest };
} else {
  const el = document.getElementById("probe");
  const datum = document.getElementById("probe-datum");
  const cd = document.getElementById("countdown");
  const ziel = parseProbe(el && el.dataset.probe);
  const kalender = document.getElementById("probe-kalender");
  const vorbei = () => { datum.textContent = "Wird noch festgelegt."; cd.hidden = true; kalender.hidden = true; };
  if (!ziel || ziel <= new Date()) {
    vorbei();
  } else {
    const wt = ziel.toLocaleDateString("de-DE", { weekday: "long" });
    const tag = ziel.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
    const zeit = ziel.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    datum.textContent = `${wt}, ${tag} · ${zeit} Uhr`;
    const zwei = (n) => String(n).padStart(2, "0");
    const tick = () => {
      const r = rest(ziel - new Date());
      if (!r) { clearInterval(timer); return vorbei(); }
      for (const k of ["t", "h", "m", "s"]) cd.querySelector(`[data-k="${k}"]`).textContent = zwei(r[k]);
    };
    const timer = setInterval(tick, 1000);
    tick();
  }
}
