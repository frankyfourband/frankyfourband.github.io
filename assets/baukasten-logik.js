// Song-Baukasten: reine Logik (Node-Tests), im Browser als window.BK.
// Song = { v:1, id, titel, ton:{r,moll}, takte, teile:{id:{name, ton, zeilen:[{notiz:[], el:[{p}|{a}|{pause:1}, t?: Takte]}]}}, ablauf:[{teil, halb?}] }
(() => {
  const N = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const node = typeof module !== "undefined";
  const { optimise } = node ? require("./powerchords.js") : window;
  const { zerlege, kapo } = node ? require("./akkorde.js") : window;
  const ton = (r, d) => N[(N.indexOf(r) + d + 120) % 12];
  const DUR = [[0, ""], [2, "m"], [4, "m"], [5, ""], [7, ""], [9, "m"], [11, "dim"]];
  const MOLL = [[0, "m"], [2, "dim"], [3, ""], [5, "m"], [7, "m"], [8, ""], [10, ""]];

  const leiter = (t) => (t.moll ? MOLL : DUR).map(([d]) => ton(t.r, d));
  function vorschlaege(t) {
    const l = leiter(t);
    const rest = N.map((_, d) => ton(t.r, d)).filter((x) => !l.includes(x));
    const akkorde = (t.moll ? MOLL : DUR).map(([d, a]) => ton(t.r, d) + a);
    if (t.moll) akkorde.push(ton(t.r, 7), ton(t.r, 5)); // V-Dur und IV-Dur, in Moll-Rocksongs üblich
    return { toene: [...l, ...rest], akkorde };
  }
  const verschiebe = (t, d) => ({ r: ton(t.r, d), moll: t.moll });

  // Ablauf zum Anzeigen: ab dem 2. Vorkommen ref, halb = erste Hälfte (aufgerundet)
  // ½ = erste Hälfte der Takte: halbe Zeilenzahl, bei ungerader Zahl die halbe Mittelzeile dazu
  const halbe = (zs) => { const h = Math.floor(zs.length / 2), r = zs.slice(0, h); if (zs.length % 2) r.push({ ...zs[h], el: zs[h].el.slice(0, Math.ceil(zs[h].el.length / 2)) }); return r; };
  function ablauf(song) {
    const gesehen = new Set();
    const r = song.ablauf.map((x, pos) => {
      const t = song.teile[x.teil];
      const ref = gesehen.has(x.teil);
      gesehen.add(x.teil);
      return { pos, id: x.teil, name: t.name, ton: t.ton || song.ton, zeilen: x.halb ? halbe(t.zeilen) : t.zeilen, ref, halb: !!x.halb, notiz: x.notiz || [] };
    });
    // Tonart nur zeigen, wenn sie von der Songtonart abweicht oder sich gegenüber dem Teil davor ändert
    const gleich = (a, b) => a.r === b.r && !a.moll === !b.moll;
    r.forEach((t, i) => { t.tonZeigen = !gleich(t.ton, song.ton) || !gleich(t.ton, i ? r[i - 1].ton : song.ton); });
    return r;
  }
  function lagen(song, modus) {
    const seq = ablauf(song).flatMap((t) => t.zeilen.flatMap((z) => z.el.filter((e) => e.p).map((e) => e.p)));
    return seq.length ? optimise(seq, modus) : {};
  }
  const imSong = (song) => [...new Set(Object.values(song.teile).flatMap((t) => t.zeilen.flatMap((z) => z.el.filter((e) => e.a).map((e) => e.a))))];

  // Bearbeiten: ändert song direkt. Ort = {pos (Index im Ablauf), z (Zeile), i (Element)};
  // ein Vorkommen bearbeiten heißt immer den Teil selbst bearbeiten (verknüpft).
  // Grenzen gelten im Editor wie beim Prüfen fremder Daten, sonst fiele ein großer Song beim Laden weg
  const G = { teile: 40, ablauf: 100, zeilen: 64, el: 32, notiz: 8 };
  const neueId = () => Math.random().toString(36).slice(2, 10);
  const kurz = (s, n) => String(s ?? "").trim().slice(0, n);
  const neuerSong = ({ titel, ton, takte = 4 }) => ({ v: 1, id: neueId(), titel: kurz(titel, 120), ton: { r: ton.r, moll: !!ton.moll }, takte, teile: {}, ablauf: [] });
  const teilId = (song) => { let id; do id = "t" + neueId(); while (song.teile[id]); return id; };
  const def = (song, pos) => song.teile[song.ablauf[pos].teil];
  const tausche = (a, i, j) => { if (j < 0 || j >= a.length) return i; [a[i], a[j]] = [a[j], a[i]]; return j; };
  const kopie = (x) => JSON.parse(JSON.stringify(x));

  function teilNeu(song, pos, name, ton = null) {
    if (Object.keys(song.teile).length >= G.teile || song.ablauf.length >= G.ablauf) return false;
    const id = teilId(song);
    song.teile[id] = { name: eindeutig(song, name), ton, zeilen: [{ notiz: [], el: [] }] };
    song.ablauf.splice(pos + 1, 0, { teil: id });
    return pos + 1;
  }
  function teilVerweis(song, pos, id, halb = false) {
    if (song.ablauf.length >= G.ablauf) return false;
    song.ablauf.splice(pos + 1, 0, halb ? { teil: id, halb: true } : { teil: id });
    return pos + 1;
  }
  function freierName(song, name) {
    const stamm = name.replace(/ \d+$/, "");
    const belegt = new Set(Object.values(song.teile).map((t) => t.name));
    let n = 2;
    while (belegt.has(`${stamm} ${n}`)) n++;
    return `${stamm} ${n}`;
  }
  // Namen von Teilen sind eindeutig: belegter Name bekommt eine Nummer („Verse 2“)
  const eindeutig = (song, name, ohne) => {
    const n = kurz(name, 24) || "Teil";
    return Object.entries(song.teile).some(([id, t]) => id !== ohne && t.name === n) ? freierName(song, n).slice(0, 24) : n;
  };
  // Ziehen: nach.i / nach.z / nach = Einfügestelle vor dem Herausnehmen
  function zieheEl(song, von, nach) {
    const zv = def(song, von.pos).zeilen[von.z], zn = def(song, nach.pos).zeilen[nach.z];
    if (!zv?.el[von.i] || !zn || (zv !== zn && zn.el.length >= G.el)) return false;
    const x = zv.el.splice(von.i, 1)[0];
    const i = Math.min(zv === zn && nach.i > von.i ? nach.i - 1 : nach.i, zn.el.length);
    zn.el.splice(i, 0, x);
    return { pos: nach.pos, z: nach.z, i };
  }
  function zieheZeile(song, von, nach) {
    const zv = def(song, von.pos).zeilen, zn = def(song, nach.pos).zeilen;
    if (!zv[von.z] || (zv !== zn && zn.length >= G.zeilen)) return false;
    const x = zv.splice(von.z, 1)[0];
    const z = Math.min(zv === zn && nach.z > von.z ? nach.z - 1 : nach.z, zn.length);
    zn.splice(z, 0, x);
    return { pos: nach.pos, z };
  }
  function zieheTeil(song, von, nach) {
    const a = song.ablauf;
    if (!a[von]) return von;
    const x = a.splice(von, 1)[0], j = Math.min(nach > von ? nach - 1 : nach, a.length);
    a.splice(j, 0, x);
    return j;
  }
  function teil(song, pos, aktion) {
    const a = song.ablauf, x = a[pos];
    if (!x) return pos;
    if (aktion === "hoch") return tausche(a, pos, pos - 1);
    if (aktion === "runter") return tausche(a, pos, pos + 1);
    if (aktion === "loeschen") {
      a.splice(pos, 1);
      if (!a.some((y) => y.teil === x.teil)) delete song.teile[x.teil];
      return Math.min(pos, a.length - 1);
    }
    if (aktion === "duplizieren" || aktion === "eigenstaendig") {
      if (Object.keys(song.teile).length >= G.teile || (aktion === "duplizieren" && a.length >= G.ablauf)) return false;
      const t = song.teile[x.teil], id = teilId(song);
      const zeilen = x.halb ? halbe(t.zeilen) : t.zeilen;
      song.teile[id] = { name: freierName(song, t.name), ton: t.ton ? { ...t.ton } : null, zeilen: kopie(zeilen) };
      if (aktion === "duplizieren") { a.splice(pos + 1, 0, { teil: id }); return pos + 1; }
      a[pos] = x.notiz?.length ? { teil: id, notiz: x.notiz } : { teil: id };
      return pos;
    }
    return pos;
  }
  // Akkorde und Tonart eines Teils um d Halbtöne verschieben (z. B. letzter Chorus höher); Schreibweise mit #
  function transponiere(song, pos, d) {
    const t = def(song, pos);
    for (const z of t.zeilen) z.el = z.el.map((x) => mitT(x.p ? { p: ton(x.p, d) } : x.a ? { a: kapo(x.a, -d, false) } : x, x));
    t.ton = verschiebe(t.ton || song.ton, d);
    if (t.ton.r === song.ton.r && t.ton.moll === song.ton.moll) t.ton = null; // wieder wie der Song
  }
  const teilHalb = (song, pos) => { const x = song.ablauf[pos]; if (x.halb) delete x.halb; else x.halb = true; };
  const teilName = (song, pos, name) => { if (kurz(name, 24)) def(song, pos).name = eindeutig(song, name, song.ablauf[pos].teil); };
  const teilTon = (song, pos, t) => { def(song, pos).ton = t ? { r: t.r, moll: !!t.moll } : null; };

  function zeile(song, o, aktion) {
    const zs = def(song, o.pos).zeilen, z = o.z;
    const ort = (z) => ({ pos: o.pos, z, i: 0 });
    if ((aktion === "neu" || aktion === "duplizieren") && zs.length >= G.zeilen) return false;
    if (aktion === "neu") { // an der Marke teilen (wie Enter im Text); ohne Marke leere Zeile
      const rest = zs[z] && o.i !== undefined ? zs[z].el.splice(o.i) : [];
      zs.splice(z + 1, 0, { notiz: [], el: rest });
      return ort(z + 1);
    }
    if (!zs[z]) return ort(z);
    if (aktion === "hoch") return ort(tausche(zs, z, z - 1));
    if (aktion === "runter") return ort(tausche(zs, z, z + 1));
    if (aktion === "duplizieren") { zs.splice(z + 1, 0, kopie(zs[z])); return ort(z + 1); }
    if (aktion === "loeschen") { zs.splice(z, 1); return ort(Math.max(0, z - 1)); }
    return ort(z);
  }
  function umschalten(n, text) {
    const t = kurz(text, 24);
    if (!t) return;
    const k = n.indexOf(t);
    if (k >= 0) n.splice(k, 1); else if (n.length < G.notiz) n.push(t); else return false;
  }
  const notiz = (song, o, text) => umschalten(def(song, o.pos).zeilen[o.z].notiz, text);
  // Notiz am Vorkommen eines Teils (z. B. letzter Chorus „2x“), nicht am Teil selbst
  const teilNotiz = (song, pos, text) => { const x = song.ablauf[pos]; const r = umschalten((x.notiz ||= []), text); if (!x.notiz.length) delete x.notiz; return r; };
  // gültiges Element oder null; fremde Felder fallen weg
  const laengeOk = (t) => typeof t === "number" && t >= 0.5 && t <= 16 && Number.isInteger(t * 2); // in halben Takten
  const mitT = (x, w) => (x && laengeOk(w?.t) ? { ...x, t: w.t } : x);
  const element = (w) => mitT(w?.pause ? { pause: 1 } : N.includes(w?.p) ? { p: w.p } : typeof w?.a === "string" && w.a.length <= 16 && zerlege(w.a) ? { a: w.a } : null, w);
  // Takte einer Zeile: feste Längen (t) zuerst, der Rest gleichmäßig auf die übrigen Akkorde. k = Spalten pro Takt
  function laengen(z, takte) {
    const T = z.notiz.includes("½") ? takte / 2 : takte;
    const fest = z.el.reduce((s, x) => s + (x.t || 0), 0), n = z.el.filter((x) => !x.t).length;
    let je = n ? (T - fest) / n : 0, aus = fest > T ? "zuviel" : "ok";
    if (n && je <= 0) { je = 0.5; aus = "zuviel"; }
    if (aus === "ok" && n && !Number.isInteger(je * 2)) aus = "unklar"; // z. B. 3 Akkorde in 4 Takten
    const l = z.el.map((x) => x.t || je), frei = n ? 0 : Math.max(0, T - fest);
    const k = aus === "unklar" ? 2 * n : 2;
    return { T, l, frei, k, aus };
  }
  function el(song, o, aktion, wert) {
    const e = def(song, o.pos).zeilen[o.z].el, i = o.i;
    const ort = (i) => ({ pos: o.pos, z: o.z, i });
    if (aktion === "einfuegen" || aktion === "ersetzen") {
      const w = element(wert);
      if (!w) return false;
      if (aktion === "einfuegen" && e.length >= G.el) return false;
      if (aktion === "einfuegen") { e.splice(i, 0, w); return ort(i + 1); }
      if (e[i]) e[i] = mitT(w, e[i]); // Länge bleibt beim Ersetzen
      return ort(i);
    }
    if (aktion === "laenge") { if (!e[i] || (wert !== null && !laengeOk(wert))) return false; if (wert === null) delete e[i].t; else e[i].t = wert; return ort(i); }
    if (aktion === "duplizieren") { if (!e[i] || e.length >= G.el) return false; e.splice(i + 1, 0, { ...e[i] }); return ort(i + 1); }
    if (aktion === "links") return ort(tausche(e, i, i - 1));
    if (aktion === "rechts") return ort(tausche(e, i, i + 1));
    if (aktion === "loeschen") { e.splice(i, 1); return ort(Math.min(i, e.length)); }
    return ort(i);
  }
  // Rückgängig: Stände als JSON, höchstens max Schritte
  function verlauf(max = 50) {
    const zurueckS = [], vorS = [];
    const holen = (von, nach, song) => { if (!von.length) return null; nach.push(JSON.stringify(song)); return JSON.parse(von.pop()); };
    return {
      merke(song) { zurueckS.push(typeof song === "string" ? song : JSON.stringify(song)); if (zurueckS.length > max) zurueckS.shift(); vorS.length = 0; },
      zurueck: (song) => holen(zurueckS, vorS, song),
      vor: (song) => holen(vorS, zurueckS, song),
    };
  }

  // Fremde Daten (Link, Speicher): neues Objekt nur aus bekannten Feldern; zu groß → null
  const tonOk = (t) => (t && N.includes(t.r) ? { r: t.r, moll: !!t.moll } : null);
  function pruefe(o) {
    if (!o || o.v !== 1 || !o.teile || typeof o.teile !== "object" || !Array.isArray(o.ablauf)) return null;
    const ton = tonOk(o.ton);
    const ids = Object.keys(o.teile);
    if (!ton || ids.length > G.teile || o.ablauf.length > G.ablauf) return null;
    const teile = {};
    for (const id of ids) {
      const t = o.teile[id];
      if (!/^[a-z0-9]{1,12}$/i.test(id) || !t || !Array.isArray(t.zeilen) || t.zeilen.length > G.zeilen) return null;
      const zeilen = [];
      for (const z of t.zeilen) {
        if (!z || !Array.isArray(z.el) || z.el.length > G.el || (z.notiz && (!Array.isArray(z.notiz) || z.notiz.length > G.notiz))) return null;
        zeilen.push({ notiz: (z.notiz || []).filter((n) => typeof n === "string").map((n) => kurz(n, 24)).filter(Boolean), el: z.el.map(element).filter(Boolean) });
      }
      teile[id] = { name: kurz(t.name, 24) || "Teil", ton: tonOk(t.ton), zeilen };
    }
    const ablauf = o.ablauf.filter((x) => x && typeof x.teil === "string" && Object.hasOwn(teile, x.teil)).map((x) => {
      const y = x.halb ? { teil: x.teil, halb: true } : { teil: x.teil };
      const n = Array.isArray(x.notiz) ? x.notiz.filter((t) => typeof t === "string").map((t) => kurz(t, 24)).filter(Boolean).slice(0, G.notiz) : [];
      if (n.length) y.notiz = n;
      return y;
    });
    for (const id of Object.keys(teile)) if (!ablauf.some((x) => x.teil === id)) delete teile[id];
    const takte = Number.isInteger(o.takte) && o.takte >= 1 && o.takte <= 16 ? o.takte : 4;
    return { v: 1, id: typeof o.id === "string" && /^[a-z0-9]{1,12}$/i.test(o.id) ? o.id : neueId(), titel: kurz(o.titel, 120) || "Ohne Titel", ton, takte, teile, ablauf };
  }
  const strom = (daten, t) => new Response(new Blob([daten]).stream().pipeThrough(t)).arrayBuffer();
  const MAXCODE = 20000, MAXROH = 300000;
  const teilenOk = (code) => !!code && code.length <= MAXCODE;
  async function kodiere(song) {
    const b = new Uint8Array(await strom(JSON.stringify(song), new CompressionStream("deflate-raw")));
    let s = "";
    for (const x of b) s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function dekodiere(code) {
    try {
      if (!teilenOk(code)) return null;
      const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
      const b = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const leser = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const teile = []; let n = 0;
      for (let x; !(x = await leser.read()).done; ) {
        if ((n += x.value.byteLength) > MAXROH) { leser.cancel(); return null; } // nicht erst alles entpacken
        teile.push(x.value);
      }
      return pruefe(JSON.parse(new TextDecoder().decode(await new Blob(teile).arrayBuffer())));
    } catch (e) {
      return null;
    }
  }

  const api = { laengen, halbe, teilHalb, zieheEl, zieheZeile, zieheTeil, teilenOk, teilNotiz, transponiere, pruefe, kodiere, dekodiere, N, leiter, vorschlaege, verschiebe, ablauf, lagen, imSong, zerlege, neuerSong, teilNeu, teilVerweis, teil, teilName, teilTon, zeile, notiz, el, element, verlauf };
  if (node) module.exports = api; else window.BK = api;
})();
