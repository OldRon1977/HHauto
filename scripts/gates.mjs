#!/usr/bin/env node
// Alle Tore nebeneinander. Die Tore hängen nicht voneinander ab; nacheinander
// kostet der Lauf die Summe, so nur das langsamste.
//
//   npm run gates             alle Tore
//   npm run gates -- --quick  ohne Tests und Build (während der Arbeit)
//
// Ausgegeben wird je Tor eine Zeile, bei einem Fehler dazu das Ende seiner
// Ausgabe. Exit 1, sobald ein Tor scheitert.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const quick = process.argv.includes('--quick');
const cores = availableParallelism();
// Drei Test-Teile mit je einem Viertel der Kerne, der Rest bleibt für
// Lint, Typecheck und Build.
const workers = Math.max(1, Math.floor(cores / 4));
const jest = (n) => `npx jest --shard=${n}/3 --maxWorkers=${workers} --coverage=false`;

const gates = {
    typecheck: 'npm run -s typecheck',
    lint: 'npm run -s lint:ci',
    cycles: 'npm run -s deps:circular:check',
    layers: 'npm run -s check:layers',
    'toplevel-key': 'npm run -s deps:toplevel-key',
    'gm-grants': 'npm run -s check:gm-grants',
    docs: 'npm run -s check:docs',
    headers: 'npm run -s check:headers',
    map: 'npm run -s check:map',
    'player-data': 'npm run -s check:player-data',
    ...(quick ? {} : { 'test 1/3': jest(1), 'test 2/3': jest(2), 'test 3/3': jest(3), 'build + boot': 'npm run -s build && node scripts/check-boot.mjs' }),
};

const run = ([name, command]) => new Promise((resolve) => {
    const start = Date.now();
    let output = '';
    const child = spawn(command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('close', (code) => {
        console.log(`${code === 0 ? 'OK    ' : 'FEHLER'}  ${name}  ${((Date.now() - start) / 1000).toFixed(0)} s`);
        resolve({ name, code, output });
    });
});

const failed = (await Promise.all(Object.entries(gates).map(run))).filter((r) => r.code !== 0);
for (const { name, output } of failed) {
    console.log(`\n--- ${name}\n${output.trim().split('\n').slice(-40).join('\n')}`);
}
process.exit(failed.length ? 1 : 0);
