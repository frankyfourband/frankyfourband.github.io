// Reine Funktionen für den Playlist-Abgleich (ohne Netzwerk, testbar).

export const clean = (s) =>
  String(s ?? "")
    .replace(/\s*[([](feat|ft|with)\.?\s[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+[^-]*(remaster|version|live|edit)[^-]*$/i, "");

export const norm = (s) =>
  clean(s).toLowerCase().replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const slug = (s) => norm(s).replace(/ /g, "-");

// shortcut: liest Spotifys Embed-Seite (inoffiziell), bei Umbau hier anpassen oder auf Web-API mit Key wechseln.
export function parseEmbed(html) {
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error("Spotify-Seite ohne __NEXT_DATA__");
  const find = (o) => {
    if (!o || typeof o !== "object") return undefined;
    if (Array.isArray(o.trackList)) return o.trackList;
    for (const v of Object.values(o)) {
      const r = find(v);
      if (r) return r;
    }
  };
  const list = find(JSON.parse(m[1]));
  if (!list) throw new Error("Spotify-Seite ohne trackList");
  // shortcut: Embed-Seite liefert evtl. nur die ersten ~100 Songs; bei längeren Playlists auf Web-API umstellen.
  if (list.length >= 100) console.warn(`::warning::Playlist hat ${list.length} Songs – Spotify schneidet die Liste evtl. ab.`);
  const tracks = list
    .filter((t) => /^spotify:track:[A-Za-z0-9]+$/.test(t.uri ?? ""))
    .map((t) => ({
      titel: String(t.title),
      artist: String(t.subtitle ?? "").replace(/\u00a0/g, " ").split(",")[0].trim(),
      spotify: `https://open.spotify.com/track/${t.uri.split(":")[2]}`,
    }));
  return tracks; // leer ist erlaubt (z. B. Setliste nach dem Gig geleert)
}

export function pickApple(results, titel, artist) {
  const hit = (results ?? []).find((r) => r.trackViewUrl && norm(r.trackName) === norm(titel) && norm(r.artistName) === norm(artist));
  return hit ? hit.trackViewUrl.replace(/&uo=\d+/, "") : "";
}

// shortcut: liest den js-store der UG-Suchseite (inoffiziell), bei Umbau hier anpassen.
export function pickChords(html, titel, artist) {
  const m = /class="js-store" data-content="([^"]*)"/.exec(String(html));
  if (!m) throw new Error("UG-Seite ohne js-store"); // Fehler statt "" → nächster Lauf sucht erneut
  const ent = { quot: '"', amp: "&", lt: "<", gt: ">", "#039": "'" };
  const results = JSON.parse(m[1].replace(/&(quot|amp|lt|gt|#039);/g, (_, e) => ent[e]))?.store?.page?.data?.results ?? [];
  const t = slug(titel), a = slug(artist);
  // nur frei zugängliche Community-Chords, keine Pro/Official-Versionen
  const links = results
    .filter((r) => r.type === "Chords" && r.tab_access_type === "public" && !r.marketing_type)
    .map((r) => ({ r, m: /^https:\/\/tabs\.ultimate-guitar\.com\/tab\/([a-z0-9-]+)\/([a-z0-9-]+)-chords-\d+$/.exec(r.tab_url ?? "") }))
    .filter((x) => x.m && x.m[2] === t);
  let passend = links.filter((x) => x.m[1] === a);
  // Zusatz nur aus fester Liste (juli-germany), sonst würde „Rage“ auch rage-against-the-machine treffen
  if (!passend.length) passend = links.filter((x) => x.m[1].startsWith(a + "-") && /^(germany|band|de|ger|us|uk|\d+)$/.test(x.m[1].slice(a.length + 1)));
  // Bewertung nach Stimmen gewichtet: 5,0 bei 2 Stimmen soll nicht 4,8 bei 500 schlagen
  const score = ({ r }) => (Number(r.rating) || 0) * (Number(r.votes) || 0) / ((Number(r.votes) || 0) + 10);
  passend.sort((x, y) => score(y) - score(x));
  return passend.length ? passend[0].m[0] : "";
}

// apple/akkorde: Link, "" = nichts gefunden (nicht neu suchen), null = Suche fehlgeschlagen (nächster Lauf sucht erneut).
export function merge(tracks, cache) {
  const neu = [];
  const list = tracks.map((t) => {
    const alt = cache.get(t.spotify);
    const e = { ...t, apple: alt ? alt.apple ?? null : null, akkorde: alt ? alt.akkorde ?? null : null };
    if (e.apple === null || e.akkorde === null) neu.push(e);
    return e;
  });
  return { list, neu };
}
