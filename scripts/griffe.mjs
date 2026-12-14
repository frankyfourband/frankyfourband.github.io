// Erzeugt assets/griffe.json aus chords-db (https://github.com/tombatossals/chords-db, MIT-Lizenz).
// Einmalig von Hand: npm pack @tombatossals/chords-db@0.5.1, entpacken, dann
//   node scripts/griffe.mjs <pfad>/package/lib/guitar.json
import { readFileSync, writeFileSync } from "node:fs";

const db = JSON.parse(readFileSync(process.argv[2], "utf8"));
const out = {};
for (const [key, liste] of Object.entries(db.chords)) {
  out[key.replace("sharp", "#")] = Object.fromEntries(
    liste.map((c) => [c.suffix, c.positions.map((p) => [p.frets, p.fingers, p.baseFret, p.barres])]),
  );
}
writeFileSync(new URL("../assets/griffe.json", import.meta.url), JSON.stringify(out));
