#!/usr/bin/env node
/**
 * Mutation test of the decisions: changes src/features/<name>/decide.ts in one
 * place at a time and runs the specs of the feature. A mutant that no spec
 * notices has survived. Nothing in src/ is written, see mutation-transformer.mjs.
 *
 *   npm run test:mutation                    all features
 *   npm run test:mutation -- league season   only these
 *   npm run test:mutation -- --decide-only   only decide.spec.ts, much faster
 *   npm run test:mutation -- --list          count the mutants, run nothing
 *
 * A first run without a mutant notes which spec file reaches which mutant.
 * Each mutant then runs against the tests that reach it, decide.spec.ts first,
 * until one fails. The work is split over a few processes.
 *
 * Not a gate: a survivor can be equivalent to the original, that needs a look.
 * The report is written to coverage/mutation/<name>.json.
 */
import { fork } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { instrument } from "./mutation-transformer.mjs";

const require = createRequire(import.meta.url);
const self = fileURLToPath(import.meta.url);
const root = resolve(dirname(self), "..");
const transformer = resolve(root, "scripts/mutation-transformer.mjs");
const reportDir = resolve(root, "coverage/mutation");

/**
 * Whether a spec file passes with this mutant, "" for none. Only the decide.ts
 * of this feature is changed: the numbers of the mutants start at 0 in every
 * file, and specs that load the pipeline load all of them.
 */
async function passes(name, spec, mutant, tests = null) {
    const { default: jestConfig } = await import("../jest.config.ts");
    const { runCLI } = require("jest");
    process.env.HHAUTO_MUTANT = String(mutant);
    process.env.HHAUTO_TESTS = tests ? JSON.stringify(tests) : "";
    const config = {
        ...jestConfig,
        rootDir: root,
        testEnvironment: resolve(root, "scripts/mutation-environment.mjs"),
        collectCoverage: false,
        coverageThreshold: undefined,
        transform: { [`/features/${name}/decide\\.ts$`]: transformer, ...jestConfig.transform },
    };
    // No `bail`: with it Jest ends this process at the first killed mutant.
    const { results } = await runCLI({
        config: JSON.stringify(config), runInBand: true, silent: true, reporters: [],
        runTestsByPath: true, watchman: false, _: [spec], $0: "jest",
    }, [root]);
    if (results.numTotalTestSuites !== 1) throw new Error(`${spec}: ${results.numTotalTestSuites} files run`);
    if (mutant === "" && !results.success) {
        throw new Error(`${spec} fails without a mutant\n${results.testResults[0].failureMessage}`);
    }
    return results.success;
}

/** The mutants a spec file reaches, each as [number, name of the test], "" outside of a test. */
async function findReached(name, spec) {
    const file = resolve(reportDir, `reached-${process.pid}.txt`);
    writeFileSync(file, "");
    process.env.HHAUTO_REACHED = file;
    await passes(name, spec, "");
    delete process.env.HHAUTO_REACHED;
    const reached = [...new Set(readFileSync(file, "utf8").split("\n").filter(Boolean))].map(line => JSON.parse(line));
    rmSync(file);
    return reached;
}

/** The selections of tests that pass without a mutant, so that a failure is due to the mutant. */
const soundSelections = new Map();

async function isSoundSelection(name, spec, tests) {
    const key = JSON.stringify([spec, tests]);
    if (!soundSelections.has(key)) {
        soundSelections.set(key, await passes(name, spec, "", tests).catch(() => false));
    }
    return soundSelections.get(key);
}

/**
 * First only the tests that reach the mutant. A mutant they do not notice has
 * to pass the whole files too: a test can depend on what an earlier one cached.
 */
async function isKilled({ name, specs, mutant }) {
    for (const { spec, tests } of specs) {
        if (tests && !await passes(name, spec, mutant, tests) && await isSoundSelection(name, spec, tests)) return true;
    }
    for (const { spec } of specs) if (!await passes(name, spec, mutant)) return true;
    return false;
}

if (process.send) {
    process.on("disconnect", () => process.exit());
    process.on("message", async task => {
        try {
            const result = task.kind === "reach" ? await findReached(task.name, task.spec) : await isKilled(task);
            process.send({ result });
        } catch (error) {
            process.send({ error: String(error.stack ?? error) });
        }
    });
} else {
    await main();
}

/** Runs the tasks on all workers, the results in the order of the tasks. */
function runAll(workers, tasks) {
    const results = [];
    let next = 0;
    return Promise.all(workers.map(worker => new Promise((done, fail) => {
        const step = () => {
            if (next >= tasks.length) { worker.removeAllListeners(); done(); return; }
            const index = next++;
            worker.once("message", ({ result, error }) => {
                if (error) { fail(new Error(error)); return; }
                results[index] = result;
                step();
            });
            worker.send(tasks[index]);
        };
        worker.once("exit", code => fail(new Error(`a worker ended with ${code}`)));
        step();
    }))).then(() => results);
}

async function main() {
    const args = process.argv.slice(2);
    const isDecideOnly = args.includes("--decide-only");
    const names = args.filter(arg => !arg.startsWith("--"));
    const known = readdirSync(resolve(root, "src/features")).filter(name => existsSync(resolve(root, "src/features", name, "decide.ts")));
    const unknown = names.filter(name => !known.includes(name));
    if (unknown.length > 0) throw new Error(`no decide.ts: ${unknown.join(", ")}`);

    const features = known.filter(name => names.length === 0 || names.includes(name)).map(name => {
        const path = resolve(root, "src/features", name, "decide.ts");
        const folder = resolve(root, "spec/features", name);
        const specs = (existsSync(folder) ? readdirSync(folder) : [])
            .filter(file => file.endsWith(".spec.ts") && (!isDecideOnly || file === "decide.spec.ts"))
            .sort((a, b) => Number(b === "decide.spec.ts") - Number(a === "decide.spec.ts"))
            .map(file => resolve(folder, file));
        return { name, specs, mutants: instrument(readFileSync(path, "utf8"), path).mutants };
    });
    if (args.includes("--list")) {
        for (const { name, mutants } of features) console.log(`${name}: ${mutants.length}`);
        return;
    }

    mkdirSync(reportDir, { recursive: true });
    const startedAt = Date.now();
    const count = Math.max(1, availableParallelism() - 1);
    const workers = Array.from({ length: count }, () => fork(self, [], { execArgv: ["--no-warnings"] }));
    try {
        const reachTasks = features.flatMap(({ name, specs }) => specs.map(spec => ({ kind: "reach", name, spec })));
        const reached = await runAll(workers, reachTasks);
        console.log(`${reachTasks.length} spec files pass without a mutant, ${Math.round((Date.now() - startedAt) / 1000)} s`);

        for (const { name, mutants } of features) {
            const tasks = mutants.map(({ id, isLoadTime }) => ({
                kind: "mutant", name, mutant: id,
                specs: reachTasks.flatMap((task, index) => {
                    if (task.name !== name) return [];
                    const tests = reached[index].filter(([mutant]) => mutant === id).map(([, test]) => test);
                    if (tests.length === 0) return [];
                    return [{ spec: task.spec, tests: isLoadTime || tests.includes("") ? null : tests }];
                }),
            }));
            const killed = await runAll(workers, tasks);
            const survivors = mutants.flatMap((mutant, index) =>
                killed[index] ? [] : [{ ...mutant, isReached: tasks[index].specs.length > 0 }]);
            console.log(`${name}: ${mutants.length - survivors.length} of ${mutants.length} killed`);
            const short = text => text.replace(/\s+/g, " ").slice(0, 90);
            for (const { line, from, to, isReached } of survivors) {
                console.log(`  ${line}${isReached ? "" : " (not reached)"}: ${short(from)}  ->  ${short(to)}`);
            }
            writeFileSync(resolve(reportDir, `${name}.json`), JSON.stringify({ total: mutants.length, survivors }, null, 2));
        }
        console.log(`${Math.round((Date.now() - startedAt) / 1000)} s`);
    } finally {
        for (const worker of workers) worker.kill();
    }
}
