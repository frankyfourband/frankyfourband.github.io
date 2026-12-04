function embedUrl(href) {
  const s = String(href ?? "");
  const sp = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]+)/.exec(s);
  if (sp) return `https://open.spotify.com/embed/track/${sp[1]}`;
  if (/^https:\/\/music\.apple\.com\/[a-z]{2}\/(album|song)\//.test(s)) return s.replace("https://music.apple.com/", "https://embed.music.apple.com/");
  return null;
}

if (typeof module !== "undefined") {
  module.exports = { embedUrl };
} else {
  const knoepfe = [...document.querySelectorAll(".knoepfe a")].filter((a) => embedUrl(a.href));
  const schliessen = () => {
    document.querySelectorAll(".player").forEach((p) => p.remove());
    knoepfe.forEach((a) => a.setAttribute("aria-expanded", "false"));
  };
  for (const a of knoepfe) {
    a.setAttribute("aria-expanded", "false");
    a.addEventListener("click", (e) => {
      e.preventDefault();
      const offen = a.getAttribute("aria-expanded") === "true";
      schliessen(); // nie mehr als ein Player; Entfernen stoppt die Wiedergabe
      if (offen) return;
      const li = a.closest("li");
      const name = a.textContent.trim();
      const p = document.createElement("div");
      p.className = "player";
      const f = document.createElement("iframe");
      f.src = embedUrl(a.href);
      f.title = `${name}-Player: ${li.querySelector(".song strong").textContent}`;
      f.height = a.href.includes("spotify") ? "152" : "175";
      f.width = "100%";
      f.allow = "autoplay; encrypted-media; fullscreen; clipboard-write; picture-in-picture";
      const link = document.createElement("a");
      link.href = a.href;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = `↗ In ${name} öffnen`;
      p.append(f, link);
      a.closest(".knoepfe").after(p);
      // unten in der Liste (oder im Ideen-Kasten) läge der Player sonst außer Sicht
      p.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      a.setAttribute("aria-expanded", "true");
    });
  }
}
