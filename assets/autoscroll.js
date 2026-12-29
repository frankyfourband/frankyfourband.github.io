// Autoscroller für /chords/ und /baukasten/: Tempo in px/s (5–100), auf dem Gerät gemerkt; Bildschirm bleibt an.
function autoscroll({ los, langsamer, schneller, tempo, merk, hol, zeichen = ["▶ Scrollen", "❚❚ Stopp"] }) {
  let v = Math.min(100, Math.max(5, +hol("pc-tempo") || 20)), an = false, last = null, acc = 0, lock = null;
  const zeigTempo = () => { tempo.textContent = v; merk("pc-tempo", v); };
  const stop = () => { an = false; los.textContent = zeichen[0]; los.setAttribute("aria-pressed", "false"); lock?.release().catch(() => {}); lock = null; };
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
  los.addEventListener("click", () => {
    if (an) return stop();
    an = true; last = null; acc = 0; los.textContent = zeichen[1]; los.setAttribute("aria-pressed", "true");
    navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    requestAnimationFrame(step);
  });
  langsamer.addEventListener("click", () => { v = Math.max(5, v - 5); zeigTempo(); });
  schneller.addEventListener("click", () => { v = Math.min(100, v + 5); zeigTempo(); });
  zeigTempo();
  return { stop: () => an && stop() };
}
