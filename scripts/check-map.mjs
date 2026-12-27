#!/usr/bin/env node
/**
 * Map gate.
 *
 * docs/map.md lists every feature with its summary, its files and the values
 * it stores. It is generated from src/features/, so it cannot drift; the gate
 * fails when the file is not what the code would generate.
 *
 * To be readable without running the script, a feature has to
 *
 *   - be a folder under src/features/, with a feature.ts in it
 *   - call defineFeature once in that file, with an object literal whose id
 *     (the name of the folder) and summary are plain texts
 *   - declare its values with defineState and an object literal whose key and
 *     kind are plain texts, or with defineCollectList and the key as a plain
 *     text.
 *
 * Usage:
 *   node scripts/check-map.mjs            # check mode (CI)
 *   node scripts/check-map.mjs --update   # write docs/map.md
 *
 * Exit codes:
 *   0  the map matches the code
 *   1  the map is out of date, or a feature breaks a rule above
 *   2  internal error (no feature found)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const featuresRoot = join(repoRoot, "src", "features");
const mapPath = join(repoRoot, "docs", "map.md");

const problems = [];

/** The name and the first argument of every call of one of the given functions. */
function findCalls(file, ...functionNames) {
  const found = [];
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && functionNames.includes(node.expression.text)) {
      found.push({ functionName: node.expression.text, argument: node.arguments[0] });
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ESNext, true));
  return found;
}

/** The stored value a call declares. defineCollectList gets the key alone, its lists are settings. */
function describeValue({ functionName, argument }, file) {
  const where = `${file}, ${functionName}`;
  if (functionName === "defineState") return { key: readText(argument, "key", where), kind: readText(argument, "kind", where) };
  if (argument && ts.isStringLiteralLike(argument)) return { key: argument.text, kind: "setting" };
  problems.push(`${where}: the key is not a plain text`);
  return { key: null, kind: "setting" };
}

/** The plain text of a property of an object literal, or null after noting the problem. */
function readText(declaration, property, where) {
  const properties = declaration && ts.isObjectLiteralExpression(declaration) ? declaration.properties : [];
  const assignment = properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === property);
  if (assignment && ts.isStringLiteralLike(assignment.initializer)) return assignment.initializer.text;
  problems.push(`${where}: ${property} is not a plain text`);
  return null;
}

const listSources = (folder) => readdirSync(join(featuresRoot, folder), { recursive: true })
  .filter((name) => name.endsWith(".ts"))
  .map((name) => name.split(sep).join("/"))
  .sort();

function describeFeature(folder) {
  const root = join(featuresRoot, folder);
  const where = `src/features/${folder}`;
  const files = listSources(folder);
  if (!files.includes("feature.ts")) {
    problems.push(`${where}: no feature.ts`);
    return "";
  }

  const manifests = findCalls(join(root, "feature.ts"), "defineFeature").map(({ argument }) => argument);
  if (manifests.length !== 1) {
    problems.push(`${where}/feature.ts: defineFeature is called ${manifests.length} times instead of once`);
    return "";
  }
  const id = readText(manifests[0], "id", `${where}/feature.ts`);
  const summary = readText(manifests[0], "summary", `${where}/feature.ts`);
  if (id !== null && id !== folder) problems.push(`${where}/feature.ts: id "${id}" is not the name of the folder`);

  const values = files.flatMap((name) => findCalls(join(root, name), "defineState", "defineCollectList")
    .map((call) => describeValue(call, `${where}/${name}`)));

  const lines = [`## ${folder}`, "", summary, "", `Files: ${files.map((name) => `\`${name}\``).join(", ")}`, ""];
  if (values.length === 0) lines.push("Stored values: none");
  else lines.push("| Stored value | Kind |", "| --- | --- |", ...values.map(({ key, kind }) => `| \`${key}\` | ${kind} |`));
  return lines.join("\n");
}

const entries = existsSync(featuresRoot) ? readdirSync(featuresRoot, { withFileTypes: true }) : [];
// Git does not know an empty folder, so one that is left over locally does not count.
const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  .filter((folder) => listSources(folder).length > 0).sort();
if (folders.length === 0) {
  console.error(`[map] no feature under ${featuresRoot}`);
  process.exit(2);
}
for (const entry of entries) {
  if (entry.name.endsWith(".ts")) problems.push(`src/features/${entry.name}: a file outside the feature folders`);
}

const sections = folders.map(describeFeature);
if (problems.length > 0) {
  console.error(`[map] FAIL:\n${problems.map((problem) => `  ${problem}`).join("\n")}`);
  console.error("[map] What a feature has to look like: head of scripts/check-map.mjs.");
  process.exit(1);
}

const map = `# Features

Generated from \`src/features/\` by \`npm run check:map -- --update\`. Do not edit by hand.

${sections.join("\n\n")}
`;

if (process.argv.includes("--update")) {
  writeFileSync(mapPath, map);
  console.log(`[map] written: ${folders.length} feature(s)`);
  process.exit(0);
}

// A checkout on Windows may have turned the line ends.
const current = existsSync(mapPath) ? readFileSync(mapPath, "utf8").replaceAll("\r\n", "\n") : null;
if (current !== map) {
  console.error(`[map] FAIL: docs/map.md ${current === null ? "is missing" : "is out of date"}, run: npm run check:map -- --update`);
  process.exit(1);
}
console.log(`[map] OK: ${folders.length} feature(s)`);
