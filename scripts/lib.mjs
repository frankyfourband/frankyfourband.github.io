// Reine Funktionen für den Playlist-Abgleich (ohne Netzwerk, testbar).

export const clean = (s) =>
  String(s ?? "")
    .replace(/\s*[([](feat|ft|with)\.?\s[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+[^-]*(remaster|version|live|edit)[^-]*$/i, "");

export const norm = (s) =>
  clean(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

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
  const list = find(JSON.parse(m[1])) ?? [];
  const tracks = list
    .filter((t) => /^spotify:track:[A-Za-z0-9]+$/.test(t.uri ?? ""))
    .map((t) => ({
      titel: String(t.title),
      artist: String(t.subtitle ?? "").replace(/ /g, " ").split(",")[0].trim(),
      spotify: `https://open.spotify.com/track/${t.uri.split(":")[2]}`,
    }));
  if (!tracks.length) throw new Error("Playlist leer oder nicht lesbar");
  return tracks;
}

export function pickApple(results, titel, artist) {
  const hit = (results ?? []).find((r) => r.trackViewUrl && norm(r.trackName) === norm(titel) && norm(r.artistName) === norm(artist));
  return hit ? hit.trackViewUrl.replace(/&uo=\d+/, "") : "";
}

export function pickChords(html, titel, artist) {
  const t = slug(titel), a = slug(artist);
  const links = [...String(html).replaceAll("\\/", "/").matchAll(/https:\/\/tabs\.ultimate-guitar\.com\/tab\/([a-z0-9-]+)\/([a-z0-9-]+)-chords-\d+/g)].filter((m) => m[2] === t);
  const hit = links.find((m) => m[1] === a) ?? links.find((m) => m[1].startsWith(a + "-"));
  return hit ? hit[0] : "";
}

export function merge(tracks, cache) {
  const neu = [];
  const list = tracks.map((t) => {
    const alt = cache.get(t.spotify);
    if (alt) return { ...t, apple: alt.apple ?? "", akkorde: alt.akkorde ?? "" };
    const e = { ...t, apple: "", akkorde: "" };
    neu.push(e);
    return e;
  });
  return { list, neu };
}
