// Song-Baukasten: Oberfläche. Logik in baukasten-logik.js (window.BK), Bünde aus powerchords.js, Griffe aus akkorde.js.
{
  const { laengen, teilHalb, zieheEl, zieheZeile, zieheTeil, teilenOk, teilNotiz, transponiere, N, vorschlaege, verschiebe, ablauf, lagen, imSong, neuerSong, teilNeu, teilVerweis, teil, teilName, teilTon, zeile, notiz, el, verlauf, pruefe, kodiere, dekodiere, zerlege } = window.BK;
  const $ = (id) => document.getElementById(id);
  const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const merk = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (x) { return false; } };
  const hol = (k) => { try { return localStorage.getItem(k); } catch (x) { return null; } };
  const KEY = "bk:songs";
  const VORLAGEN = ["Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Solo", "Outro", "Interlude"];
  const bruch = (w) => (Number.isInteger(w * 2) ? `${Math.floor(w) || ""}${w % 1 ? "½" : ""}` : `≈${w.toFixed(1).replace(".", ",")}`);
  const NOTIZEN = ["Muted", "Picking", "Stop", "Palm"];
  const MAL = /^\d+x$/i; // Wiederholungen: eine Taste „×“, Zahl über Auswahl
  const ZU = '<button type="button" class="bk-zu" data-tu="zu" aria-label="Schließen">✕</button>';
  const tonName = (t) => t.r + (t.moll ? "m" : "");

  // Zustand
  const lade = () => {
    let roh = [];
    try { roh = JSON.parse(hol(KEY) || "[]"); } catch (x) { merk("bk:verworfen", hol(KEY) || ""); }
    if (!Array.isArray(roh)) roh = [];
    const ok = roh.map((x) => { try { return pruefe(x); } catch (y) { return null; } });
    const weg = roh.filter((_, i) => !ok[i]);
    if (weg.length) merk("bk:verworfen", JSON.stringify(weg)); // nicht lesbare Songs bleiben gesichert
    return ok.filter(Boolean);
  };
  let songs = lade();
  const speicherOk = merk("bk:test", "1");
  let song = null, fremd = false, ansicht = "liste";
  let modus = ["EA", "E", "A", "D"].includes(hol("pc-modus")) ? hol("pc-modus") : "EA";
  let art = hol("bk-art") === "a" ? "a" : "p";
  let aus = hol("bk-aus") !== "nein"; // Wiederholungen ausschreiben oder nur als Hinweis
  let ruhe = false; // nichts ausgewählt, Werkzeugleiste ausgeblendet
  let ort = null, sel = null, zuletzt = null, dlg = null, gezeigt = null;
  const zu = new WeakSet(); // eingeklappte Vorkommen (Einträge in song.ablauf)
  const geloescht = (() => { // [{s, i}] zum Zurückholen an alter Stelle; bleibt über Neuladen erhalten
    try { return JSON.parse(hol("bk:geloescht") || "[]").map((g) => { try { return { s: pruefe(g.s), i: +g.i || 0 }; } catch (x) { return null; } }).filter((g) => g?.s); } catch (x) { return []; }
  })();
  const merkGeloescht = () => { geloescht.splice(0, Math.max(0, geloescht.length - 5)); merk("bk:geloescht", JSON.stringify(geloescht)); };
  let v = verlauf();
  let db = null, laedt = false;

  const melde = (t) => { $("meldung").textContent = t; clearTimeout(melde.t); melde.t = setTimeout(() => ($("meldung").textContent = ""), 4000); };
  const speichere = () => { if (!fremd && !merk(KEY, JSON.stringify(songs))) melde("Speichern ging nicht – Speicher voll oder gesperrt."); };
  const ladeGriffe = () => {
    if (db || laedt) return;
    laedt = true;
    fetch("/assets/griffe.json").then((x) => x.json()).then((d) => { db = d; zeichne(); }).catch(() => melde("Griffbilder konnten nicht geladen werden.")); // laedt bleibt true: kein Neuversuch bei jedem Klick
  };
  // jede Änderung: Stand merken, ändern, speichern, neu zeichnen
  const aendere = (f) => {
    const vorher = JSON.stringify(song);
    zuletzt = null; // Indizes stimmen nach Umbauten nicht mehr; setze() setzt es neu
    f();
    if (JSON.stringify(song) !== vorher) { v.merke(vorher); speichere(); } // ↶ soll nie „nichts“ tun
    zeichne();
  };
  const ersetzeSong = (s) => { const i = songs.findIndex((x) => x.id === song.id); song = s; if (i >= 0) songs[i] = s; ort = null; sel = null; zuletzt = null; speichere(); zeichne(); };
  const voll = (x, alt) => { if (x !== false) return x; melde("Grenze erreicht – hier passt nichts mehr hinein."); return alt; };

  const tonBei = (pos) => (song.ablauf[pos] ? ablauf(song)[pos].ton : song.ton);
  const ortOk = () => {
    const a = ablauf(song);
    if (!a.length) return (ort = null);
    if (!ort || !a[ort.pos]) { const zs = a[a.length - 1].zeilen; ort = { pos: a.length - 1, z: zs.length - 1, i: zs.length ? zs[zs.length - 1].el.length : 0 }; } // Vorgabe: ans Ende
    const zs = a[ort.pos].zeilen;
    if (!zs.length) return (ort = { pos: ort.pos, z: -1, i: 0 });
    ort.z = Math.min(Math.max(0, ort.z), zs.length - 1);
    ort.i = Math.min(Math.max(0, ort.i), zs[ort.z].el.length);
    return ort;
  };

  let lagenK = "", lagenR = null;
  const lagenC = () => { const k = modus + JSON.stringify(song.teile) + JSON.stringify(song.ablauf); if (k !== lagenK) { lagenK = k; lagenR = lagen(song, modus); } return lagenR; };

  // Blatt
  function blatt(nurBearbeiten) {
    const res = lagenC();
    const pc = (r) => { const g = res[r]; return `<b class="${g.s === "A" ? "gA" : "gE"}">${e(r)} ${g.f}</b>`; };
    const zeig = (x) => (x.pause ? `<span class="bk-pause">Pause</span>` : x.p ? pc(x.p) : `<span class="bk-a">${e(x.a)}</span>`);
    // Wiederholungen ausgeschrieben (2x → zweimal, mit 1/2 und 2/2); beim Bearbeiten sind die Kopien blass und nicht antippbar
    const mal = (liste) => !aus ? 1 : Math.min(+(liste.find((x) => MAL.test(x)) || "1x").slice(0, -1), 16);
    const noten = (liste, k, n) => liste.map((x) => { const w = MAL.test(x) && n > 1 ? `${k}/${n}` : x; return `<span class="bk-n${MAL.test(x) ? " mal" : ""}${x === "½" ? " halb" : ""}" ${x === "½" ? `title="Zeile hat nur die halbe Taktzahl"` : ""}>${e(w)}</span>`; }).join("");
    // Takt-Raster: blasse Taktstriche, jeder Akkord so breit wie seine Länge; ½-Zeilen sind halb so breit
    const raster = (z, zellen, frei = "", ende = "") => {
      const L = laengen(z, song.takte), sp = (x) => Math.round(x * L.k), t = L.l.reduce((a, b) => a + b, 0) + L.frei;
      const titel = L.aus === "zuviel" ? `Mehr als ${L.T} Takte` : L.aus === "unklar" ? `${z.el.length} Akkorde in ${L.T} Takten – Länge festlegen` : "";
      let pos = 0; // Taktposition, für Taktstriche
      const eins = (l, h, x) => { const c = `<div class="bk-c${x}${Math.abs(pos - Math.round(pos)) < 1e-6 ? " takt" : ""}${!x && l > 1 + 1e-6 ? " lang" : ""}" data-sp="${sp(l)}" data-h="${l * 2}" data-t="${Math.max(1, Math.round(l))}">${h}</div>`; pos += l; return c; };
      // Akkord über mehrere Takte: eine Zelle, der Block wird auf die ganze Länge gestreckt
      const zelle = (l, h, x = "") => eins(l, h.replace("\u0001", ""), x);
      return `<div class="bk-e"><div class="bk-takte${L.aus === "ok" ? "" : " " + L.aus}" data-n="${sp(t)}" data-k="${L.k}"${titel ? ` title="${titel}"` : ""}>${zellen.map((h, i) => zelle(L.l[i], h)).join("")}${L.frei ? zelle(L.frei, frei, " frei") : ""}</div>${L.frei ? "" : ende}</div>`;
    };
    const teile = ablauf(song).map((t) => {
      const nT = mal(t.notiz), bearbeiten = nurBearbeiten;
      const tn = " " + noten(t.notiz, 1, 1); // Überschrift zeigt „2x“, die Zeilen stehen darunter mehrfach
      const offen = !zu.has(song.ablauf[t.pos]);
      const kopf = `${e(t.name)}${t.halb ? ' <span class="bk-n mal">½</span>' : ""}${tn}${t.tonZeigen ? ` <span class="bk-ton">Tonart ${e(tonName(t.ton))}</span>` : ""}${t.ref ? ' <span class="bk-wdh">wie oben</span>' : ""}${offen ? "" : ` <span class="bk-wdh">${t.zeilen.length} Zeilen</span>`}`;
      const klapp = `<button type="button" class="bk-klapp" data-klapp="${t.pos}" aria-expanded="${offen}" aria-label="${offen ? "Einklappen" : "Ausklappen"}">${offen ? "▾" : "▸"}</button>`;
      const h = `<h2>${klapp}${bearbeiten ? `<button type="button" class="bk-h${sel?.typ === "teil" && sel.pos === t.pos ? " sel" : ""}" data-teil="${t.pos}">${kopf}</button>` : `<span class="bk-hk">${kopf}</span>`}</h2>`;
      // Notizen am Teil (Muted, Picking …) bei jeder Zeile gespiegelt, blass; Wiederholungen nicht
      const sp = t.notiz.filter((x) => !MAL.test(x)).map((x) => `<span class="bk-n spiegel" title="vom Teil">${e(x)}</span>`).join("");
      const mitNotiz = !!sp || t.zeilen.some((z) => z.notiz.length);
      // Wiederholung (geist): beim Bearbeiten blass und nicht antippbar, beim Spielen normal
      const zeilenVon = (geist) => t.zeilen.map((z, zi) => {
        const n = noten(z.notiz, 1, 1) + sp;
        let inhalt;
        if (bearbeiten && !geist) {
          const hier = (i) => !ruhe && ort && ort.pos === t.pos && ort.z === zi && ort.i === i && !sel;
          const luecke = (i) => `<button type="button" class="bk-l${hier(i) ? " an" : ""}" data-pos="${t.pos}" data-z="${zi}" data-i="${i}" aria-label="Hier einfügen"></button>`;
          const ist = (i) => sel?.typ === "el" && sel.pos === t.pos && sel.z === zi && sel.i === i;
          inhalt = raster(z, z.el.map((x, i) => `${luecke(i)}<button type="button" class="bk-el${ist(i) ? " sel" : ""}" data-pos="${t.pos}" data-z="${zi}" data-i="${i}">${zeig(x)}</button>${ist(i) ? '\u0001<span class="bk-dehn" aria-hidden="true" title="Ziehen: Länge ändern"></span>' : ""}`), luecke(z.el.length), luecke(z.el.length));
          const zs = sel?.typ === "zeile" && sel.pos === t.pos && sel.z === zi ? " sel" : "";
          const m = mal(z.notiz), kopien = Array.from({ length: m - 1 }, (_, k) => `<div class="bk-z geist" aria-hidden="true"><div class="bk-nn">${noten(z.notiz, k + 2, m)}${sp}</div>${raster(z, z.el.map(zeig))}</div>`).join("");
          return `<div class="bk-z${zs}" data-pos="${t.pos}" data-z="${zi}"><button type="button" class="bk-rand" data-pos="${t.pos}" data-z="${zi}" aria-label="Zeile ${zi + 1} auswählen">${m > 1 ? noten(z.notiz, 1, m) + sp : n || "⋮"}</button>${inhalt}</div>${kopien}`;
        }
        if (!z.el.length && !z.notiz.length) return "";
        inhalt = raster(z, z.el.map((x) => (x.a && !bearbeiten ? `<button type="button" class="akk bk-a" data-a="${e(x.a)}">${e(x.a)}</button>` : zeig(x))));
        const m = mal(z.notiz);
        return Array.from({ length: m }, (_, k) => `<div class="bk-z${bearbeiten ? " geist" : ""}"><div class="bk-nn">${noten(z.notiz, k + 1, m)}${sp}</div>${inhalt}</div>`).join("");
      }).join("");
      const wdh = Array.from({ length: nT - 1 }, (_, k) => `<div class="bk-rep${bearbeiten ? " geist" : ""}"${bearbeiten ? ' aria-hidden="true"' : ""}><span class="bk-rep-lab">${k + 2}/${nT}</span>${zeilenVon(true)}</div>`).join("");
      const zeilen = !offen ? "" : zeilenVon(false) + wdh;
      return `<section class="bk-teil${t.ref ? " ref" : ""}${mitNotiz || nT > 1 ? " mit-notiz" : ""}" data-pos="${t.pos}">${h}${zeilen}</section>`;
    }).join("");
    return teile || `<p class="bk-leer">${nurBearbeiten ? "Noch leer. Mit „+ Teil“ anfangen." : "Noch keine Teile."}</p>`;
  }

  // Tastenleiste (Bearbeiten)
  function tasten() {
    const t = tonBei(ort?.pos ?? 0), vo = vorschlaege(t);
    const k = (attr, inhalt, cls = "") => `<button type="button" class="bk-t ${cls}" ${attr}>${inhalt}</button>`;
    const ik = (tu, icon, wort, label, cls = "") => k(`data-tu="${tu}" aria-label="${label}" title="${label}"`, `<span class="bk-ic">${icon}</span>${wort ? `<small>${wort}</small>` : ""}`, cls);
    const tipp = !hol("bk-tipp2") && song.ablauf.length && !sel ? `<p class="bk-hinweis bk-tipp"><span><b>⋮</b> = Zeile · <b>Überschrift</b> = Teil · <b>lange drücken</b> = ziehen, Überschrift umbenennen</span> ${k('data-tu="tippweg" aria-label="Tipp schließen"', "✕")}</p>` : "";
    // unten immer dieselbe Reihe: ↶ ↷, dann die Aktionen, ganz rechts unter dem Daumen immer Löschen (wie ⌫)
    const unten = (...x) => `<div class="bk-reihe bk-akt">${ik("zurueck", "↶", "zurück", "Rückgängig")}${ik("vor", "↷", "vor", "Wiederholen")}${x.join("")}</div>`;
    const weg = (tu) => ik(tu, "⌫", "", "Löschen", "weg2"); // überall gleich und ganz rechts; Auswahl beenden: daneben tippen
    const notizen = (attr, liste, an, eigen, vorn = "") => `<div class="bk-band">${(() => { const m = an.find((x) => MAL.test(x)); return k(`data-mal="${attr === "data-notiz" ? "zeile" : "teil"}" aria-pressed="${!!m}" aria-label="Wiederholen: wie oft?"`, m ? e(m) : "× Wdh.", "bk-nk"); })()}${vorn}${[...new Set([...(attr === "data-notiz" ? ["½"] : []), ...NOTIZEN, ...liste])].filter((x) => !MAL.test(x)).map((x) => k(`${attr}="${e(x)}" aria-pressed="${an.includes(x)}"`, e(x), "bk-nk" + (/^\d+x$/i.test(x) ? " mal" : ""))).join("")}${k(`data-tu="${eigen}"`, "✎ Eigene", "leer")}</div>`;
    if (sel?.typ === "zeile") {
      const z = song.teile[song.ablauf[sel.pos].teil].zeilen[sel.z];
      return `<div class="bk-kontext"><p class="bk-lab">Notiz für diese Zeile</p>${notizen("data-notiz", z.notiz, z.notiz, "notizeigen")}</div>
        ${unten(ik("zdup", "⧉", "Dupli&shy;zieren", "Zeile duplizieren"), ik("zhoch", "▲", "hoch", "Zeile hoch"), ik("zrunter", "▼", "runter", "Zeile runter"), weg("zweg"))}`; // nur ihre Leiste, damit sie nicht das Blatt verdeckt
    }
    if (sel?.typ === "teil") {
      const x = song.ablauf[sel.pos], d = song.teile[x.teil], a = ablauf(song)[sel.pos];
      const tt = d.ton || song.ton, mal = song.ablauf.filter((y) => y.teil === x.teil).length;
      const verkn = a.ref || a.halb ? `<p class="bk-hinweis klein">🔗 Verknüpft – gilt für jedes „${e(d.name)}“ ${k('data-tu="teigen"', "✂ Eigenständig")}</p>` : mal > 1 ? `<p class="bk-hinweis klein">🔗 Kommt ${mal}× vor – Änderungen gelten überall</p>` : "";
      return `<div class="bk-kontext">${verkn}
        <div class="bk-reihe bk-feld"><span class="bk-lab">Name</span>${k('data-tu="tname"', `✎ ${e(d.name)} ▾`)}</div>
        <div class="bk-reihe bk-feld"><span class="bk-lab">Tonart</span>${k('data-tu="trrunter" aria-label="Halbton tiefer, Akkorde mit"', "−")}<b class="bk-tw">${e(tonName(tt))}</b>${k('data-tu="trhoch" aria-label="Halbton höher, Akkorde mit"', "+")}${k('data-tu="tmoll"', tt.moll ? "→ Dur" : "→ Moll")}</div>
        <p class="bk-lab">− / + verschiebt die Akkorde mit · Dur/Moll ändert nur die Vorschläge</p>
        <p class="bk-lab">Notiz für dieses Vorkommen</p>${notizen("data-tnotiz", a.notiz, a.notiz, "tnotizeigen", x.halb || song.ablauf.some((y, i) => i !== sel.pos && y.teil === x.teil && !y.halb) ? k(`data-tu="thalb" aria-pressed="${!!x.halb}" aria-label="Nur erste Hälfte" title="Nur erste Hälfte"`, "½", "bk-nk") : "")}</div>
        ${unten(ik("tdup", "⧉", "Dupli&shy;zieren", "Teil duplizieren"), ik("thoch", "▲", "hoch", "Teil hoch"), ik("trunter", "▼", "runter", "Teil runter"), weg("tweg"))}`;
    }
    const hier = ort && ablauf(song)[ort.pos];
    const hinweis = hier && (hier.ref || hier.halb) && !sel ? `<p class="bk-hinweis klein">🔗 Verknüpft mit „${e(hier.name)}“ ${k('data-tu="orteigen"', "✂ Eigenständig")}</p>` : "";
    const pause = k('data-tu="pause" aria-label="Pause einfügen" title="Pause"', '<svg class="bk-svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 9l6 6M22 9l-6 6" fill="none"/></svg><small>Pause</small>', "bk-pz");
    const mehr = imSong(song).filter((a) => !vo.akkorde.includes(a)), eigen = k('data-tu="akeigen"', "✎ Eigener", "leer");
    const band = art === "p"
      ? `<p class="bk-lab">In ${e(tonName(t))}</p><div class="bk-band sieben">${vo.toene.map((r, i) => k(`data-p="${r}"`, e(r), i < 7 ? "leiter" : "aus")).join("")}${pause}</div>`
      : `<p class="bk-lab">Passt zu ${e(tonName(t))}</p><div class="bk-band">${vo.akkorde.map((a) => k(`data-a="${e(a)}"`, e(a), "ak")).join("")}${pause}${mehr.length ? "" : eigen}</div>
         ${mehr.length ? `<p class="bk-lab">Schon im Song</p><div class="bk-band">${mehr.map((a) => k(`data-a="${e(a)}"`, e(a), "ak")).join("")}${eigen}</div>` : ""}`;
    const laenge = sel?.typ !== "el" ? "" : (() => {
      const z = song.teile[song.ablauf[sel.pos].teil].zeilen[sel.z], x = z.el[sel.i], L = laengen(z, song.takte);
      if (!x) return "";
      const auto = k(`data-laenge="auto" aria-pressed="${!x.t}" aria-label="Länge automatisch"`, `Auto${x.t ? "" : ` · ${bruch(L.l[sel.i])}`}`, "bk-nk");
      return `<p class="bk-lab">Länge in Takten · rechten Rand ziehen</p><div class="bk-band">${auto}${[0.5, 1, 2, 3, 4].filter((w) => w <= Math.max(L.T, 1)).map((w) => k(`data-laenge="${w}" aria-pressed="${x.t === w}"`, bruch(w), "bk-nk")).join("")}</div>`;
    })();
    return `${sel?.typ === "el" ? '<p class="bk-lab">Ersetzen durch …</p>' : ""}${hinweis}${tipp}
      <div class="bk-reihe bk-art">${k(`data-art="p" aria-pressed="${art === "p"}"`, "Power")}${k(`data-art="a" aria-pressed="${art === "a"}"`, "Akkord")}</div>
      ${band}
      ${laenge}
      ${sel?.typ === "el" ? unten(ik("edup", "⧉", "Dupli&shy;zieren", "Akkord duplizieren"), ik("links", "◀", "links", "Nach links"), ik("rechts", "▶", "rechts", "Nach rechts"), weg("weg")) : `<div class="bk-reihe bk-akt">${ik("zurueck", "↶", "zurück", "Rückgängig")}${ik("vor", "↷", "vor", "Wiederholen")}${ik("zwie", "⧉", "Dupli&shy;zieren", "Zeile duplizieren")}${ik("teil", "＋", "Teil", "Teil hinzufügen")}${ik("zneu", "↵", "Zeile", "Neue Zeile", "hi")}${ik("loesch", "⌫", "", "Löschen", "weg2")}</div>`}
      <p class="bk-kbd">Tasten: a–h Ton · # erhöht · m Moll · Enter Zeile · ←→ Marke · Alt+←→ verschieben · Entf löschen · Strg+Z</p>`;
  }

  // Dialoge
  let dlgGebaut = null, dlgVon = null, dlgY = 0;
  function zeigeDlg() {
    $("dlg").hidden = !dlg;
    if (dlg === dlgGebaut) return;
    if (!dlg && dlgGebaut) { // zu: Tastatur weg, Fokus zurück, Seite bleibt, wo sie war
      dlgGebaut = null;
      if ($("dlg").contains(document.activeElement)) document.activeElement.blur();
      const y = dlgY, hin = () => scrollTo({ top: y, behavior: "instant" });
      hin(); requestAnimationFrame(hin); setTimeout(() => { hin(); sichtbar(); }, 350); // nach dem Einfahren der Handy-Tastatur; neuer Teil wird so trotzdem gezeigt
      return fokus(dlgVon);
    }
    if (!dlgGebaut) { dlgVon = fokusKey(); dlgY = scrollY; }
    dlgGebaut = dlg;
    if (!dlg) return;
    if (dlg.typ === "eingabe") {
      $("dlg").innerHTML = ZU + `<form class="bk-form" data-form="eingabe"><label class="label" for="eingabe">${e(dlg.label)}</label>
        <input id="eingabe" maxlength="${dlg.max || 24}" value="${e(dlg.wert || "")}" autocomplete="off">
        <p class="bk-fehler" id="eingabefehler"></p>
        <div class="bk-reihe"><button type="submit" class="bk-t hi">OK</button><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></form>`;
      $("eingabe").focus({ preventScroll: true });
    } else if (dlg.typ === "song") {
      const s = dlg.s || { titel: "", ton: { r: "C", moll: false }, takte: 4 };
      $("dlg").innerHTML = ZU + `<form class="bk-form" data-form="song"><label class="label" for="ftitel">Titel</label><input id="ftitel" maxlength="120" value="${e(s.titel)}" required>
        <label class="label" for="fton">Tonart</label><div class="bk-reihe"><select id="fton">${N.map((r) => `<option${r === s.ton.r ? " selected" : ""}>${r}</option>`).join("")}</select>
        <select id="fmoll" aria-label="Dur oder Moll"><option value="0">Dur</option><option value="1"${s.ton.moll ? " selected" : ""}>Moll</option></select></div>
        ${dlg.s ? `<label class="label" for="ftakte">Takte pro Zeile</label><input id="ftakte" type="number" min="1" max="16" value="${s.takte}">` : ""}
        <div class="bk-reihe"><button type="submit" class="bk-t hi">OK</button><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></form>`;
      $("ftitel").focus({ preventScroll: true });
    } else if (dlg.typ === "teil") {
      const ids = [...new Set(song.ablauf.map((x) => x.teil))];
      $("dlg").innerHTML = ZU + `<div class="bk-form"><p class="label">Schon im Song · wird verknüpft</p>
        <div class="bk-band wrap">${ids.map((id) => `<button type="button" class="bk-t" data-verweis="${id}">${e(song.teile[id].name)}<small>${song.teile[id].zeilen.length} Zeilen</small></button>`).join("") || '<span class="bk-lab">noch keine</span>'}</div>
        <p class="label">Neuer Teil</p><div class="bk-band wrap">${VORLAGEN.map((n) => `<button type="button" class="bk-t" data-neu="${n}">${n}</button>`).join("")}<button type="button" class="bk-t leer" data-tu="teileigen">✎ Eigener</button></div>
        <div class="bk-reihe"><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></div>`;
    } else if (dlg.typ === "mal") {
      const alt = malListe(dlg.ziel).find((x) => MAL.test(x));
      $("dlg").innerHTML = ZU + `<div class="bk-form"><p class="label">Wie oft?</p>
        <div class="bk-band wrap">${["2x", "3x", "4x", "5x", "6x", "8x"].map((n) => `<button type="button" class="bk-t" data-malwahl="${n}" aria-pressed="${n === alt}">${n}</button>`).join("")}<button type="button" class="bk-t leer" data-tu="maleigen">✎ Eigene</button>${alt ? '<button type="button" class="bk-t" data-malwahl="">Keine</button>' : ""}</div></div>`;
    } else if (dlg.typ === "name") {
      const alt = song.teile[song.ablauf[dlg.pos].teil].name;
      $("dlg").innerHTML = ZU + `<div class="bk-form"><p class="label">„${e(alt)}“ umbenennen</p>
        <div class="bk-band wrap">${VORLAGEN.map((n) => `<button type="button" class="bk-t" data-umbenenne="${n}" aria-pressed="${n === alt}">${n}</button>`).join("")}<button type="button" class="bk-t leer" data-tu="nameeigen">✎ Eigener</button></div>
        <div class="bk-reihe"><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></div>`;
    } else if (dlg.typ === "ersetzen") {
      $("dlg").innerHTML = ZU + `<div class="bk-form"><p class="label">„${e(song.titel)}“ gibt es schon auf diesem Gerät</p>
        <div class="bk-reihe"><button type="button" class="bk-t hi" data-tu="ersetzen">Ersetzen</button><button type="button" class="bk-t" data-tu="kopie">Als Kopie</button><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></div>`;
    } else if (dlg.typ === "link") {
      $("dlg").innerHTML = ZU + `<div class="bk-form"><label class="label" for="link">Link zum Teilen – markieren und kopieren</label><input id="link" readonly value="${e(dlg.url)}"><div class="bk-reihe"><button type="button" class="bk-t" data-tu="zu">Fertig</button></div></div>`;
      $("link").select();
    }
  }
  const frage = (label, wert, ok, max) => { dlg = { typ: "eingabe", label, wert, ok, max }; zeigeDlg(); };

  // Fokus über Neuzeichnen retten (Tastatur, Screenreader)
  const fokusKey = () => {
    const a = document.activeElement;
    if (!a || !$("bk").contains(a) || a.tagName !== "BUTTON") return null;
    const d = a.dataset;
    for (const k of ["tu", "klapp", "p", "a", "art", "wdh", "laenge", "ansicht", "notiz", "tnotiz", "m", "teil", "oeffne"]) if (d[k] !== undefined) return `button[data-${k}="${CSS.escape(d[k])}"]`;
    if (d.pos !== undefined) return `button.${a.classList[0]}[data-pos="${d.pos}"][data-z="${d.z}"]${d.i !== undefined ? `[data-i="${d.i}"]` : ""}`;
    return a.id ? "#" + a.id : null;
  };
  const fokus = (k) => { const b = k && $("bk").querySelector(k); if (b && !b.closest("[hidden]")) b.focus({ preventScroll: true }); };

  // Markierung bzw. Schreibmarke nicht hinter der Leiste verschwinden lassen (Handy)
  const sichtbar = () => {
    if (ansicht !== "bearbeiten" || dlg) return;
    const r = $("blatt").querySelector(".sel, .bk-l.an")?.getBoundingClientRect(), unten = innerWidth >= 900 ? innerHeight : $("tasten").getBoundingClientRect().top;
    if (r && (r.bottom > unten || r.top < 60)) scrollBy({ top: r.top - unten / 2, behavior: "instant" }); // in die Mitte des freien Bereichs über der Leiste
  };

  // Zeichnen
  function zeichne() {
    const fk = fokusKey();
    if (ansicht !== "spielen") scroller.stop();
    $("liste").hidden = ansicht !== "liste";
    $("song").hidden = ansicht === "liste";
    $("scroller").hidden = ansicht !== "spielen";
    $("ohnespeicher").hidden = speicherOk;
    if (ansicht === "liste") {
      $("songs").innerHTML = songs.map((s, i) => `<li><button type="button" class="bk-oeffne" data-oeffne="${i}"><b>${e(s.titel)}</b><small>${e(tonName(s.ton))} · ${s.ablauf.length} Teile</small></button><button type="button" class="bk-k" data-loesche="${i}" aria-label="${e(s.titel)} löschen">✕</button></li>`).join("") || '<li class="bk-leer">Noch keine Songs.</li>';
      $("wieder").hidden = !geloescht.length;
      if (geloescht.length) $("wieder").firstElementChild.textContent = `↶ „${geloescht[geloescht.length - 1].s.titel}“ zurückholen`;
      $("zeige").hidden = true;
      zeigeDlg();
      if (!dlg && fk) fokus(fk);
      return;
    }
    const bearbeiten = ansicht === "bearbeiten";
    if (bearbeiten) ortOk();
    $("titel").innerHTML = `${e(song.titel)} <span class="bk-tonart" title="Tonart">${e(tonName(song.ton))}</span>`;
    $("info").textContent = `1 Zeile = ${song.takte} Takte${fremd ? " · per Link geöffnet" : ""}`;
    for (const b of $("tabs").querySelectorAll("[data-ansicht]")) b.hidden = b.dataset.ansicht === ansicht || (fremd && b.dataset.ansicht === "bearbeiten"); // nur der Wechsel zur anderen Ansicht
    $("tabs").querySelector('[data-tu="uebernehmen"]').hidden = !fremd;
    $("fremd").hidden = !fremd;
    $("tabs").querySelector('[data-tu="teilen"]').hidden = fremd;
    $("einst").hidden = !bearbeiten;
    $("sichern").hidden = !bearbeiten;
    $("tabs").querySelector('[data-ansicht="spielen"]').hidden ||= bearbeiten; // beim Bearbeiten ersetzt Speichern den Wechsel
    $("hell").hidden = bearbeiten;
    for (const b of $("modus").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.m === modus));
    for (const b of $("wdh").querySelectorAll("button")) b.setAttribute("aria-pressed", String((b.dataset.wdh === "ja") === aus));
    $("saiten").innerHTML = modus === "D" ? '<span class="gE">D</span>-Saite (Drop D) · Zahl = Bund' : modus === "E" ? '<span class="gE">E</span>-Saite · Zahl = Bund' : modus === "A" ? '<span class="gA">A</span>-Saite · Zahl = Bund' : '<span class="gE">E</span>-Saite <span class="gA">A</span>-Saite · Zahl = Bund';
    $("blatt").innerHTML = blatt(bearbeiten);
    for (const x of $("blatt").querySelectorAll(".bk-takte")) x.style.setProperty("--n", x.dataset.n);
    for (const x of $("blatt").querySelectorAll("[data-sp]")) { x.style.gridColumn = `span ${x.dataset.sp}`; x.style.setProperty("--t", x.dataset.t); x.style.setProperty("--sp", x.dataset.h); }
    for (const x of $("blatt").querySelectorAll(".bk-takte")) { // passt die Zeile nicht, wird nur sie dichter
      const e = x.parentElement, platz = e.getBoundingClientRect().right - parseFloat(getComputedStyle(e).paddingRight);
      if (x.getBoundingClientRect().right > platz + 1) x.classList.add("dicht");
    }
    if (!song.ablauf.length) ruhe = false;
    $("tasten").hidden = !bearbeiten || ruhe;
    $("bk").classList.toggle("bk-bearbeiten", bearbeiten);
    if (bearbeiten && !ruhe) {
      $("tasten").innerHTML = tasten();
      if (!dlgGebaut) sichtbar(); // bei offenem Fenster (Tastatur!) stimmt die Höhe nicht; nach dem Schließen
    }
    if (!bearbeiten && imSong(song).length) ladeGriffe();
    const zg = !bearbeiten && gezeigt && db;
    $("zeige").hidden = !zg;
    if (zg) $("zeige").innerHTML = karte(db, gezeigt, +hol("pc-griff:" + gezeigt) || 0) + '<button type="button" class="zu" aria-label="Griffbild schließen">✕</button>';
    zeigeDlg();
    if (!dlg && fk && !$("bk").contains(document.activeElement)) fokus(fk);
  }

  // Bearbeiten-Aktionen
  const setze = (wert) => { // Taste: ersetzt Markiertes oder fügt an der Marke ein
    if (!song.ablauf.length) { dlg = { typ: "teil" }; return zeichne(); }
    if (sel?.typ === "el") { const s = sel; aendere(() => el(song, s, "ersetzen", wert)); zuletzt = { ...s }; sel = null; return zeichne(); }
    ortOk();
    zu.delete(song.ablauf[ort.pos]);
    aendere(() => {
      if (ort.z < 0) ort = voll(zeile(song, { pos: ort.pos, z: -1 }, "neu"), ort);
      zuletzt = { ...ort };
      const o = el(song, ort, "einfuegen", wert);
      if (o) ort = o; else { zuletzt = null; if (wert.p || wert.pause || zerlege(wert.a)) voll(false); }
    });
  };
  const umEl = (f) => { // markiertes oder zuletzt gesetztes Element ändern (Tasten # und m)
    const o = sel?.typ === "el" ? sel : zuletzt;
    if (!o) return;
    const x = song.teile[song.ablauf[o.pos]?.teil]?.zeilen[o.z]?.el[o.i];
    const neu = x && f(x);
    if (neu) { const z = { pos: o.pos, z: o.z, i: o.i }; aendere(() => el(song, z, "ersetzen", neu)); if (o === zuletzt) zuletzt = z; }
  };
  const halbEnde = () => { // ½ zeigt nur die erste Hälfte: neue Zeilen wären unsichtbar
    const a = ort && ablauf(song)[ort.pos];
    if (!a?.halb) return false;
    melde("½ zeigt nur die erste Hälfte – für neue Zeilen erst „✂ Eigenständig“ tippen.");
    return true;
  };
  const hoch = (x) => {
    const r = x.p || zerlege(x.a)?.root;
    if (!r || r.length > 1 || r === "E" || r === "B") return null;
    return x.p ? { p: r + "#" } : { a: r + "#" + x.a.slice(1) };
  };
  const moll = (x) => (x.a && /^[A-G]#?m?$/.test(x.a) ? { a: x.a.endsWith("m") ? x.a.slice(0, -1) : x.a + "m" } : null);

  const TU = {
    neu: () => { dlg = { typ: "song" }; zeigeDlg(); },
    wieder: () => { const g = geloescht.pop(); merkGeloescht(); songs.splice(Math.min(g.i, songs.length), 0, g.s); speichere(); zeichne(); },
    zurliste: () => { if (history.state?.bk) return history.back(); zurListe(); }, // wie die Zurück-Taste
    zurueck: () => { const s = v.zurueck(song); if (s) ersetzeSong(s); },
    vor: () => { const s = v.vor(song); if (s) ersetzeSong(s); },
    kopf: () => { dlg = { typ: "song", s: song }; zeigeDlg(); },
    zu: () => { dlg = null; zeigeDlg(); },
    teil: () => { dlg = { typ: "teil" }; zeigeDlg(); },
    teileigen: () => frage("Name des Teils", "", (n) => { neuerTeil(n); }),
    tnotizeigen: () => { const p = sel.pos; frage("Eigene Notiz", "", (t) => aendere(() => voll(teilNotiz(song, p, t)))); },
    zwie: () => { if (!song.ablauf.length) return TU.teil(); if (!ortOk() || ort.z < 0) return TU.zneu(); if (halbEnde()) return; aendere(() => { const o = voll(zeile(song, ort, "duplizieren"), null); if (o) ort = { ...o, i: song.teile[song.ablauf[o.pos].teil].zeilen[o.z].el.length }; }); },
    sichern: () => { speichere(); sel = null; ansicht = "spielen"; ruhe = false; melde("Gespeichert ✓"); scrollTo({ top: 0, behavior: "instant" }); zeichne(); },
    tippweg: () => { merk("bk-tipp2", "1"); zeichne(); },
    orteigen: () => { const p = ort.pos; let ok = false; aendere(() => (ok = voll(teil(song, p, "eigenstaendig"), false) !== false)); if (ok) eigenName(p); },
    thalb: () => { const p = sel.pos; aendere(() => teilHalb(song, p)); },
    trrunter: () => { const p = sel.pos; aendere(() => transponiere(song, p, -1)); },
    trhoch: () => { const p = sel.pos; aendere(() => transponiere(song, p, 1)); },
    fertig: () => { sel = null; zeichne(); },
    zneu: () => { if (!song.ablauf.length) return TU.teil(); ortOk(); if (halbEnde()) return; aendere(() => (ort = voll(zeile(song, ort, "neu"), ort))); },
    pause: () => setze({ pause: 1 }),
    loesch: () => {
      if (sel?.typ === "el") return TU.weg();
      if (sel?.typ === "zeile") return TU.zweg();
      if (sel?.typ === "teil") return TU.tweg();
      if (!ortOk()) return;
      if (ort.i === 0) { // am Zeilenanfang: leere Zeile weg, Marke ans Ende der vorigen
        const zs = song.teile[song.ablauf[ort.pos].teil].zeilen, p = ort.pos, z = ort.z;
        if (zs.every((x) => !x.el.length) && zs.length <= 1) { sel = { typ: "teil", pos: p }; return zeichne(); } // Teil ist leer: als Nächstes der Teil selbst, ⌫ löscht ihn
        if (!zs[z] || zs[z].el.length) return;
        return aendere(() => {
          zeile(song, ort, "loeschen");
          ort = z > 0 ? { pos: p, z: z - 1, i: zs[z - 1].el.length } : { pos: p, z: 0, i: 0 };
        });
      }
      aendere(() => (ort = el(song, { ...ort, i: ort.i - 1 }, "loeschen")));
    },
    entf: () => { // wie im Text: löscht rechts von der Marke
      if (sel) return TU.loesch();
      if (!ortOk() || ort.z < 0) return;
      const zs = song.teile[song.ablauf[ort.pos].teil].zeilen;
      if (!zs[ort.z].el.length) return TU.loesch(); // leere Zeile weg
      if (ort.i < zs[ort.z].el.length) { const o = { ...ort }; aendere(() => el(song, o, "loeschen")); }
    },
    links: () => { const s = sel; aendere(() => { const o = el(song, s, "links"); sel = { typ: "el", ...o }; ort = { ...o, i: o.i + 1 }; }); },
    rechts: () => { const s = sel; aendere(() => { const o = el(song, s, "rechts"); sel = { typ: "el", ...o }; ort = { ...o, i: o.i + 1 }; }); },
    edup: () => { const s = sel; aendere(() => { const o = voll(el(song, s, "duplizieren"), false); if (o) { sel = { typ: "el", ...o }; ort = { ...o, i: o.i + 1 }; } }); }, // Kopie wird markiert, nochmal tippen = noch eine
    weg: () => { const s = sel; sel = null; zuletzt = null; aendere(() => (ort = el(song, s, "loeschen"))); },
    zhoch: () => { const s = sel; aendere(() => (sel = { typ: "zeile", ...zeile(song, s, "hoch") })); },
    zrunter: () => { const s = sel; aendere(() => (sel = { typ: "zeile", ...zeile(song, s, "runter") })); },
    zdup: () => { const s = sel; aendere(() => (sel = { typ: "zeile", ...voll(zeile(song, s, "duplizieren"), s) })); },
    zweg: () => { const s = sel; sel = null; zuletzt = null; aendere(() => (ort = zeile(song, s, "loeschen"))); },
    notizeigen: () => { const s = sel; frage("Eigene Notiz", "", (t) => aendere(() => voll(notiz(song, s, t)))); },
    akeigen: () => frage("Eigener Akkord (z. B. Am7, G/B)", "", (a) => {
      if (!zerlege(a)) return "Kein Akkord erkannt.";
      setze({ a });
    }, 16),
    thoch: () => { const p = sel.pos; aendere(() => { sel = { typ: "teil", pos: teil(song, p, "hoch") }; ort = { pos: sel.pos, z: 0, i: 0 }; }); },
    trunter: () => { const p = sel.pos; aendere(() => { sel = { typ: "teil", pos: teil(song, p, "runter") }; ort = { pos: sel.pos, z: 0, i: 0 }; }); },
    tname: () => umbenennen(sel.pos),
    maleigen: () => { const z = dlg.ziel; frage("Wie oft? (Zahl)", "", (w) => { const n = parseInt(w, 10); if (!(n >= 2 && n <= 99)) return "Bitte eine Zahl von 2 bis 99."; setzeMal(z, n + "x"); }, 2); },
    nameeigen: () => { const p = dlg.pos; frage("Neuer Name", song.teile[song.ablauf[p].teil].name, (n) => benenne(p, n)); },
    tdup: () => { const p = sel.pos; aendere(() => { sel = { typ: "teil", pos: voll(teil(song, p, "duplizieren"), p) }; ort = { pos: sel.pos, z: 0, i: 0 }; }); },
    teigen: () => { const p = sel.pos; let ok = false; aendere(() => (ok = voll(teil(song, p, "eigenstaendig"), false) !== false)); if (ok) eigenName(p); },
    tweg: () => { const p = sel.pos; sel = null; aendere(() => { teil(song, p, "loeschen"); ort = endeVon(p - 1); }); }, // Marke ans Ende des vorigen Teils
    tmoll: () => { const p = sel.pos, t = tonBei(p); aendere(() => teilTon(song, p, { r: t.r, moll: !t.moll })); },
    teilen: async () => {
      let url;
      let code;
      try { code = await kodiere(song); } catch (x) { return melde("Teilen geht in diesem Browser nicht (zu alt)."); }
      if (!teilenOk(code)) return melde("Song zu groß für einen Link – teil ihn in zwei Songs auf.");
      url = location.origin + "/baukasten/#s=" + code;
      try { await navigator.clipboard.writeText(url); melde("Link kopiert."); } catch (x) { dlg = { typ: "link", url }; zeigeDlg(); }
    },
    uebernehmen: () => { if (songs.some((x) => x.id === song.id)) { dlg = { typ: "ersetzen" }; return zeigeDlg(); } nimm(song, "Übernommen."); },
    ersetzen: () => { dlg = null; const i = songs.findIndex((x) => x.id === song.id); geloescht.push({ s: songs[i], i }); merkGeloescht(); songs.splice(i, 1); nimm(song, "Ersetzt – alte Fassung lässt sich in der Liste zurückholen."); },
    kopie: () => { dlg = null; nimm({ ...song, id: neuerSong({ titel: "", ton: song.ton }).id, titel: (song.titel + " (Kopie)").slice(0, 120) }, "Als Kopie übernommen."); },
  };
  // Wiederholung setzen: alte Zahl raus, neue rein (leer = keine)
  const malListe = (ziel) => (ziel === "zeile" ? song.teile[song.ablauf[sel.pos].teil].zeilen[sel.z].notiz : song.ablauf[sel.pos].notiz || []);
  const setzeMal = (ziel, neu) => {
    const s = sel, alt = malListe(ziel).find((x) => MAL.test(x)), um = (t) => (ziel === "zeile" ? notiz(song, s, t) : teilNotiz(song, s.pos, t));
    aendere(() => { if (alt) um(alt); if (neu && neu !== alt) voll(um(neu)); });
  };
  const nimm = (s, text) => { songs.unshift(s); song = s; fremd = false; speichere(); history.replaceState(null, "", location.pathname); melde(text); zeichne(); };
  const eigenName = (p) => melde(`Eigenständig – heißt jetzt „${song.teile[song.ablauf[p].teil].name}“. Umbenennen: Überschrift antippen.`);
  const endeVon = (p) => { const t = ablauf(song)[p]; if (!t) return null; const l = t.zeilen.length - 1; return { pos: p, z: l, i: l >= 0 ? t.zeilen[l].el.length : 0 }; };
  const umbenennen = (p) => { dlg = { typ: "name", pos: p }; zeigeDlg(); };
  const benenne = (p, n) => {
    aendere(() => teilName(song, p, n));
    const jetzt = song.teile[song.ablauf[p].teil].name;
    if (jetzt !== n.trim()) melde(`„${n.trim()}“ gibt es schon – heißt jetzt „${jetzt}“.`);
  };
  const zurListe = () => { ansicht = "liste"; fremd = false; song = null; dlg = null; gezeigt = null; history.replaceState(null, "", location.pathname); zeichne(); };
  // neue Teile kommen hinter den markierten Teil bzw. den Teil mit der Marke, sonst ans Ende
  const hinter = () => { const p = sel ? sel.pos : ort ? ort.pos : song.ablauf.length - 1; return song.ablauf[p] ? p : song.ablauf.length - 1; };
  const neuerTeil = (name) => {
    const p = hinter(); // direkt hinter den aktuellen Teil
    dlg = null;
    aendere(() => { const q = teilNeu(song, p, name); if (q === false) voll(false); else ort = { pos: q, z: 0, i: 0 }; sel = null; });
  };
  const oeffne = (s, a) => { ruhe = false; if (ansicht === "liste" && !fremd) history.pushState({ bk: 1 }, ""); dlg = null; song = s; ansicht = a; ort = null; sel = null; zuletzt = null; gezeigt = null; v = verlauf(); scrollTo(0, 0); zeichne(); };

  // Ziehen: Maus sofort, Finger nach langem Drücken (sonst scrollt die Seite).
  // Langes Drücken auf eine Überschrift ohne Ziehen = umbenennen.
  let zug = null, geschluckt = 0;
  const griff = (t) => ansicht === "bearbeiten" && !dlg && t.closest?.("#blatt .bk-el, #blatt .bk-rand, #blatt .bk-h");
  const markeWeg = () => document.querySelectorAll(".bk-ziel, .ziel-vor, .ziel-nach").forEach((x) => x.classList.remove("bk-ziel", "ziel-vor", "ziel-nach"));
  const ende = () => {
    if (!zug) return;
    clearTimeout(zug.uhr); cancelAnimationFrame(zug.lauf);
    zug.geist?.remove(); markeWeg();
    $("bk").classList.remove("bk-zieht");
    zug.q.classList.remove("bk-halt");
    zug = null;
  };
  const zielBei = (x, y) => { // Einfügestelle unter dem Finger, mit Markierung
    markeWeg();
    const unter = document.elementFromPoint(x, y);
    const halb = (r) => y < r.top + r.height / 2;
    if (zug.typ === "teil") {
      const sec = unter?.closest("#blatt .bk-teil[data-pos]");
      if (!sec) return null;
      const vor = halb(sec.getBoundingClientRect());
      sec.classList.add(vor ? "ziel-vor" : "ziel-nach");
      return +sec.dataset.pos + (vor ? 0 : 1);
    }
    const sec = unter?.closest("#blatt .bk-teil[data-pos]"), zd = unter?.closest("#blatt .bk-z[data-z]");
    if (zug.typ === "zeile") {
      if (zd) { const vor = halb(zd.getBoundingClientRect()); zd.classList.add(vor ? "ziel-vor" : "ziel-nach"); return { pos: +zd.dataset.pos, z: +zd.dataset.z + (vor ? 0 : 1) }; }
      if (sec && unter.closest("h2")) { sec.querySelector("h2").classList.add("ziel-nach"); return { pos: +sec.dataset.pos, z: 0 }; }
      return null;
    }
    if (!zd) return null;
    let i = 0;
    for (const b of zd.querySelectorAll(".bk-el")) { // erstes Element rechts/unterhalb vom Finger
      const r = b.getBoundingClientRect();
      if (y < r.top || (y <= r.bottom && x < r.left + r.width / 2)) break;
      i = +b.dataset.i + 1;
    }
    zd.querySelector(`.bk-l[data-i="${i}"]`)?.classList.add("bk-ziel");
    return { pos: +zd.dataset.pos, z: +zd.dataset.z, i };
  };
  const bewege = () => {
    const { x, y } = zug;
    zug.geist.style.transform = `translate(${x + 12}px, ${y - 28}px)`;
    zug.ziel = zielBei(x, y);
    const rand = 72, dy = y < rand ? -12 : y > innerHeight - rand ? 12 : 0; // am Rand weiterscrollen
    cancelAnimationFrame(zug.lauf);
    if (dy) zug.lauf = requestAnimationFrame(() => { if (!zug) return; scrollBy({ top: dy, behavior: "instant" }); bewege(); });
  };
  const starte = () => {
    const q = zug.q, d = q.dataset;
    zug.typ = q.classList.contains("bk-h") ? "teil" : q.classList.contains("bk-rand") ? "zeile" : "el";
    zug.von = zug.typ === "teil" ? +d.teil : { pos: +d.pos, z: +d.z, i: +d.i };
    const quelle = zug.typ === "zeile" ? q.closest(".bk-z").querySelector(".bk-e") : q;
    zug.geist = Object.assign(document.createElement("div"), { className: "bk-geist", textContent: quelle.textContent.trim().slice(0, 40) || "leere Zeile" });
    document.body.append(zug.geist);
    $("bk").classList.add("bk-zieht");
    sel = null; gezeigt = null;
    zug.zieht = true;
  };
  const lasse = ({ typ, von, ziel }) => {
    if (ziel === null || ziel === undefined) return;
    aendere(() => {
      if (typ === "teil") { const j = zieheTeil(song, von, ziel); ort = { pos: j, z: 0, i: 0 }; return; }
      const r = typ === "zeile" ? zieheZeile(song, von, ziel) : zieheEl(song, von, ziel);
      if (r === false) return voll(false);
      zu.delete(song.ablauf[r.pos]);
      ort = typ === "zeile" ? { ...r, i: Infinity } : { ...r, i: r.i + 1 };
    });
  };
  const zeigeLaenge = (w) => { const b = zug.geist.querySelector(".vor"); zug.neu = w === zug.alt ? null : w; b.style.width = zug.xs[w * 2 - 1] + "px"; b.firstChild.textContent = bruch(w) + " T."; };
  $("blatt").addEventListener("pointerdown", (ev) => {
    const dh = ev.button === 0 && ansicht === "bearbeiten" && ev.target.closest?.("#blatt .bk-dehn");
    if (dh) { // Länge ziehen: Raster bleibt stehen, darüber Taktmarken und Vorschau, rastet im halben Takt ein
      ev.preventDefault(); ende();
      const c = dh.closest(".bk-c"), g = c.parentElement, k = +g.dataset.k, r = c.getBoundingClientRect(), rg = g.getBoundingClientRect();
      const ws = getComputedStyle(g).gridTemplateColumns.split(" ").map(parseFloat), schnitt = ws.reduce((a, b) => a + b, 0) / ws.length;
      let start = 0; for (let x = c.previousElementSibling; x; x = x.previousElementSibling) start += +x.dataset.sp;
      const xs = [], st = k / 2; // xs[m-1] = rechter Rand bei m halben Takten, ab Chord-Anfang
      for (let m = 1, x = 0, j = start; m <= 32; m++) { for (let n = 0; n < st; n++) x += ws[j++] ?? schnitt; xs.push(x); }
      const bild = document.createElement("div");
      bild.className = "bk-dehnbild";
      Object.assign(bild.style, { left: r.left + scrollX + "px", top: rg.top + scrollY + "px", height: rg.height + "px" });
      bild.innerHTML = xs.filter((x) => x <= innerWidth - r.left).map((_, m) => `<i class="${m % 2 ? "ganz" : "halb"}"></i>`).join("") + '<b class="vor"><span></span></b>';
      bild.querySelectorAll("i").forEach((x, m) => (x.style.left = xs[m] + "px")); // per CSSOM: die CSP sperrt style-Attribute
      document.body.append(bild);
      zug = { dehn: true, q: dh, id: ev.pointerId, o: { ...sel }, xs, links: r.left, geist: bild, alt: +c.dataset.h / 2 };
      zeigeLaenge(zug.alt);
      return;
    }
    const q = ev.button === 0 && griff(ev.target);
    if (!q) return;
    ende();
    zug = { q, x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, id: ev.pointerId, maus: ev.pointerType === "mouse", an: false, zieht: false };
    zug.uhr = setTimeout(() => { if (!zug || zug.zieht) return; zug.an = true; q.classList.add("bk-halt"); navigator.vibrate?.(15); }, 400);
  });
  addEventListener("pointermove", (ev) => {
    if (!zug || ev.pointerId !== zug.id) return;
    if (zug.dehn) { // nächste Halbtakt-Marke zum Finger
      const x = ev.clientX - zug.links;
      let m = 0; zug.xs.forEach((y, i) => { if (Math.abs(y - x) < Math.abs(zug.xs[m] - x)) m = i; });
      zeigeLaenge((m + 1) / 2);
      return;
    }
    zug.x = ev.clientX; zug.y = ev.clientY;
    if (!zug.zieht) {
      if (Math.hypot(zug.x - zug.sx, zug.y - zug.sy) < 8) return;
      if (!zug.an && !zug.maus) return ende(); // Finger wischt sofort: scrollen
      starte();
    }
    bewege();
  });
  $("blatt").addEventListener("touchmove", (ev) => { if (zug?.an || zug?.zieht || zug?.dehn) ev.preventDefault(); }, { passive: false });
  addEventListener("pointerup", (ev) => {
    if (!zug || ev.pointerId !== zug.id) return;
    if (zug.dehn) { geschluckt = performance.now(); const z = zug; ende(); if (z.neu) aendere(() => el(song, z.o, "laenge", z.neu)); return; }
    if (zug.zieht) { geschluckt = performance.now(); const z = zug; ende(); return lasse(z); }
    if (zug.an && zug.q.classList.contains("bk-h")) { geschluckt = performance.now(); const p = +zug.q.dataset.teil; ende(); return umbenennen(p); }
    ende();
  });
  addEventListener("pointercancel", ende);
  $("blatt").addEventListener("contextmenu", (ev) => { if (griff(ev.target)) ev.preventDefault(); }); // kein Kontextmenü beim langen Drücken
  document.addEventListener("click", (ev) => { if (performance.now() - geschluckt < 350) { ev.stopImmediatePropagation(); ev.preventDefault(); } }, true); // Klick nach Ziehen/langem Drücken zählt nicht

  // Was nicht mehr im Fokus ist, schließt sich: Fenster, Griffbild, Markierung
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    if (dlg && !$("dlg").contains(t)) { dlg = null; zeigeDlg(); ev.stopPropagation(); ev.preventDefault(); return; } // nur schließen, nicht durchklicken
    if (gezeigt && !$("zeige").contains(t) && !t.closest("[data-a]")) { gezeigt = null; zeichne(); }
    if (sel && !t.closest("#blatt, #tasten, #dlg")) { sel = null; zeichne(); } // Fenster aus der Leiste gehört noch dazu
  }, true);
  // Klicks (alles über Delegation)
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("button");
    const zelle = !t && ansicht === "bearbeiten" && ev.target.closest("#blatt .bk-c");
    if (zelle) { // freie Fläche eines Takts: Marke hinter diesen Akkord
      const b = zelle.querySelector(".bk-el") || z.querySelector(".bk-l"), d = b.dataset;
      ort = { pos: +d.pos, z: +d.z, i: +d.i + (b.classList.contains("bk-el") ? 1 : 0) }; sel = null; gezeigt = null; ruhe = false;
      return zeichne();
    }
    if (!t) { // ins Leere getippt: nichts ausgewählt, alle Menüs weg (auch die Werkzeugleiste)
      if (ev.target.closest("#tasten, #dlg, #zeige, #tabs, a, input, select, label")) return;
      if (!sel && !gezeigt && (ruhe || ansicht !== "bearbeiten")) return;
      sel = null; gezeigt = null; ruhe = ansicht === "bearbeiten" && song.ablauf.length > 0;
      return zeichne();
    }
    if (t.closest("#blatt")) ruhe = false; // Zeile, Akkord, Lücke, Überschrift: Leiste kommt zurück
    const d = t.dataset;
    if (d.klapp !== undefined) { const x = song.ablauf[+d.klapp]; zu.has(x) ? zu.delete(x) : zu.add(x); return zeichne(); }
    if (d.umbenenne) { const p = dlg.pos; dlg = null; return benenne(p, d.umbenenne); }
    if (d.tu && TU[d.tu]) return TU[d.tu]();
    if (d.oeffne) return oeffne(songs[+d.oeffne], "spielen");
    if (d.loesche) { const s = songs.splice(+d.loesche, 1)[0]; geloescht.push({ s, i: +d.loesche }); merkGeloescht(); speichere(); melde(`„${s.titel}“ gelöscht.`); return zeichne(); }
    if (d.ansicht) { ansicht = d.ansicht; sel = null; ruhe = false; return zeichne(); }
    if (d.m) { modus = d.m; merk("pc-modus", modus); return zeichne(); }
    if (d.laenge) { const s = sel; return aendere(() => el(song, s, "laenge", d.laenge === "auto" ? null : +d.laenge)); }
    if (d.wdh) { aus = d.wdh === "ja"; merk("bk-aus", aus ? "ja" : "nein"); return zeichne(); }
    if (d.art) { art = d.art; merk("bk-art", art); return zeichne(); }
    if (d.p) return setze({ p: d.p });
    if (d.a && t.classList.contains("bk-t")) return setze({ a: d.a });
    if (d.a) { gezeigt = gezeigt === d.a ? null : d.a; ladeGriffe(); return zeichne(); } // Akkord im Spielen
    if (d.mal) { dlg = { typ: "mal", ziel: d.mal }; return zeigeDlg(); }
    if (d.malwahl !== undefined) { const z = dlg.ziel; dlg = null; setzeMal(z, d.malwahl); return zeichne(); }
    if (d.tnotiz) { const p = sel.pos; return aendere(() => voll(teilNotiz(song, p, d.tnotiz))); }
    if (d.notiz) { const s = sel; return aendere(() => voll(notiz(song, s, d.notiz))); }
    if (d.verweis) { const p = hinter(); dlg = null; return aendere(() => { const q = voll(teilVerweis(song, p, d.verweis, !!d.halb)); if (q !== undefined) { ort = { pos: q, z: 0, i: 0 }; sel = { typ: "teil", pos: q }; } }); }
    if (d.neu) return neuerTeil(d.neu);
    if (d.teil !== undefined) { sel = sel?.typ === "teil" && sel.pos === +d.teil ? null : { typ: "teil", pos: +d.teil }; return zeichne(); }
    if (t.classList.contains("bk-rand")) {
      const s = { typ: "zeile", pos: +d.pos, z: +d.z }; sel = sel?.typ === "zeile" && sel.pos === s.pos && sel.z === s.z ? null : s;
      ort = { pos: s.pos, z: s.z, i: Infinity }; return zeichne(); // ortOk kürzt aufs Zeilenende
    }
    if (t.classList.contains("bk-el")) { const s = { typ: "el", pos: +d.pos, z: +d.z, i: +d.i }; sel = sel?.typ === "el" && sel.pos === s.pos && sel.z === s.z && sel.i === s.i ? null : s; ort = { pos: s.pos, z: s.z, i: s.i + 1 }; return zeichne(); }
    if (t.classList.contains("bk-l")) { sel = null; ort = { pos: +d.pos, z: +d.z, i: +d.i }; return zeichne(); }
  });
  $("zeige").addEventListener("click", (ev) => { // Griffvarianten blättern
    if (ev.target.closest(".zu")) { gezeigt = null; return zeichne(); }
    const b = ev.target.closest("[data-v]");
    if (!b) return;
    const n = griffe(db, gezeigt).pos.length;
    merk("pc-griff:" + gezeigt, ((+hol("pc-griff:" + gezeigt) || 0) + +b.dataset.v + n) % n);
    zeichne();
  });
  document.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ev.target.dataset.form;
    if (f === "eingabe") {
      const w = $("eingabe").value.trim();
      if (!w) return;
      const alt = dlg; dlg = null;
      const fehler = alt.ok(w);
      if (typeof fehler === "string") { dlg = { ...alt, wert: w }; zeigeDlg(); $("eingabefehler").textContent = fehler; return; }
      return zeichne();
    }
    if (f === "song") {
      const titel = $("ftitel").value.trim().slice(0, 120) || "Ohne Titel";
      const ton = { r: $("fton").value, moll: $("fmoll").value === "1" };
      const takte = $("ftakte") ? Math.min(16, Math.max(1, Math.round(+$("ftakte").value) || 4)) : 4;
      const alt = dlg.s; dlg = null;
      if (alt) return aendere(() => Object.assign(song, { titel, ton, takte }));
      const s = neuerSong({ titel, ton, takte });
      songs.unshift(s); speichere();
      oeffne(s, "bearbeiten");
      dlg = { typ: "teil" }; zeigeDlg();
    }
  });

  // Tastenkürzel am PC (nur Bearbeiten, nicht in Eingabefeldern)
  // Pfeiltasten: Marke durch Zeilen und Teile (zugeklappte übersprungen), Pos1/Ende in der Zeile
  const pfeil = (k) => {
    document.activeElement?.blur(); // sonst bleibt der zuletzt angeklickte Akkord hervorgehoben
    if (sel?.typ === "el") { ort = { pos: sel.pos, z: sel.z, i: sel.i + (k === "ArrowLeft" ? 0 : 1) }; sel = null; gezeigt = null; if (/Left|Right/.test(k)) { zeichne(); return sichtbar(); } }
    sel = null; gezeigt = null;
    const zl = ablauf(song).flatMap((t, pos) => zu.has(song.ablauf[pos]) ? [] : t.zeilen.length ? t.zeilen.map((z, i) => ({ pos, z: i, n: z.el.length })) : [{ pos, z: -1, n: 0 }]);
    if (!zl.length) return zeichne();
    let j = zl.findIndex((x) => x.pos === ort.pos && x.z === ort.z);
    if (j < 0) j = Math.max(0, zl.findIndex((x) => x.pos > ort.pos)); // Marke in zugeklapptem Teil
    const nach = (d, i) => { const x = zl[j + d]; if (x) ort = { pos: x.pos, z: x.z, i: Math.min(i, x.n) }; };
    if (k === "ArrowLeft") ort.i > 0 ? ort.i-- : nach(-1, 99);
    else if (k === "ArrowRight") ort.i < zl[j].n ? ort.i++ : nach(1, 0);
    else if (k === "ArrowUp") nach(-1, ort.i);
    else if (k === "ArrowDown") nach(1, ort.i);
    else ort.i = k === "Home" ? 0 : zl[j].n;
    zeichne(); sichtbar();
  };
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { if (dlg) { dlg = null; return zeichne(); } if (sel || gezeigt) { sel = null; gezeigt = null; return zeichne(); } }
    if (ansicht !== "bearbeiten" || dlg || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches("button:focus-visible, a:focus-visible")) return; // per Tastatur gewählten Knopf drücken; nach Mausklick bleibt Enter = Zeile
    if (ruhe && !/^(Shift|Control|Alt|Meta|Escape|Tab)$/.test(ev.key)) { ruhe = false; zeichne(); } // Tippen holt die Leiste zurück
    const strg = ev.ctrlKey || ev.metaKey, k = ev.key;
    let tat = true;
    if (strg && k.toLowerCase() === "z") ev.shiftKey ? TU.vor() : TU.zurueck();
    else if (strg && k.toLowerCase() === "y") TU.vor();
    else if (strg || ev.altKey && !/Arrow/.test(k)) tat = false;
    else if (/^[a-h]$/i.test(k)) setze(art === "p" ? { p: k.toLowerCase() === "h" ? "B" : k.toUpperCase() } : { a: k.toLowerCase() === "h" ? "B" : k.toUpperCase() });
    else if (k === "#") umEl(hoch);
    else if (k === "m" && art === "a") umEl(moll);
    else if (k === "Enter") TU.zneu();
    else if (k === "Backspace") TU.loesch();
    else if (k === "Delete") TU.entf();
    else if (ev.altKey && sel?.typ === "el" && (k === "ArrowLeft" || k === "ArrowRight")) TU[k === "ArrowLeft" ? "links" : "rechts"]();
    else if (/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(k) && ortOk()) pfeil(k);
    else tat = false;
    if (tat) ev.preventDefault();
  });

  // Hell/Dunkel wie /chords/
  if (hol("pc-hell") === "an") document.documentElement.classList.add("hell");
  const hellAnzeigen = () => { const an = document.documentElement.classList.contains("hell"); $("hell").setAttribute("aria-pressed", String(an)); $("hell").textContent = an ? "☾" : "☀"; $("hell").setAttribute("aria-label", an ? "Dunkel" : "Hell"); };
  $("hell").addEventListener("click", () => { merk("pc-hell", document.documentElement.classList.toggle("hell") ? "an" : "aus"); hellAnzeigen(); });
  hellAnzeigen();
  const scroller = autoscroll({ los: $("los"), langsamer: $("langsamer"), schneller: $("schneller"), tempo: $("tempo"), merk, hol, zeichen: ["⇊", "❚❚"] });

  // Start: geteilter Link oder Liste
  // auch ohne Neuladen, wenn ein Link im offenen Tab eingefügt wird
  const start = () => {
    const code = /^#s=(.+)$/.exec(location.hash)?.[1];
    if (!code) return zeichne();
    dekodiere(code).then((s) => {
      if (!s) { melde("Link ist kaputt."); history.replaceState(null, "", location.pathname); ansicht = "liste"; song = null; fremd = false; return zeichne(); }
      fremd = true; oeffne(s, "spielen");
    });
  };
  addEventListener("storage", (ev) => {
    if (ev.key !== KEY) return;
    songs = lade();
    if (song && !fremd) { const s = songs.find((x) => x.id === song.id); if (s) song = s; else { ansicht = "liste"; song = null; } ort = null; sel = null; zuletzt = null; dlg = null; v = verlauf(); }
    zeichne();
  });
  addEventListener("hashchange", start);
  addEventListener("popstate", () => { if (ansicht !== "liste" && !location.hash) zurListe(); });
  start();
}
