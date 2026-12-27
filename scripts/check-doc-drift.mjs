#!/usr/bin/env node
// Prüft die Dokumente, die Namen aus dem Code führen, gegen den Code.
//
// Eine Kopie einer Liste driftet: Die Schlüssel stehen deshalb nur in ihren
// Deklarationen, vollständig hält sie spec/app/stateRegistry.spec.ts fest.
// storage-keys.md erklärt einzelne davon und darf keinen nennen, den es nicht
// mehr gibt.
import fs from 'fs';
import path from 'path';

const read = p => fs.readFileSync(p, 'utf8');
let failed = 0;
const fail = (what, detail) => { console.error(`DRIFT ${what}\n       ${detail}`); failed++; };
const ok = what => console.log(`OK    ${what}`);

// --- Schlüssel in storage-keys.md gegen src/ ------------------------------
const doc = read('docs/reference/storage-keys.md');
const sources = fs.readdirSync('src', { recursive: true })
  .filter(file => file.endsWith('.ts'))
  .map(file => read(path.join('src', file)));

// Im Code zählt nur der Schlüssel als Text in Anführungszeichen, eine
// Erwähnung im Kommentar hält ihn nicht am Leben.
const known = new Set(sources.flatMap(text =>
  [...text.matchAll(/["']((?:Setting|Temp)_\w+)["']/g)].map(m => m[1])));
const documented = [...new Set([...doc.matchAll(/`((?:Setting|Temp)_\w+)`/g)].map(m => m[1]))];

const ghosts = documented.filter(key => !known.has(key));
if (documented.length === 0) {
  fail('storage-keys.md: kein einziger Schlüssel gefunden', 'Schreibweise geändert? Erwartet wird `Setting_x` oder `Temp_x`');
} else if (ghosts.length) {
  fail(`storage-keys.md: ${ghosts.length} Schlüssel gibt es in src/ nicht`,
       ghosts.slice(0, 8).join(', ') + (ghosts.length > 8 ? ' …' : ''));
} else ok(`storage-keys.md: alle ${documented.length} genannten Schlüssel stehen in src/`);

// --- Seiten-IDs: page-mapping.md darf keine eigene Liste führen -----------
const mapping = read('docs/reference/page-mapping.md');
const tableRows = [...mapping.matchAll(/^\|\s*pagesID\w+/gm)].length;
if (tableRows > 0) {
  fail('page-mapping.md führt wieder eine eigene Seiten-Tabelle',
       `${tableRows} Zeilen -- die Liste gehört in HHEnvVariables.ts, sonst driftet sie`);
} else ok('page-mapping.md kopiert die Seiten-Liste nicht');

process.exit(failed ? 1 : 0);
