// Song-Baukasten: reine Logik (Node-Tests), im Browser als window.BK.
// Song = { v:1, id, titel, ton:{r,moll}, takte, teile:{id:{name, ton, zeilen:[{notiz:[], el:[{p}|{a}|{pause:1}]}]}}, ablauf:[{teil, halb?}] }
(() => {
  const N = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const node = typeof module !== "undefined";
  const { optimise } = node ? require("./powerchords.js") : window;
  const { zerlege } = node ? require("./akkorde.js") : window;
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
  function ablauf(song) {
    const gesehen = new Set();
    return song.ablauf.map((x, pos) => {
      const t = song.teile[x.teil];
      const ref = gesehen.has(x.teil);
      gesehen.add(x.teil);
      return { pos, id: x.teil, name: t.name, ton: t.ton || song.ton, zeilen: x.halb ? t.zeilen.slice(0, Math.ceil(t.zeilen.length / 2)) : t.zeilen, ref, halb: !!x.halb };
    });
  }
  function lagen(song, modus) {
    const seq = ablauf(song).flatMap((t) => t.zeilen.flatMap((z) => z.el.filter((e) => e.p).map((e) => e.p)));
    return seq.length ? optimise(seq, modus) : {};
  }
  const imSong = (song) => [...new Set(Object.values(song.teile).flatMap((t) => t.zeilen.flatMap((z) => z.el.filter((e) => e.a).map((e) => e.a))))];

  const api = { N, leiter, vorschlaege, verschiebe, ablauf, lagen, imSong, zerlege };
  if (node) module.exports = api; else window.BK = api;
})();
