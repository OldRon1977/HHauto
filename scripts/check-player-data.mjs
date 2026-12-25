#!/usr/bin/env node
// Prüft, dass keine echten Spielerkennungen im Repository landen.
//
// Warum: zweimal ist genau das passiert -- mitgeschnittenes Spiel-JSON wurde
// als Fixture committet und eine Messnotiz nannte das Konto, auf dem gemessen
// wurde. Beides stand danach in einem öffentlichen Repo und war nur noch
// durch einen History-Rewrite herauszubekommen.
//
// Eine Kontonummer ist eine Zahl; von einer beliebigen Zahl lässt sich nicht
// beweisen, dass sie keine ist. Prüfbar ist die Form, in der solche Daten
// hereinkommen: die Schlüssel des Spiel-JSON und die Prosa der Messnotizen.
// Diese Datei enthält deshalb keine einzige echte Kennung -- sie prüft
// Schlüssel, nicht Werte.
//
// Die Formprüfung hat eine Lücke: eine nackte Kennung ohne solchen Schlüssel
// kommt durch. Wer seine eigenen Kennungen kennt, kann zusätzlich auf den
// *Wert* prüfen lassen -- ohne dass eine davon je ins Repo kommt. Die Liste
// wird zur Laufzeit von außerhalb gelesen (siehe privateValues unten) und
// weder ausgegeben noch protokolliert; ein Fund nennt Datei, Zeile und die
// Position in der Liste, nie den Wert. Ohne konfigurierte Liste verhält sich
// das Skript wie zuvor, damit ein fremder Klon und die CI unverändert laufen.
//
// Regel: Fixtures tragen nur Platzhalter-Identitäten. Das eigene Konto ist 1,
// fremde Spieler sind 1000 aufwärts, Namen sind Player_N. Genau so lagen
// hero-armor.json und die Nicknames schon vorher.
//
// Aufruf:
//   node scripts/check-player-data.mjs            # alle getrackten Dateien
//   node scripts/check-player-data.mjs --staged   # nur der Commit-Inhalt (Hook)
//   node scripts/check-player-data.mjs --message <datei>   # Commit-Nachricht
//   node scripts/check-player-data.mjs --push     # jeder neue Commit (pre-push, liest stdin)
//
// Dazu zwei Prüfungen, die ohne Kennungsliste greifen:
//   - JSON: ein Block, der eine Person beschreibt (hero, player, opponent ...),
//     trägt nur Platzhalter in id und name.
//   - Pfade: nur Orte und Dateitypen aus ALLOWED_PATHS dürfen ins Repo. HAR,
//     Logs, Dumps und Bilder außerhalb von screenshots/ gehören nie hinein.
//
// Eigene Kennungen zusätzlich als Wert prüfen (alles optional):
//   HHAUTO_PRIVATE_IDS="123456 7890"        # direkt, getrennt durch , ; oder Leerraum
//   HHAUTO_PRIVATE_IDS_FILE=<pfad>          # eine Kennung je Zeile, # ist Kommentar
//   sonst $HHAUTO_HOME/private-ids.txt bzw. ~/.config/hhauto/private-ids.txt
//
// Exit: 0 sauber, 1 Fund, 2 interner Fehler.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';

const staged = process.argv.includes('--staged');
const push = process.argv.includes('--push');
// Die Nachricht ist der zweite Weg nach draußen: sie steht im Repo, in der
// Release-Übersicht und in jedem Klon, und keine Datei-Prüfung sieht sie.
const messageFile = process.argv.includes('--message')
    ? process.argv[process.argv.indexOf('--message') + 1]
    : null;

// Erlaubte Platzhalter: 1 für das eigene Konto, 1000-1999 für fremde Spieler.
const idIsPlaceholder = (n) => n === 1 || (n >= 1000 && n <= 1999);
const nickIsPlaceholder = (s) => /^Player_\d+$/.test(s);

// Schlüssel, die eine Person benennen. Quoted wie im JSON und unquoted wie in
// einem TS-Objektliteral; der Wert muss eine Zahl sein, damit `girl.id_member`
// im Code nicht anschlägt.
const ID_KEYS = ['id_member', 'id_player', 'member_id', 'id_user', 'id_hero'];
const idPattern = new RegExp(`"?(${ID_KEYS.join('|')})"?\\s*:\\s*(\\d+)`, 'g');
const nickPattern = /"?nicknames?"?\s*:\s*"([^"]*)"/g;
// Messnotizen: "Account 12345", "Konto 12345", "account id 12345" -- die Form,
// in der die Kennung in die Dokumentation kam. Die Zahl muss direkt am Wort
// hängen: "Klein-Account-Test (kein 2400-girls-Konto)" in ADR-003 meint eine
// Mädchenzahl und ist kein Fund.
const prosePattern = /\b(account|konto)\b(?:[ -]?(?:id|nr\.?|#))?[\s:#-]{0,3}(\d{4,})\b/gi;

/**
 * Die privat hinterlegten Kennungen, als Suchmuster.
 *
 * Reihenfolge der Quellen: HHAUTO_PRIVATE_IDS, dann HHAUTO_PRIVATE_IDS_FILE,
 * sonst $HHAUTO_HOME/private-ids.txt, ersatzweise ~/.config/hhauto/private-ids.txt.
 * Die Vorgabe liegt bewusst
 * außerhalb des Arbeitsverzeichnisses: eine Datei mit echten Kennungen im
 * Repo ist genau das, wovor dieses Skript schützen soll. Liegt der Pfad
 * trotzdem im Repo, muss git ihn ignorieren -- sonst bricht das Skript ab,
 * statt die Datei stillschweigend mitzuprüfen und später mitzucommitten.
 *
 * Kürzer als vier Zeichen wird verworfen: "42" steht in jeder zweiten Datei,
 * und ein Tor, das bei jedem Lauf anschlägt, wird abgeschaltet.
 */
function privateValues() {
    const fromEnv = process.env.HHAUTO_PRIVATE_IDS;
    const fileEnv = process.env.HHAUTO_PRIVATE_IDS_FILE;
    // HHAUTO_HOME zeigt auf das lokale Harness-Verzeichnis, falls eines
    // existiert; sonst ein neutraler Ort unter .config.
    const home = process.env.HHAUTO_HOME && process.env.HHAUTO_HOME.trim()
        ? resolve(process.env.HHAUTO_HOME.trim())
        : join(homedir(), '.config', 'hhauto');
    const fallback = join(home, 'private-ids.txt');

    let raw = null;
    let source = null;
    if (fromEnv && fromEnv.trim()) {
        raw = fromEnv;
        source = 'HHAUTO_PRIVATE_IDS';
    } else {
        const path = fileEnv && fileEnv.trim() ? resolve(fileEnv.trim()) : fallback;
        const inRepo = !relative(process.cwd(), path).startsWith('..') && !isAbsolute(relative(process.cwd(), path));
        if (inRepo) {
            let ignored = false;
            try {
                execFileSync('git', ['check-ignore', '-q', path], { stdio: 'ignore' });
                ignored = true;
            } catch { ignored = false; }
            if (!ignored) {
                console.error(`ABBRUCH  ${path} liegt im Repo und wird von git nicht ignoriert.`);
                console.error('Eine Datei mit echten Kennungen gehört nicht in den Baum. Lege sie außerhalb ab');
                console.error('oder trage sie in .gitignore ein.');
                process.exit(2);
            }
        }
        if (!existsSync(path)) return { values: [], source: null };
        raw = readFileSync(path, 'utf8');
        source = path === fallback ? 'private-ids.txt' : 'HHAUTO_PRIVATE_IDS_FILE';
    }

    // Kommentare erst zeilenweise entfernen, dann trennen. Andersherum wird
    // aus "# eigene Kennungen" die Suche nach "eigene" und "Kennungen", und
    // das Tor meldet jede Datei, in der eines der Wörter vorkommt.
    const values = raw
        .split(/[\r\n]+/)
        .map((line) => line.replace(/#.*$/, ''))
        .flatMap((line) => line.split(/[,;\s]+/))
        .map((v) => v.trim())
        .filter((v) => v && v.length >= 4);
    return { values: [...new Set(values)], source };
}

const { values: privateIds, source: privateIdSource } = privateValues();

/**
 * Ein Muster je Kennung. Reine Ziffernfolgen bekommen Wortgrenzen, sonst
 * meldet eine sechsstellige Kennung jede Zahl, in der sie als Teilstück
 * vorkommt. Alles andere wird als Teilstring gesucht, damit ein Name auch in
 * "Player: <name>" auffällt.
 */
const privatePatterns = privateIds.map((v) => {
    const quoted = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return /^\d+$/.test(v) ? new RegExp(`\\b${quoted}\\b`, 'g') : new RegExp(quoted, 'gi');
});

// Binärdateien und alles, was ohnehin nur generiert ist, bleiben draußen;
// HHAuto.user.js NICHT -- der gebaute Stand ist die Auslieferung, und die
// Kennung stand beim letzten Mal auch darin.
const SKIP = /^(coverage\/|node_modules\/|.*\.(png|jpg|jpeg|gif|webp|ico|zip|pdf|woff2?)$)/;

function git(args) {
    // stderr geschluckt: contentOf fragt auch nach Pfaden, die es im Index noch
    // nicht gibt, und deren Meldung ist keine für den Benutzer.
    return execFileSync('git', args, {
        encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    });
}

// Erlaubnisliste statt Sperrliste: ein unbekannter Ort fällt auf, bevor jemand
// daran denken muss, ihn zu verbieten.
const ALLOWED_PATHS = [
    /^(src|spec(?!\/fixtures\/))\/.+\.ts$/,
    /^src\/features\/[a-zA-Z]+\/README\.md$/,
    // Feste Liste, kein Muster: Testdaten werden konstruiert. Eine neue Datei
    // hier braucht einen Grund, warum sie nicht in der Spec stehen kann.
    /^spec\/fixtures\/(bdsm\/simulator-reference|event\/event-girls|market\/store-contents)\.json$/,
    /^data\/girls\/(README\.md|[a-z]+\.json)$/,
    /^spec\/.+\.js$/,
    /^docs\/.+\.(md|json)$/,
    /^scripts\/.+\.(mjs|js|json|md)$/,
    /^build\/.+$/,
    /^bonus-scripts\/[^/]+\.(user\.js|md)$/,
    /^screenshots\/(README\.md|debug-menu\.png|menu-button\.png|menu-open\.png)$/,
    /^\.github\/.+\.yml$/,
    /^\.githooks\/[^/]+$/,
    /^(\.gitignore|CHANGELOG\.md|README\.md|LICENSE|HHAuto\.user\.js|package(-lock)?\.json|knip\.json|tsconfig(\.jest)?\.json|(eslint|jest|webpack)\.config\.(mjs|ts|js))$/,
];

// Blöcke im Spiel-JSON, die eine Person beschreiben.
const PERSON_KEYS = /^(hero|player|opponent|member|user|fighter|heroes_fighter|opponent_fighter)$/i;

function scanJson(label, text) {
    let root;
    try { root = JSON.parse(text); } catch { return; }
    const walk = (node, key, where) => {
        if (Array.isArray(node)) { node.forEach((n, i) => walk(n, key, `${where}[${i}]`)); return; }
        if (!node || typeof node !== 'object') return;
        if (PERSON_KEYS.test(key)) {
            if (/^\d+$/.test(String(node.id ?? '')) && !idIsPlaceholder(Number(node.id))) {
                findings.push([label, where, 'id ist keine Platzhalter-Kennung (erlaubt: 1 oder 1000-1999)']);
            }
            if (typeof node.name === 'string' && node.name && !nickIsPlaceholder(node.name)) {
                findings.push([label, where, 'name ist kein Platzhalter (erlaubt: Player_N)']);
            }
        }
        for (const k of Object.keys(node)) walk(node[k], k, where ? `${where}.${k}` : k);
    };
    walk(root, '', '');
}

// Stammdaten der Mädchen sind Spieldaten. Was am Konto hängt (Besitz, Level,
// Grad, Splitter, Ausrüstung), hat hier keinen Platz -- deshalb eine
// Erlaubnisliste der Felder.
const GIRL_FIELDS = new Set(['id_girl','name','rarity','class','element','nb_grades','carac1','carac2','carac3','carac1_750','carac2_750','carac3_750','eye_color1','eye_color2','hair_color1','hair_color2','zodiac','figure','id_role']);

function scanGirls(label, text) {
    let girls;
    try { girls = JSON.parse(text); } catch { girls = null; }
    if (!Array.isArray(girls)) { findings.push([label, 0, 'keine lesbare Mädchenliste']); return; }
    const extra = new Set(girls.flatMap((g) => Object.entries(g ?? {})
        .filter(([k, v]) => !GIRL_FIELDS.has(k) || (v !== null && typeof v === 'object')).map(([k]) => k)));
    for (const k of extra) findings.push([label, 0, `Feld ${k} gehört nicht in die Stammdaten`]);
}

function scanFile(file, text, label = file) {
    if (!ALLOWED_PATHS.some((p) => p.test(file))) {
        findings.push([label, 0, 'Ort oder Dateityp steht nicht in ALLOWED_PATHS']);
    }
    if (privatePatterns.some((p) => new RegExp(p.source, 'i').test(file))) {
        findings.push(['(Dateiname)', 0, 'ein Dateiname enthält eine privat hinterlegte Kennung']);
        return;
    }
    if (SKIP.test(file) || text === null || text.includes('\0')) return;
    scan(label, text, file.endsWith('.md'));
    if (file.endsWith('.json')) scanJson(label, text);
    if (/^data\/girls\/.+\.json$/.test(file)) scanGirls(label, text);
}

/**
 * Jeder Commit, den dieser Push neu nach GitHub bringt: Dateien, Nachricht,
 * Branchname. Ein Fund, den ein späterer Commit wieder entfernt, zählt mit --
 * in der Historie bleibt er öffentlich.
 */
function scanPush() {
    const only = process.env.HHAUTO_PUSH_ONLY;
    for (const line of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
        const [, localSha, remoteRef] = line.split(' ');
        if (only && remoteRef !== `refs/heads/${only}`) {
            findings.push(['Push', 0, `nur der Branch ${only} ist hier erlaubt`]);
        }
        scan('Branchname', remoteRef, true);
        if (/^0+$/.test(localSha)) continue;
        for (const sha of git(['rev-list', localSha, '--not', '--remotes=origin']).split('\n').filter(Boolean)) {
            const at = sha.slice(0, 8);
            scan(`Nachricht von ${at}`, git(['log', '-1', '--format=%B', sha]), true);
            const names = git(['diff-tree', '--root', '-r', '-m', '--no-commit-id', '--name-only', '-z', '--diff-filter=ACMRT', sha]);
            for (const file of new Set(names.split('\0').filter(Boolean))) {
                scanFile(file, git(['show', `${sha}:${file}`]), `${at}:${file}`);
            }
        }
    }
}

function fileList() {
    const out = staged
        ? git(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMRT'])
        : git(['ls-files', '-z']);
    return out.split('\0').filter(Boolean);
}

function contentOf(path) {
    try {
        // Im Hook den Index lesen, nicht den Arbeitsbaum: was im Index steht,
        // ist das, was der Commit trägt. Im vollen Lauf die Platte, damit auch
        // eine gerade erst hinzugefügte Datei geprüft wird.
        return staged ? git(['show', `:${path}`]) : readFileSync(path, 'utf8');
    } catch {
        return null; // gelöscht, oder nicht lesbar
    }
}

function lineOf(text, index) {
    return text.slice(0, index).split('\n').length;
}

const findings = [];

function scan(label, text, prose) {
    for (const m of text.matchAll(idPattern)) {
        if (!idIsPlaceholder(Number(m[2]))) {
            findings.push([label, lineOf(text, m.index), `${m[1]} ist keine Platzhalter-Kennung (erlaubt: 1 oder 1000-1999)`]);
        }
    }
    for (const m of text.matchAll(nickPattern)) {
        if (!nickIsPlaceholder(m[1])) {
            findings.push([label, lineOf(text, m.index), 'nickname ist kein Platzhalter (erlaubt: Player_N)']);
        }
    }
    if (prose) {
        for (const m of text.matchAll(prosePattern)) {
            findings.push([label, lineOf(text, m.index), 'nennt eine Kontonummer']);
        }
    }
    // Der Wert selbst, egal in welcher Form er dasteht. Die Meldung nennt die
    // Position in der Liste, nicht den Wert -- sonst stünde die Kennung im
    // Terminal, im CI-Protokoll und in jedem Screenshot davon.
    privatePatterns.forEach((pattern, index) => {
        pattern.lastIndex = 0;
        for (const m of text.matchAll(pattern)) {
            findings.push([label, lineOf(text, m.index), `enthält die privat hinterlegte Kennung Nr. ${index + 1}`]);
        }
    });
}

if (messageFile) {
    scan('Commit-Nachricht', readFileSync(messageFile, 'utf8'), true);
} else if (push) {
    scanPush();
} else for (const file of fileList()) {
    scanFile(file, contentOf(file));
}

if (findings.length > 0) {
    for (const [file, line, why] of findings) {
        console.error(`FUND  ${file}:${line}  ${why}`);
    }
    console.error(`\n${findings.length} Fund(e). Mitschnitte werden beim Aufnehmen anonymisiert:`);
    console.error('eigenes Konto -> 1, fremde Spieler -> 1000 aufwärts, Namen -> Player_N.');
    console.error('Der Wert gehört auch nicht in die Commit-Nachricht oder den PR-Text.');
    process.exit(1);
}

const scope = push ? 'in den neuen Commits' : messageFile ? 'in der Commit-Nachricht' : staged ? 'im Commit' : 'in den getrackten Dateien';
// Ob die Wertprüfung lief, gehört in die Ausgabe: ein grünes Tor, das nur die
// Form geprüft hat, sagt weniger als eines, das auch die Werte kannte.
const valueNote = privateIds.length > 0
    ? `, ${privateIds.length} private Kennung(en) aus ${privateIdSource} mitgeprüft`
    : ' (nur Form -- keine privaten Kennungen hinterlegt)';
console.log(`OK    keine echten Spielerkennungen ${scope}${valueNote}`);
