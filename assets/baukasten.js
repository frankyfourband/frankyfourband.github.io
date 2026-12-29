// Song-Baukasten: Oberfläche. Logik in baukasten-logik.js (window.BK), Bünde aus powerchords.js, Griffe aus akkorde.js.
{
  const { teilenOk, teilNotiz, transponiere, N, vorschlaege, verschiebe, ablauf, lagen, imSong, neuerSong, teilNeu, teilVerweis, teil, teilName, teilTon, zeile, notiz, el, verlauf, pruefe, kodiere, dekodiere, zerlege } = window.BK;
  const $ = (id) => document.getElementById(id);
  const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const merk = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (x) { return false; } };
  const hol = (k) => { try { return localStorage.getItem(k); } catch (x) { return null; } };
  const KEY = "bk:songs";
  const VORLAGEN = ["Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Solo", "Outro", "Interlude"];
  const NOTIZEN = ["2x", "4x", "Muted", "Picking", "Stop", "Palm"];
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
  let ort = null, sel = null, zuletzt = null, dlg = null, gezeigt = null;
  const geloescht = []; // [{s, i}] zum Zurückholen an alter Stelle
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
  function blatt(bearbeiten) {
    const res = lagenC();
    const pc = (r) => { const g = res[r]; return `<b class="${g.s === "A" ? "gA" : "gE"}">${e(r)} ${g.f}</b>`; };
    const zeig = (x) => (x.pause ? `<span class="bk-pause">Pause</span>` : x.p ? pc(x.p) : `<span class="bk-a">${e(x.a)}</span>`);
    const teile = ablauf(song).map((t) => {
      const tn = t.notiz.map((x) => ` <span class="bk-n${/^\d+x$/i.test(x) ? " mal" : ""}">${e(x)}</span>`).join("");
      const kopf = `${t.halb ? "½ " : ""}${e(t.name)}${tn}${song.teile[t.id].ton ? ` <span class="bk-ton">Tonart ${e(tonName(t.ton))}</span>` : ""}${t.ref ? ' <span class="bk-wdh">wie oben</span>' : ""}`;
      const h = bearbeiten ? `<h2><button type="button" class="bk-h${sel?.typ === "teil" && sel.pos === t.pos ? " sel" : ""}" data-teil="${t.pos}">${kopf}</button></h2>` : `<h2>${kopf}</h2>`;
      const mitNotiz = t.zeilen.some((z) => z.notiz.length);
      const zeilen = t.zeilen.map((z, zi) => {
        const n = z.notiz.map((x) => `<span class="bk-n${/^\d+x$/i.test(x) ? " mal" : ""}">${e(x)}</span>`).join("");
        let inhalt;
        if (bearbeiten) {
          const hier = (i) => ort && ort.pos === t.pos && ort.z === zi && ort.i === i && !sel;
          const luecke = (i) => `<button type="button" class="bk-l${hier(i) ? " an" : ""}" data-pos="${t.pos}" data-z="${zi}" data-i="${i}" aria-label="Hier einfügen"></button>`;
          inhalt = luecke(0) + z.el.map((x, i) => `<button type="button" class="bk-el${sel?.typ === "el" && sel.pos === t.pos && sel.z === zi && sel.i === i ? " sel" : ""}" data-pos="${t.pos}" data-z="${zi}" data-i="${i}">${zeig(x)}</button>${luecke(i + 1)}`).join("");
          const zs = sel?.typ === "zeile" && sel.pos === t.pos && sel.z === zi ? " sel" : "";
          return `<div class="bk-z${zs}"><button type="button" class="bk-rand" data-pos="${t.pos}" data-z="${zi}" aria-label="Zeile ${zi + 1} auswählen">${n || "⋮"}</button><div class="bk-e">${inhalt}</div></div>`;
        }
        if (!z.el.length && !z.notiz.length) return "";
        inhalt = z.el.map((x) => (x.a ? `<button type="button" class="akk bk-a" data-a="${e(x.a)}">${e(x.a)}</button>` : zeig(x))).join("");
        return `<div class="bk-z"><div class="bk-nn">${n}</div><div class="bk-e">${inhalt}</div></div>`;
      }).join("");
      return `<section class="bk-teil${t.ref ? " ref" : ""}${mitNotiz ? " mit-notiz" : ""}">${h}${zeilen}</section>`;
    }).join("");
    return teile || `<p class="bk-leer">${bearbeiten ? "Noch leer. Mit „+ Teil“ anfangen." : "Noch keine Teile."}</p>`;
  }

  // Tastenleiste (Bearbeiten)
  function tasten() {
    const t = tonBei(ort?.pos ?? 0), vo = vorschlaege(t);
    const k = (attr, inhalt, cls = "") => `<button type="button" class="bk-t ${cls}" ${attr}>${inhalt}</button>`;
    const ik = (tu, icon, wort, label, cls = "") => k(`data-tu="${tu}" aria-label="${label}" title="${label}"`, `<span class="bk-ic">${icon}</span>${wort ? `<small>${wort}</small>` : ""}`, cls);
    const tipp = !hol("bk-tipp") && song.ablauf.length ? `<p class="bk-hinweis bk-tipp"><span><b>⋮</b> = Zeile: Notiz, verschieben, löschen · <b>Überschrift</b> = ganzer Teil</span> ${k('data-tu="tippweg" aria-label="Tipp schließen"', "✕")}</p>` : "";
    let kontext = "";
    if (sel?.typ === "el") kontext = `<div class="bk-reihe">${k('data-tu="links"', "◀")}${k('data-tu="rechts"', "▶")}${k('data-tu="weg"', "✕ Löschen", "weg")}${k('data-tu="fertig"', "✓ Fertig")}</div><p class="bk-lab">Ersetzen durch …</p>`;
    if (sel?.typ === "zeile") {
      const z = song.teile[song.ablauf[sel.pos].teil].zeilen[sel.z];
      kontext = `<div class="bk-reihe">${k('data-tu="zhoch"', "▲")}${k('data-tu="zrunter"', "▼")}${k('data-tu="zdup"', "⧉ Duplizieren")}${k('data-tu="zweg"', "✕ Zeile", "weg")}${k('data-tu="fertig"', "✓ Fertig")}</div>
        <p class="bk-lab">Notiz für diese Zeile</p><div class="bk-band">${[...new Set([...NOTIZEN, ...z.notiz])].map((x) => k(`data-notiz="${e(x)}" aria-pressed="${z.notiz.includes(x)}"`, e(x), "bk-nk" + (/^\d+x$/i.test(x) ? " mal" : ""))).join("")}${k('data-tu="notizeigen"', "✎ Eigene", "leer")}</div>`;
      return `<div class="bk-kontext">${kontext}</div>`; // Zeile: nur ihre Leiste, damit sie nicht das Blatt verdeckt
    }
    if (sel?.typ === "teil") {
      const x = song.ablauf[sel.pos], d = song.teile[x.teil], a = ablauf(song)[sel.pos];
      const tt = d.ton || song.ton;
      const verkn = a.ref || a.halb || song.ablauf.filter((y) => y.teil === x.teil).length > 1 ? `<p class="bk-hinweis">Verknüpft – Tonart und Verschieben gelten für jedes „${e(d.name)}“. Nur hier? Erst „✂ Eigenständig“.</p>` : "";
      kontext = `${verkn}<div class="bk-reihe">${k('data-tu="thoch"', "▲")}${k('data-tu="trunter"', "▼")}${k('data-tu="tname"', "✎ Umbenennen")}${k('data-tu="tdup"', "⧉ Duplizieren")}${a.ref || a.halb ? k('data-tu="teigen"', "✂ Eigenständig") : ""}${k('data-tu="tweg"', "✕ Löschen", "weg")}${k('data-tu="fertig"', "✓ Fertig")}</div>
        <p class="bk-lab">Tonart dieses Teils${d.ton ? "" : " (wie Song)"}</p><div class="bk-reihe">${k('data-tu="ttief"', "−")}<b class="bk-tw">${e(tonName(tt))}</b>${k('data-tu="thoch1"', "+")}${k('data-tu="tmoll"', tt.moll ? "→ Dur" : "→ Moll")}${d.ton ? k('data-tu="tsong"', "Wie Song") : ""}</div>
        <p class="bk-lab">Notiz für dieses Vorkommen</p><div class="bk-band">${[...new Set([...NOTIZEN, ...a.notiz])].map((n) => k(`data-tnotiz="${e(n)}" aria-pressed="${a.notiz.includes(n)}"`, e(n), "bk-nk" + (/^\d+x$/i.test(n) ? " mal" : ""))).join("")}${k('data-tu="tnotizeigen"', "✎ Eigene", "leer")}</div>
        <p class="bk-lab">Akkorde und Tonart mitverschieben</p><div class="bk-reihe">${k('data-tu="trrunter"', "−1 Halbton")}${k('data-tu="trhoch"', "+1 Halbton")}</div>`;
      return `<div class="bk-kontext">${kontext}</div>`;
    }
    const hier = ort && ablauf(song)[ort.pos];
    const hinweis = hier && (hier.ref || hier.halb) ? `<p class="bk-hinweis">Verknüpft mit „${e(hier.name)}“ – Änderungen gelten überall, wo er vorkommt. ${k('data-tu="orteigen"', "✂ Eigenständig machen")}</p>` : "";
    const band = art === "p"
      ? `<p class="bk-lab">In ${e(tonName(t))}</p><div class="bk-band sieben">${vo.toene.map((r, i) => k(`data-p="${r}"`, e(r), i < 7 ? "leiter" : "aus")).join("")}</div>`
      : `<p class="bk-lab">Passt zu ${e(tonName(t))}</p><div class="bk-band">${vo.akkorde.map((a) => k(`data-a="${e(a)}"`, e(a), "ak")).join("")}</div>
         <p class="bk-lab">Schon im Song</p><div class="bk-band">${imSong(song).filter((a) => !vo.akkorde.includes(a)).map((a) => k(`data-a="${e(a)}"`, e(a), "ak")).join("")}${k('data-tu="akeigen"', "✎ Eigener", "leer")}</div>`;
    return `${kontext ? `<div class="bk-kontext">${kontext}</div>` : ""}${hinweis}${tipp}
      <div class="bk-reihe bk-art">${k(`data-art="p" aria-pressed="${art === "p"}"`, "Power")}${k(`data-art="a" aria-pressed="${art === "a"}"`, "Akkord")}</div>
      ${band}
      <div class="bk-reihe bk-akt">${ik("zurueck", "↶", "zurück", "Rückgängig")}${ik("vor", "↷", "vor", "Wiederholen")}${ik("teil", "＋", "Teil", "Teil hinzufügen")}${ik("pause", "<span class=\"bk-ps\">❚❚</span>", "Pause", "Pause einfügen")}${ik("zwie", "⧉", "Kopie", "Zeile wie vorige")}${ik("zneu", "↵", "Zeile", "Neue Zeile", "hi")}${ik("loesch", "⌫", "", "Löschen", "weg2")}</div>
      <p class="bk-kbd">Tasten: a–h Ton · # erhöht · m Moll · Enter Zeile · ←→ Marke · Alt+←→ verschieben · Entf löschen · Strg+Z</p>`;
  }

  // Dialoge
  let dlgGebaut = null, dlgVon = null;
  function zeigeDlg() {
    $("dlg").hidden = !dlg;
    if (dlg === dlgGebaut) return;
    if (!dlg && dlgGebaut) { dlgGebaut = null; return fokus(dlgVon); } // Fokus zurück zum Auslöser
    if (!dlgGebaut) dlgVon = fokusKey();
    dlgGebaut = dlg;
    if (!dlg) return;
    if (dlg.typ === "eingabe") {
      $("dlg").innerHTML = ZU + `<form class="bk-form" data-form="eingabe"><label class="label" for="eingabe">${e(dlg.label)}</label>
        <input id="eingabe" maxlength="${dlg.max || 24}" value="${e(dlg.wert || "")}" autocomplete="off">
        <p class="bk-fehler" id="eingabefehler"></p>
        <div class="bk-reihe"><button type="submit" class="bk-t hi">OK</button><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></form>`;
      $("eingabe").focus();
    } else if (dlg.typ === "song") {
      const s = dlg.s || { titel: "", ton: { r: "C", moll: false }, takte: 4 };
      $("dlg").innerHTML = ZU + `<form class="bk-form" data-form="song"><label class="label" for="ftitel">Titel</label><input id="ftitel" maxlength="120" value="${e(s.titel)}" required>
        <label class="label" for="fton">Tonart</label><div class="bk-reihe"><select id="fton">${N.map((r) => `<option${r === s.ton.r ? " selected" : ""}>${r}</option>`).join("")}</select>
        <select id="fmoll" aria-label="Dur oder Moll"><option value="0">Dur</option><option value="1"${s.ton.moll ? " selected" : ""}>Moll</option></select></div>
        ${dlg.s ? `<label class="label" for="ftakte">Takte pro Zeile</label><input id="ftakte" type="number" min="1" max="16" value="${s.takte}">` : ""}
        <div class="bk-reihe"><button type="submit" class="bk-t hi">OK</button><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></form>`;
      $("ftitel").focus();
    } else if (dlg.typ === "teil") {
      const ids = [...new Set(song.ablauf.map((x) => x.teil))];
      $("dlg").innerHTML = ZU + `<div class="bk-form"><p class="label">Schon im Song · wird verknüpft</p>
        <div class="bk-band wrap">${ids.map((id) => `<button type="button" class="bk-t" data-verweis="${id}">${e(song.teile[id].name)}<small>${song.teile[id].zeilen.length} Zeilen</small></button><button type="button" class="bk-t" data-verweis="${id}" data-halb="1">½ ${e(song.teile[id].name)}</button>`).join("") || '<span class="bk-lab">noch keine</span>'}</div>
        <p class="label">Neuer Teil</p><div class="bk-band wrap">${VORLAGEN.map((n) => `<button type="button" class="bk-t" data-neu="${n}">${n}</button>`).join("")}<button type="button" class="bk-t leer" data-tu="teileigen">✎ Eigener</button></div>
        <div class="bk-reihe"><button type="button" class="bk-t" data-tu="zu">Abbrechen</button></div></div>`;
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
    for (const k of ["tu", "p", "a", "art", "ansicht", "notiz", "tnotiz", "m", "teil", "oeffne"]) if (d[k] !== undefined) return `button[data-${k}="${CSS.escape(d[k])}"]`;
    if (d.pos !== undefined) return `button.${a.classList[0]}[data-pos="${d.pos}"][data-z="${d.z}"]${d.i !== undefined ? `[data-i="${d.i}"]` : ""}`;
    return a.id ? "#" + a.id : null;
  };
  const fokus = (k) => { const b = k && $("bk").querySelector(k); if (b && !b.closest("[hidden]")) b.focus({ preventScroll: true }); };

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
      $("zeige").hidden = true;
      zeigeDlg();
      if (!dlg && fk) fokus(fk);
      return;
    }
    const bearbeiten = ansicht === "bearbeiten";
    if (bearbeiten) ortOk();
    $("titel").textContent = song.titel;
    $("info").textContent = `Tonart ${tonName(song.ton)} · 1 Zeile = ${song.takte} Takte${fremd ? " · per Link geöffnet" : ""}`;
    for (const b of $("tabs").querySelectorAll("[data-ansicht]")) { b.setAttribute("aria-pressed", String(b.dataset.ansicht === ansicht)); b.hidden = fremd && b.dataset.ansicht === "bearbeiten"; }
    $("tabs").querySelector('[data-tu="uebernehmen"]').hidden = !fremd;
    $("tabs").querySelector('[data-tu="teilen"]').hidden = fremd;
    $("einst").hidden = !bearbeiten;
    $("hell").hidden = bearbeiten;
    for (const b of $("modus").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.m === modus));
    $("saiten").innerHTML = modus === "D" ? '<span class="gE">D</span>-Saite (Drop D) · Zahl = Bund' : modus === "E" ? '<span class="gE">E</span>-Saite · Zahl = Bund' : modus === "A" ? '<span class="gA">A</span>-Saite · Zahl = Bund' : '<span class="gE">E</span>-Saite <span class="gA">A</span>-Saite · Zahl = Bund';
    $("blatt").innerHTML = blatt(bearbeiten);
    $("tasten").hidden = !bearbeiten;
    $("bk").classList.toggle("bk-bearbeiten", bearbeiten);
    if (bearbeiten) {
      $("tasten").innerHTML = tasten();
      // Markierung bzw. Schreibmarke nicht hinter der Leiste verschwinden lassen (Handy)
      const m = $("blatt").querySelector(".sel, .bk-l.an"), unten = $("tasten").getBoundingClientRect().top;
      const r = m?.getBoundingClientRect();
      if (r && innerWidth < 900 && (r.bottom > unten || r.top < 60)) scrollBy({ top: r.top - unten / 2, behavior: "instant" }); // in die Mitte des freien Bereichs über der Leiste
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
    melde("½ zeigt nur die erste Hälfte – für neue Zeilen erst „✂ Eigenständig machen“.");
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
    wieder: () => { const g = geloescht.pop(); songs.splice(Math.min(g.i, songs.length), 0, g.s); speichere(); zeichne(); },
    zurliste: () => { if (history.state?.bk) return history.back(); zurListe(); }, // wie die Zurück-Taste
    zurueck: () => { const s = v.zurueck(song); if (s) ersetzeSong(s); },
    vor: () => { const s = v.vor(song); if (s) ersetzeSong(s); },
    kopf: () => { dlg = { typ: "song", s: song }; zeigeDlg(); },
    zu: () => { dlg = null; zeigeDlg(); },
    teil: () => { dlg = { typ: "teil" }; zeigeDlg(); },
    teileigen: () => frage("Name des Teils", "", (n) => { neuerTeil(n); }),
    tnotizeigen: () => { const p = sel.pos; frage("Eigene Notiz", "", (t) => aendere(() => voll(teilNotiz(song, p, t)))); },
    zwie: () => { if (!song.ablauf.length) return TU.teil(); if (!ortOk() || ort.z < 0) return TU.zneu(); if (halbEnde()) return; aendere(() => { const o = voll(zeile(song, ort, "duplizieren"), null); if (o) ort = { ...o, i: song.teile[song.ablauf[o.pos].teil].zeilen[o.z].el.length }; }); },
    tippweg: () => { merk("bk-tipp", "1"); zeichne(); },
    orteigen: () => { const p = ort.pos; aendere(() => voll(teil(song, p, "eigenstaendig"))); },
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
        const zs = song.teile[song.ablauf[ort.pos].teil].zeilen;
        if (zs[ort.z]?.el.length || ort.z === 0 && zs.length === 1) return;
        return aendere(() => { const o = zeile(song, ort, "loeschen"); ort = { ...o, i: zs[o.z]?.el.length || 0 }; });
      }
      aendere(() => (ort = el(song, { ...ort, i: ort.i - 1 }, "loeschen")));
    },
    entf: () => { // wie im Text: löscht rechts von der Marke
      if (sel) return TU.loesch();
      if (!ortOk() || ort.z < 0) return;
      const zs = song.teile[song.ablauf[ort.pos].teil].zeilen;
      if (ort.i < zs[ort.z].el.length) { const o = { ...ort }; aendere(() => el(song, o, "loeschen")); }
    },
    links: () => { const s = sel; aendere(() => { const o = el(song, s, "links"); sel = { typ: "el", ...o }; ort = { ...o, i: o.i + 1 }; }); },
    rechts: () => { const s = sel; aendere(() => { const o = el(song, s, "rechts"); sel = { typ: "el", ...o }; ort = { ...o, i: o.i + 1 }; }); },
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
    tname: () => { const p = sel.pos; frage("Neuer Name", song.teile[song.ablauf[p].teil].name, (n) => aendere(() => teilName(song, p, n))); },
    tdup: () => { const p = sel.pos; aendere(() => { sel = { typ: "teil", pos: voll(teil(song, p, "duplizieren"), p) }; ort = { pos: sel.pos, z: 0, i: 0 }; }); },
    teigen: () => { const p = sel.pos; aendere(() => voll(teil(song, p, "eigenstaendig"))); },
    tweg: () => { const p = sel.pos; sel = null; zuletzt = null; aendere(() => { teil(song, p, "loeschen"); ort = null; }); },
    ttief: () => { const p = sel.pos; aendere(() => teilTon(song, p, verschiebe(tonBei(p), -1))); },
    thoch1: () => { const p = sel.pos; aendere(() => teilTon(song, p, verschiebe(tonBei(p), 1))); },
    tmoll: () => { const p = sel.pos, t = tonBei(p); aendere(() => teilTon(song, p, { r: t.r, moll: !t.moll })); },
    tsong: () => { const p = sel.pos; aendere(() => teilTon(song, p, null)); },
    teilen: async () => {
      let url;
      let code;
      try { code = await kodiere(song); } catch (x) { return melde("Teilen geht in diesem Browser nicht (zu alt)."); }
      if (!teilenOk(code)) return melde("Song zu groß für einen Link – teil ihn in zwei Songs auf.");
      url = location.origin + "/baukasten/#s=" + code;
      try { await navigator.clipboard.writeText(url); melde("Link kopiert."); } catch (x) { dlg = { typ: "link", url }; zeigeDlg(); }
    },
    uebernehmen: () => {
      let s = song;
      if (songs.some((x) => x.id === s.id)) {
        if (confirm("Diesen Song gibt es schon auf diesem Gerät. Ersetzen? (Abbrechen = als Kopie speichern)")) { const i = songs.findIndex((x) => x.id === s.id); geloescht.push({ s: songs[i], i }); songs.splice(i, 1); } // „Zurückholen“ in der Liste
        else s = { ...s, id: neuerSong({ titel: "", ton: s.ton }).id, titel: (s.titel + " (Kopie)").slice(0, 120) };
      }
      songs.unshift(s); song = s; fremd = false; speichere();
      history.replaceState(null, "", location.pathname);
      melde("Übernommen."); zeichne();
    },
  };
  const zurListe = () => { ansicht = "liste"; fremd = false; song = null; dlg = null; gezeigt = null; history.replaceState(null, "", location.pathname); zeichne(); };
  const neuerTeil = (name) => {
    const p = song.ablauf.length - 1; // immer ans Ende; verschieben geht mit ▲
    dlg = null;
    aendere(() => { const q = teilNeu(song, p, name); if (q === false) voll(false); else ort = { pos: q, z: 0, i: 0 }; sel = null; });
  };
  const oeffne = (s, a) => { if (ansicht === "liste" && !fremd) history.pushState({ bk: 1 }, ""); dlg = null; song = s; ansicht = a; ort = null; sel = null; zuletzt = null; gezeigt = null; v = verlauf(); scrollTo(0, 0); zeichne(); };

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
    if (!t) return;
    const d = t.dataset;
    if (d.tu && TU[d.tu]) return TU[d.tu]();
    if (d.oeffne) return oeffne(songs[+d.oeffne], "spielen");
    if (d.loesche) { geloescht.push({ s: songs.splice(+d.loesche, 1)[0], i: +d.loesche }); speichere(); return zeichne(); }
    if (d.ansicht) { ansicht = d.ansicht; sel = null; return zeichne(); }
    if (d.m) { modus = d.m; merk("pc-modus", modus); return zeichne(); }
    if (d.art) { art = d.art; merk("bk-art", art); return zeichne(); }
    if (d.p) return setze({ p: d.p });
    if (d.a && t.classList.contains("bk-t")) return setze({ a: d.a });
    if (d.a) { gezeigt = gezeigt === d.a ? null : d.a; ladeGriffe(); return zeichne(); } // Akkord im Spielen
    if (d.tnotiz) { const p = sel.pos; return aendere(() => voll(teilNotiz(song, p, d.tnotiz))); }
    if (d.notiz) { const s = sel; return aendere(() => voll(notiz(song, s, d.notiz))); }
    if (d.verweis) { const p = song.ablauf.length - 1; dlg = null; return aendere(() => { const q = voll(teilVerweis(song, p, d.verweis, !!d.halb)); if (q !== undefined) ort = { pos: q, z: 0, i: 0 }; }); }
    if (d.neu) return neuerTeil(d.neu);
    if (d.teil !== undefined) { sel = sel?.typ === "teil" && sel.pos === +d.teil ? null : { typ: "teil", pos: +d.teil }; return zeichne(); }
    if (t.classList.contains("bk-rand")) {
      merk("bk-tipp", "1"); // Tipp hat sich erledigt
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
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { if (dlg) { dlg = null; return zeichne(); } if (sel || gezeigt) { sel = null; gezeigt = null; return zeichne(); } }
    if (ansicht !== "bearbeiten" || dlg || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches("button:focus-visible, a:focus-visible")) return; // per Tastatur gewählten Knopf drücken; nach Mausklick bleibt Enter = Zeile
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
    else if ((k === "ArrowLeft" || k === "ArrowRight") && ortOk()) { sel = null; ort.i += k === "ArrowLeft" ? -1 : 1; ortOk(); zeichne(); }
    else tat = false;
    if (tat) ev.preventDefault();
  });

  // Hell/Dunkel wie /chords/
  if (hol("pc-hell") === "an") document.documentElement.classList.add("hell");
  const hellAnzeigen = () => { const an = document.documentElement.classList.contains("hell"); $("hell").setAttribute("aria-pressed", String(an)); $("hell").textContent = an ? "☾ Dunkel" : "☀ Hell"; };
  $("hell").addEventListener("click", () => { merk("pc-hell", document.documentElement.classList.toggle("hell") ? "an" : "aus"); hellAnzeigen(); });
  hellAnzeigen();
  const scroller = autoscroll({ los: $("los"), langsamer: $("langsamer"), schneller: $("schneller"), tempo: $("tempo"), merk, hol });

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
