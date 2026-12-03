import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { embedUrl } = createRequire(import.meta.url)("../assets/player.js");

test("embedUrl macht aus Spotify-Track den Player", () => {
  assert.equal(embedUrl("https://open.spotify.com/track/2QZ7WLBE8h2y1Y5Fb8RYbH"), "https://open.spotify.com/embed/track/2QZ7WLBE8h2y1Y5Fb8RYbH");
});

test("embedUrl ignoriert intl-Präfix und ?si=", () => {
  assert.equal(embedUrl("https://open.spotify.com/intl-de/track/2QZ7WLBE8h2y1Y5Fb8RYbH?si=abc"), "https://open.spotify.com/embed/track/2QZ7WLBE8h2y1Y5Fb8RYbH");
});

test("embedUrl macht aus Apple-Link den Player", () => {
  assert.equal(
    embedUrl("https://music.apple.com/de/album/the-emptiness-machine/1763113539?i=1763113541"),
    "https://embed.music.apple.com/de/album/the-emptiness-machine/1763113539?i=1763113541",
  );
});

test("embedUrl gibt null für Suchen, Akkorde und Leeres", () => {
  for (const u of ["https://open.spotify.com/search/Oft%20gesagt", "https://music.apple.com/de/search?term=x", "https://tabs.ultimate-guitar.com/tab/x", "", undefined]) {
    assert.equal(embedUrl(u), null, String(u));
  }
});
