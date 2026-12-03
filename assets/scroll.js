// Intro: --p läuft beim Scrollen von 0 bis 1 (Logo schrumpft per CSS), ab 0,6 erscheint die Leiste.
const root = document.documentElement;
const fortschritt = () => {
  const p = Math.min(window.scrollY / window.innerHeight, 1);
  root.style.setProperty("--p", p.toFixed(3));
  root.classList.toggle("gescrollt", p > 0.6);
};
window.addEventListener("scroll", fortschritt, { passive: true });
window.addEventListener("resize", fortschritt);
fortschritt();

// Abschnitte gleiten einmal ein, wenn sie ins Bild kommen.
const io = new IntersectionObserver((eintraege) => {
  for (const e of eintraege) if (e.isIntersecting) { e.target.classList.add("da"); io.unobserve(e.target); }
}, { rootMargin: "0px 0px -10% 0px" });
document.querySelectorAll(".abschnitt").forEach((el) => io.observe(el));
