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

// --- Namen in den READMEs der Features gegen src/ --------------------------
// Geprüft wird, was in Backticks steht und nach Code aussieht: Dateien,
// Schlüssel und Bezeichner. Die Tabelle "File" muss genau den Ordner nennen.
// Weitere Dokumente als Argument: node scripts/check-doc-drift.mjs docs/x.md
const files = fs.readdirSync('src', { recursive: true })
  .map(file => file.split(path.sep).join('/'))
  .filter(file => file.endsWith('.ts'));
const words = new Set(sources.flatMap(text => text.match(/[A-Za-z_$][\w$]*/g) ?? []));

function unknownNames(text) {
  const names = [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`([^`\n]+)`/g)].map(m => m[1]);
  return [...new Set(names)].filter(name => {
    if (/^[\w./-]+\.ts$/.test(name)) {
      const wanted = name.replace(/^(\.\/|src\/)/, '');
      return !files.some(file => file === wanted || file.endsWith(`/${wanted}`))
        && !fs.existsSync(name);
    }
    if (/^(Setting|Temp)_\w+$/.test(name)) return !known.has(name);
    if (/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*(\(\))?$/.test(name)) {
      return name.replace('()', '').split('.').some(part => !words.has(part));
    }
    return false;
  });
}

const drifted = [];
const features = fs.readdirSync('src/features');
for (const feature of features) {
  const readme = `src/features/${feature}/README.md`;
  if (!fs.existsSync(readme)) { drifted.push(`${readme} fehlt`); continue; }
  const text = read(readme);
  drifted.push(...unknownNames(text).map(name => `${readme}: ${name} gibt es in src/ nicht`));

  const table = text.match(/^\| File \|.*\n\|[-| ]+\n((?:\|.*(?:\n|$))*)/m);
  const listed = table
    ? table[1].split('\n').flatMap(row => [...(row.split('|')[1] ?? '').matchAll(/`([^`]+)`/g)].map(m => m[1]))
    : [];
  if (!table) { drifted.push(`${readme}: keine Tabelle "File"`); continue; }
  const present = files.filter(file => file.startsWith(`features/${feature}/`))
    .map(file => file.slice(`features/${feature}/`.length));
  drifted.push(...present.filter(file => !listed.includes(file)).map(file => `${readme}: ${file} fehlt in der Tabelle`));
  drifted.push(...listed.filter(file => !present.includes(file)).map(file => `${readme}: ${file} liegt nicht im Ordner`));
}
for (const file of process.argv.slice(2)) {
  drifted.push(...unknownNames(read(file)).map(name => `${file}: ${name} gibt es in src/ nicht`));
}
if (drifted.length) fail(`READMEs der Features: ${drifted.length} Abweichungen`, drifted.join('\n       '));
else ok(`READMEs der ${features.length} Features nennen nur, was es in src/ gibt`);

process.exit(failed ? 1 : 0);
