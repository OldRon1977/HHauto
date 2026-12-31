/**
 * Puts every mutant of a source file into the file at once, each behind a
 * switch: `a < b` becomes `(__m(7)?(a <= b):(a < b))`. The environment variable
 * HHAUTO_MUTANT names the active one, so a file is compiled once, not once per
 * mutant. Used as a Jest transformer by scripts/mutation.mjs.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";

const K = ts.SyntaxKind;

const OPERATORS = {
    "<": ["<=", ">="], "<=": ["<", ">"], ">": [">=", "<="], ">=": [">", "<"],
    "===": ["!=="], "!==": ["==="], "==": ["!="], "!=": ["=="],
    "+": ["-"], "-": ["+"], "*": ["/"], "/": ["*"], "%": ["*"],
    "&&": ["||"], "||": ["&&"], "??": ["&&"], "+=": ["-="], "-=": ["+="],
};
const METHODS = { max: "min", min: "max", some: "every", every: "some", floor: "ceil", ceil: "floor", round: "floor" };
const DROPPED_CALLS = ["filter", "sort", "reverse", "slice", "trim"];

// A mutant that never ends counts as killed: the switch throws after this many calls.
const MAX_CALLS = 3_000_000;
const PRELUDE = `function __m(id){globalThis.__mCalls=(globalThis.__mCalls||0)+1;`
    + `if(globalThis.__mCalls>${MAX_CALLS})throw new Error("mutant does not end");`
    + `const seen=globalThis.__mSeen||(globalThis.__mSeen=new Set());`
    + `if(process.env.HHAUTO_REACHED){const hit=JSON.stringify([id,globalThis.__mTest]);`
    + `if(!seen.has(hit)){seen.add(hit);require("node:fs").appendFileSync(process.env.HHAUTO_REACHED,hit+"\\n");}}`
    + `return process.env.HHAUTO_MUTANT===String(id);}`;

/** The replacements for one node, as source text. */
function replacementsOf(node, text) {
    const parent = node.parent;
    const found = [];
    if (ts.isBinaryExpression(node)) {
        const operator = node.operatorToken.getText();
        const isText = [node.left, node.right].some(side => ts.isStringLiteralLike(side) || ts.isTemplateExpression(side));
        if (!(operator === "+" && isText)) {
            for (const other of OPERATORS[operator] ?? []) found.push(`(${text(node.left)}) ${other} (${text(node.right)})`);
        }
    }
    const isBranch = (ts.isIfStatement(parent) && parent.expression === node)
        || (ts.isConditionalExpression(parent) && parent.condition === node);
    if (isBranch) found.push("true", "false");
    if ((ts.isWhileStatement(parent) && parent.expression === node) || (ts.isForStatement(parent) && parent.condition === node)) found.push("false");
    if (ts.isPrefixUnaryExpression(node) && [K.ExclamationToken, K.MinusToken].includes(node.operator)) found.push(text(node.operand));
    if (ts.isPostfixUnaryExpression(node)) found.push(`${text(node.operand)}${node.operator === K.PlusPlusToken ? "--" : "++"}`);
    if (node.kind === K.TrueKeyword) found.push("false");
    if (node.kind === K.FalseKeyword) found.push("true");
    if (ts.isNumericLiteral(node)) found.push(`${text(node)} + 1`);
    if (ts.isStringLiteralLike(node)) found.push(node.text === "" ? '"mutant"' : '""');
    if (ts.isArrayLiteralExpression(node) && node.elements.length > 0) found.push("[]");
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const { expression: target, name } = node.expression;
        const args = node.arguments.map(text).join(", ");
        if (Object.hasOwn(METHODS, name.text)) found.push(`${text(target)}.${METHODS[name.text]}(${args})`);
        if (DROPPED_CALLS.includes(name.text)) found.push(text(target));
    }
    return found;
}

/** Not to mutate, with everything below: types, imports, names of properties. */
function isSkipped(node) {
    return ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)
        || (ts.isPropertyAssignment(node.parent) && node.parent.name === node && !ts.isComputedPropertyName(node));
}

/** The mutants of a file, and its source with all of them behind switches. */
export function instrument(source, filename) {
    const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true);
    const text = node => source.slice(node.getStart(file), node.end);
    const mutants = [];

    function render(node) {
        const start = node.getStart(file);
        let rendered = "";
        let position = start;
        node.forEachChild(child => {
            if (isSkipped(child)) return;
            const childStart = child.getStart(file);
            rendered += source.slice(position, childStart) + render(child);
            position = child.end;
        });
        rendered += source.slice(position, node.end);
        if (!node.parent) return rendered;
        for (const replacement of replacementsOf(node, text)) {
            const id = mutants.length;
            const line = file.getLineAndCharacterOfPosition(start).line + 1;
            // Outside of functions a mutant works at load time, for every test that shares the module.
            const isLoadTime = !ts.findAncestor(node, ts.isFunctionLike);
            mutants.push({ id, line, from: text(node), to: replacement, isLoadTime });
            rendered = `(__m(${id})?(${replacement}):(${rendered}))`;
        }
        return rendered;
    }

    return { code: render(file), mutants };
}

export default {
    process(source, filename) {
        const { outputText } = ts.transpileModule(instrument(source, filename).code, {
            fileName: filename,
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
        });
        return { code: `${PRELUDE}\n${outputText}` };
    },
    getCacheKey(source, filename) {
        return createHash("sha256").update(readFileSync(new URL(import.meta.url))).update(filename).update(source).digest("hex");
    },
};
