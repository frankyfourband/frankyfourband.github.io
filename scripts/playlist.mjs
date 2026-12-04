// Gleicht Setliste und Ideen mit den Spotify-Playlists ab. Läuft in der GitHub Action (.github/workflows/playlist.yml).
import { readFile, writeFile } from "node:fs/promises";
import { clean, parseEmbed, pickApple, pickChords, merge, norm } from "./lib.mjs";

const LISTEN = [
  { playlist: "13xDBC5vOQUXIzQsKaEC7S", datei: new URL("../_data/songs.json", import.meta.url) },
  { playlist: "4qUzNrQgAL11xwl9ULb5rK", datei: new URL("../_data/ideen.json", import.meta.url) },
];
const UA = { "user-agent": "Mozilla/5.0 (X11; Linux x86_64)" };
const pause = () => new Promise((r) => setTimeout(r, 800));

async function holen(url, als = "json") {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return als === "json" ? r.json() : r.text();
}

async function apple(titel, artist) {
  const q = encodeURIComponent(`${clean(titel)} ${artist}`);
  const treffer = pickApple((await holen(`https://itunes.apple.com/search?country=de&entity=song&limit=25&term=${q}`)).results, titel, artist);
  if (treffer) return treffer;
  await pause();
  // Suche findet manchmal nur Cover → über die Songs des Künstlers
  const k = (await holen(`https://itunes.apple.com/search?country=de&entity=musicArtist&limit=5&term=${encodeURIComponent(artist)}`)).results.find((x) => norm(x.artistName) === norm(artist));
  if (!k) return "";
  await pause();
  const songs = (await holen(`https://itunes.apple.com/lookup?country=de&id=${k.artistId}&entity=song&limit=200`)).results;
  return pickApple(songs.filter((x) => x.wrapperType === "track"), titel, artist);
}

async function akkorde(titel, artist) {
  return pickChords(await holen(`https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(clean(titel))}`, "text"), titel, artist);
}

async function lesen(datei) {
  try {
    return JSON.parse(await readFile(datei, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
}

const alt = await Promise.all(LISTEN.map((l) => lesen(l.datei)));
const cache = new Map(alt.flat().map((e) => [e.spotify, e]));

// Erst beide Playlists lesen; schlägt eine fehl, bricht alles ab und nichts wird geschrieben.
const ergebnisse = [];
for (const l of LISTEN) ergebnisse.push(merge(parseEmbed(await holen(`https://open.spotify.com/embed/playlist/${l.playlist}`, "text")), cache));

const gesucht = new Map(); // gleicher neuer Song in beiden Listen nur einmal suchen
for (const { neu } of ergebnisse) {
  for (const e of neu) {
    if (!gesucht.has(e.spotify)) {
      const links = { apple: e.apple, akkorde: e.akkorde };
      for (const [feld, fn] of [["apple", apple], ["akkorde", akkorde]]) {
        if (links[feld] !== null) continue;
        try {
          await pause();
          links[feld] = await fn(e.titel, e.artist);
        } catch (err) {
          console.warn(`${feld} für „${e.titel}“: ${err.message}`);
        }
      }
      gesucht.set(e.spotify, links);
      const z = (v) => (v ? "✓" : v === null ? "Fehler, später nochmal" : "–");
      console.log(`gesucht: ${e.titel} – ${e.artist} | Apple ${z(links.apple)} | Akkorde ${z(links.akkorde)}`);
    }
    Object.assign(e, gesucht.get(e.spotify));
  }
}

for (const [i, l] of LISTEN.entries()) await writeFile(l.datei, JSON.stringify(ergebnisse[i].list, null, 2) + "\n");
console.log(LISTEN.map((l, i) => `${l.datei.pathname.split("/").pop()}: ${ergebnisse[i].list.length}`).join(", "));
