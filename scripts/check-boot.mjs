#!/usr/bin/env node
// Startet das gebaute Skript in jsdom, auf einer nachgebauten Startseite.
//
// Warum: Jest lädt jede Datei einzeln und in anderer Reihenfolge als das
// Bundle. Benutzt eine Datei beim Laden eine Konstante, die in einem Zyklus
// noch nicht gesetzt ist, sind alle Tests grün und das Skript startet beim
// Nutzer nicht. Typecheck und Build sehen das auch nicht.
//
// Geprüft wird nur: Das Bundle lädt ohne Fehler, der Start läuft durch und das
// Menü steht auf der Seite. Die Seite ist konstruiert; ob Selektoren zum Spiel
// passen, zeigt nur die Live-Prüfung.
//
// Aufruf: node scripts/check-boot.mjs [datei]   (Vorgabe: HHAuto.user.js)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { JSDOM, VirtualConsole } = createRequire(require.resolve('jest-environment-jsdom'))('jsdom');

const file = process.argv[2] ?? 'HHAuto.user.js';
const WAIT_MS = 4000;
const errors = [];
const lines = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', (e) => {
    if (!/Not implemented/.test(e.message)) errors.push(e.detail?.stack ?? e.message);
});
for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    virtualConsole.on(level, (...args) => lines.push(args.map(String).join(' ')));
}

const energy = { amount: 0, max_regen_amount: 20, max_amount: 20, seconds_per_point: 1800, next_refresh_ts: 900 };
const dom = new JSDOM(`<!DOCTYPE html><html lang="en"><head></head>
<body id="hh_hentai" page="home"><div id="contains_all"><header></header><section></section></div></body></html>`, {
    url: 'https://www.hentaiheroes.com/home.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole,
});
const { window } = dom;
window.addEventListener('error', (e) => errors.push(e.error?.stack ?? e.message));
process.on('unhandledRejection', (e) => errors.push(e?.stack ?? String(e)));

const jQuery = require('jquery')(window);
const gmInfo = { scriptHandler: 'check-boot', version: '1', script: { name: 'HHAuto', version: 'check-boot' } };
Object.assign(window, {
    $: jQuery,
    jQuery,
    unsafeWindow: window,
    GM: { info: gmInfo },
    GM_info: gmInfo,
    GM_addStyle: (css) => {
        const style = window.document.createElement('style');
        style.textContent = css;
        window.document.head.appendChild(style);
        return style;
    },
    GM_registerMenuCommand: () => {},
    GM_unregisterMenuCommand: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {},
    server_now_ts: Math.floor(Date.now() / 1000),
    shared: {
        Hero: {
            infos: { id: 1, name: 'Player_1', level: 1, class: 1, questing: { id_world: 1, id_quest: 1, current_url: '/quest/1' } },
            currencies: { soft_currency: 0, hard_currency: 0 },
            energies: Object.fromEntries(['fight', 'kiss', 'challenge', 'worship', 'quest', 'drill'].map((k) => [k, { ...energy }])),
        },
        general: { hh_ajax: () => {} },
        GirlSalaryManager: { girlsMap: {} },
    },
});
window.localStorage.setItem('HHAuto_Setting_master', 'false');

try {
    window.eval(readFileSync(file, 'utf8'));
} catch (e) {
    errors.push(e?.stack ?? String(e));
}
await new Promise((resolve) => setTimeout(resolve, WAIT_MS));

const hasMenu = window.document.querySelector('#sMenu') !== null;
if (!hasMenu) errors.push('Das Menü (#sMenu) steht nach dem Start nicht auf der Seite.');
if (errors.length > 0) {
    console.error(`FEHLER  ${file} startet nicht sauber:`);
    for (const e of errors.slice(0, 5)) console.error(e.split('\n').slice(0, 6).join('\n'));
    console.error(`Letzte Logzeilen:\n${lines.slice(-5).map((l) => l.slice(0, 200)).join('\n')}`);
    process.exit(1);
}
console.log(`OK    ${file} startet, Menü vorhanden, ${lines.length} Logzeilen`);
process.exit(0);
