import { test } from "node:test";
import assert from "node:assert/strict";
import { slug, parseEmbed, pickApple, pickChords, merge } from "../scripts/lib.mjs";

test("slug bereinigt feat., Apostrophe und Akzente", () => {
  assert.equal(slug("Teenager Liebe (feat. Axel Knabben)"), "teenager-liebe");
  assert.equal(slug("Friday I'm In Love"), "friday-im-in-love");
  assert.equal(slug("Måneskin"), "maneskin");
  assert.equal(slug("Die Ärzte"), "die-arzte");
});

const embed = (list) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { x: { trackList: list } } })}</script>`;

test("parseEmbed liest Titel, ersten Artist und Track-Link", () => {
  assert.deepEqual(parseEmbed(embed([{ title: "A", subtitle: "X,\u00a0Y", uri: "spotify:track:abc" }])), [
    { titel: "A", artist: "X", spotify: "https://open.spotify.com/track/abc" },
  ]);
});

test("parseEmbed wirft bei kaputter Seite", () => {
  assert.throws(() => parseEmbed("<html></html>"));

});

test("pickApple nimmt nur passenden Titel und Artist, ohne &uo=", () => {
  const r = [
    { trackName: "Song (Cover)", artistName: "X", trackViewUrl: "u1" },
    { trackName: "song", artistName: "x", trackViewUrl: "https://music.apple.com/de/album/s/1?i=2&uo=4" },
  ];
  assert.equal(pickApple(r, "Song", "X"), "https://music.apple.com/de/album/s/1?i=2");
  assert.equal(pickApple([], "a", "b"), "");
});

test("pickChords: exakter Artist vor Artist mit Zusatz, fremder Artist nie", () => {
  const u = (a, n) => `https:\\/\\/tabs.ultimate-guitar.com\\/tab\\/${a}\\/geile-zeit-chords-${n}`;
  const alle = [u("rage", 1), u("juli-germany", 2), u("juli", 3)].join(" ");
  assert.equal(pickChords(alle, "Geile Zeit", "Juli"), "https://tabs.ultimate-guitar.com/tab/juli/geile-zeit-chords-3");
  assert.equal(pickChords([u("rage", 1), u("juli-germany", 2)].join(" "), "Geile Zeit", "Juli"), "https://tabs.ultimate-guitar.com/tab/juli-germany/geile-zeit-chords-2");
  assert.equal(pickChords(u("rage", 1), "Geile Zeit", "Juli"), "");
});

test("merge behält vorhandene Links und meldet nur neue Songs", () => {
  const tracks = [
    { titel: "Neu", artist: "N", spotify: "s1" },
    { titel: "Alt", artist: "A", spotify: "s2" },
  ];
  const { list, neu } = merge(tracks, new Map([["s2", { titel: "Alt", artist: "A", spotify: "s2", apple: "A", akkorde: "K" }]]));
  assert.equal(list[1].apple, "A");
  assert.equal(list[1].akkorde, "K");
  assert.equal(neu.length, 1);
  assert.equal(neu[0].spotify, "s1");
  assert.equal(list[0], neu[0]);
});

test("pickChords: fremder Artist mit gleichem Präfix zählt nicht", () => {
  const u = "https:\\/\\/tabs.ultimate-guitar.com\\/tab\\/rage-against-the-machine\\/killing-chords-1";
  assert.equal(pickChords(u, "Killing", "Rage"), "");
  assert.equal(pickChords(u.replace("rage-against-the-machine", "juli-anna"), "Killing", "Juli"), "");
});

test("slug macht ß zu ss", () => {
  assert.equal(slug("Straße"), "strasse");
});

test("parseEmbed: leere Playlist ist erlaubt, fehlende trackList nicht", () => {
  assert.deepEqual(parseEmbed(embed([])), []);
  assert.throws(() => parseEmbed(`<script id="__NEXT_DATA__" type="application/json">{"props":{}}</script>`));
});

test("merge: Feld mit null (Suche fehlgeschlagen) wird erneut gesucht, \"\" nicht", () => {
  const cache = new Map([
    ["s1", { spotify: "s1", apple: null, akkorde: "K" }],
    ["s2", { spotify: "s2", apple: "", akkorde: "" }],
  ]);
  const { list, neu } = merge([{ titel: "A", artist: "X", spotify: "s1" }, { titel: "B", artist: "Y", spotify: "s2" }], cache);
  assert.equal(neu.length, 1);
  assert.equal(neu[0].spotify, "s1");
  assert.equal(list[0].apple, null);
  assert.equal(list[0].akkorde, "K");
});
