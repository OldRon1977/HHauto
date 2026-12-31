#!/usr/bin/env node
/**
 * Layer gate.
 *
 * Imports in src/ only go down:
 *
 *   app -> ui, features -> mechanics -> game -> core
 *
 * ui and features do not import each other, and one feature does not import
 * another. core/ does not know the game; game/ is the only way to it.
 *
 * Counted per file:
 *
 *   outsideLayers  1 for a file that is in none of the layer folders. The
 *                  folders Module/, Service/, Helper/, ... are being emptied,
 *                  so no file is added there.
 *   upwardImport   imports a layer that is not below it, or a file outside
 *                  the layers. Only for files that are in a layer.
 *   storedKey      calls of getStoredValue & co. with a key, instead of a
 *                  handle from defineState
 *   webStorage     localStorage, sessionStorage
 *   gameWindow     unsafeWindow
 *   ajax           hh_ajax (getHHAjax, callGame), $.ajax, fetch, XMLHttpRequest
 *   location       window.location, reading and writing
 *   domQuery       $('selector') and document.querySelector & co.
 *   waiting        setTimeout, setInterval, sleep. Not randomPause and
 *                  afterRandomPause, the pause between two clicks: it paces,
 *                  it waits for nothing.
 *   clock          Date.now, new Date() without arguments, Math.random
 *
 * ALLOWED_IN names the layers a way belongs to; there it is not counted.
 *
 * The check reads the syntax, not the types. It does not see a selector that
 * reaches $() through a variable, nor .find() on an element.
 *
 * The frozen counts are in docs/reference/layer-baseline.json. A count above
 * its frozen value fails, and so does one below it: the baseline is refreshed
 * in the same commit, or the gain could be lost again unnoticed.
 *
 * Usage:
 *   node scripts/check-layers.mjs            # check mode (CI)
 *   node scripts/check-layers.mjs --update   # refresh the baseline. Counts may
 *                                            # move between files, no total may rise.
 *   node scripts/check-layers.mjs --update --allow-growth
 *                                            # only after merging main, whose
 *                                            # changes do not know the layers
 *
 * Exit codes:
 *   0  counts match the baseline
 *   1  a count differs, or --update would raise a total
 *   2  internal error (baseline missing, no files, ...)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = join(repoRoot, "src");
const baselinePath = join(repoRoot, "docs", "reference", "layer-baseline.json");

/** What a file of each layer may import, besides its own layer. */
const LAYERS = {
  core: [],
  game: ["core"],
  mechanics: ["core", "game"],
  features: ["core", "game", "mechanics"],
  ui: ["core", "game", "mechanics"],
  app: ["core", "game", "mechanics", "features", "ui"],
};

const ALLOWED_IN = {
  storedKey: ["core"],
  webStorage: ["core"],
  gameWindow: ["game"],
  ajax: ["game"],
  location: ["game"],
  // ui/ looks up the elements of the script's own menu and popups.
  domQuery: ["game", "ui"],
  // game/ waits for its own requests and before a navigation, nothing else.
  waiting: ["core", "game", "mechanics"],
  clock: ["core"],
};

const STORED_KEY_CALLS = new Set([
  "getStoredValue", "setStoredValue", "deleteStoredValue", "getStoredJSON", "getStoredArray",
]);
const AJAX_CALLS = new Set(["getHHAjax", "callGame", "fetch"]);
const WAITING_CALLS = new Set(["setTimeout", "setInterval", "sleep"]);
const DOM_QUERIES = new Set([
  "querySelector", "querySelectorAll", "getElementById",
  "getElementsByClassName", "getElementsByTagName", "getElementsByName",
]);
const GLOBAL_OBJECTS = new Set(["window", "document", "globalThis", "self", "unsafeWindow"]);

const fail = (code, message) => {
  console.error(`[layers] ${message}`);
  process.exit(code);
};

const toPosix = (path) => path.split(sep).join("/");
const total = (counts) => Object.values(counts).reduce((sum, n) => sum + n, 0);

/** Layer of a path relative to src/, or null. src/index.ts is the entry point. */
function layerOf(path) {
  if (path === "index.ts") return "app";
  const folder = path.split("/")[0];
  return path.includes("/") && Object.hasOwn(LAYERS, folder) ? folder : null;
}

function isImportAllowed(from, to) {
  const fromLayer = layerOf(from);
  const toLayer = layerOf(to);
  if (fromLayer === null) return true;
  if (toLayer === null) return false;
  if (fromLayer === "features" && toLayer === "features") {
    return from.split("/")[1] === to.split("/")[1];
  }
  return fromLayer === toLayer || LAYERS[fromLayer].includes(toLayer);
}

/** Path relative to src/ of a relative import, null for a package. */
function resolveImport(file, specifier) {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(dirname(file), specifier);
  const hit = [`${base}.ts`, base, join(base, "index.ts")].find((p) => p.endsWith(".ts") && existsSync(p));
  return toPosix(relative(srcRoot, hit ?? base));
}

/** The name behind `name(...)`, `x.name(...)` or `x?.name(...)`. */
function calledName(expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return null;
}

const isNamed = (node, ...names) => ts.isIdentifier(node) && names.includes(node.text);

/** True for a text that is a selector, false for HTML and for anything else. */
function isSelectorText(node) {
  if (ts.isStringLiteralLike(node)) return !node.text.trimStart().startsWith("<");
  if (ts.isTemplateExpression(node)) return !node.head.text.trimStart().startsWith("<");
  if (ts.isParenthesizedExpression(node)) return isSelectorText(node.expression);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    // The left end decides whether it is HTML; a variable there leaves it to the rest.
    let left = node.left;
    while (ts.isBinaryExpression(left)) left = left.left;
    if (ts.isStringLiteralLike(left) || ts.isTemplateExpression(left)) return isSelectorText(left);
    return isSelectorText(node.right);
  }
  return false;
}

/** True when the identifier is the global itself, not a member, key or declaration of that name. */
function isGlobalReference(node) {
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    let object = parent.expression;
    while (ts.isParenthesizedExpression(object) || ts.isAsExpression(object)) object = object.expression;
    return ts.isIdentifier(object) && GLOBAL_OBJECTS.has(object.text);
  }
  if (parent.name === node || parent.propertyName === node) return false;
  return !ts.isTypeReferenceNode(parent);
}

function countFile(file) {
  const path = toPosix(relative(srcRoot, file));
  const layer = layerOf(path);
  const counts = {};
  const add = (way) => {
    if (layer === null || !ALLOWED_IN[way]?.includes(layer)) counts[way] = (counts[way] ?? 0) + 1;
  };
  if (layer === null) add("outsideLayers");

  const addImport = (specifier) => {
    const target = resolveImport(file, specifier);
    if (target !== null && !isImportAllowed(path, target)) add("upwardImport");
  };

  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      addImport(node.moduleSpecifier.text);
      return;
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      addImport(node.argument.literal.text);
    }
    if (ts.isCallExpression(node)) {
      const { expression, arguments: args } = node;
      const name = calledName(expression);
      const object = ts.isPropertyAccessExpression(expression) ? expression.expression : null;
      if (expression.kind === ts.SyntaxKind.ImportKeyword && args[0] && ts.isStringLiteralLike(args[0])) {
        addImport(args[0].text);
      }
      if (STORED_KEY_CALLS.has(name)) add("storedKey");
      if (WAITING_CALLS.has(name)) add("waiting");
      if (AJAX_CALLS.has(name)) add("ajax");
      if (object && isNamed(object, "$", "jQuery") && ["ajax", "get", "post", "getJSON"].includes(name)) add("ajax");
      if (object && isNamed(object, "document") && DOM_QUERIES.has(name)) add("domQuery");
      if (isNamed(expression, "$", "jQuery") && args[0] && isSelectorText(args[0])) add("domQuery");
      if (object && isNamed(object, "Date") && name === "now") add("clock");
      if (object && isNamed(object, "Math") && name === "random") add("clock");
    }
    if (ts.isNewExpression(node) && isNamed(node.expression, "Date") && !node.arguments?.length) add("clock");
    if (ts.isIdentifier(node) && isGlobalReference(node)) {
      if (node.text === "localStorage" || node.text === "sessionStorage") add("webStorage");
      if (node.text === "unsafeWindow") add("gameWindow");
      if (node.text === "location") add("location");
      if (node.text === "XMLHttpRequest") add("ajax");
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.ESNext, true));
  return [path, counts];
}

function countAll() {
  const files = readdirSync(srcRoot, { recursive: true })
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".d.ts"))
    .map((name) => join(srcRoot, name));
  if (files.length === 0) fail(2, `no .ts files under ${srcRoot}`);
  return Object.fromEntries(files.map(countFile)
    .filter(([, counts]) => total(counts) > 0)
    .sort(([a], [b]) => (a < b ? -1 : 1)));
}

function sumUp(files) {
  const totals = Object.fromEntries(["outsideLayers", "upwardImport", ...Object.keys(ALLOWED_IN)].map((way) => [way, 0]));
  for (const counts of Object.values(files)) {
    for (const [way, n] of Object.entries(counts)) totals[way] = (totals[way] ?? 0) + n;
  }
  return totals;
}

const args = process.argv.slice(2);
const current = countAll();
const totals = sumUp(current);
const baseline = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, "utf8")).files : null;

if (args.includes("--update")) {
  const before = baseline && sumUp(baseline);
  const grown = before ? Object.keys(totals).filter((way) => totals[way] > (before[way] ?? 0)) : [];
  if (grown.length > 0 && !args.includes("--allow-growth")) {
    fail(1, `not updated, these totals would rise: ${grown.map((way) => `${way} ${before[way] ?? 0} -> ${totals[way]}`).join(", ")}`);
  }
  const note = "Generated by scripts/check-layers.mjs --update. Do not edit by hand.";
  // One line per file keeps the diff of a refresh readable.
  const lines = Object.entries(current).map(([path, counts]) => `    ${JSON.stringify(path)}: ${JSON.stringify(counts)}`);
  writeFileSync(baselinePath, `{\n  "note": ${JSON.stringify(note)},\n  "totals": ${JSON.stringify(totals)},\n  "files": {\n${lines.join(",\n")}\n  }\n}\n`);
  console.log(`[layers] baseline updated: ${JSON.stringify(totals)}`);
  process.exit(0);
}

if (baseline === null) fail(2, `no baseline at ${baselinePath}, create it with --update`);

const above = [];
const below = [];
for (const path of new Set([...Object.keys(baseline), ...Object.keys(current)])) {
  const was = baseline[path] ?? {};
  const is = current[path] ?? {};
  for (const way of new Set([...Object.keys(was), ...Object.keys(is)])) {
    const [from, to] = [was[way] ?? 0, is[way] ?? 0];
    if (from !== to) (to > from ? above : below).push(`  src/${path}  ${way} ${from} -> ${to}`);
  }
}

if (above.length > 0) {
  console.error(`[layers] FAIL: above the baseline\n${above.sort().join("\n")}`);
  console.error("[layers] What each count means and where the way belongs: head of scripts/check-layers.mjs.");
  console.error("[layers] Code that only moved to another file: npm run check:layers -- --update");
}
if (below.length > 0) {
  console.error(`[layers] ${above.length > 0 ? "" : "FAIL: "}below the baseline, keep the gain with: npm run check:layers -- --update\n${below.sort().join("\n")}`);
}
if (above.length + below.length > 0) process.exit(1);
console.log(`[layers] OK: ${JSON.stringify(totals)}`);
