// inlineScript.ts -- reads a list the game declares in an inline script, from the
// text of the script or of a whole page.

/** The array of `var name = [...]` in the text; null without one, or when it is no JSON. */
export function readDeclaredArray(text: string, name: string): unknown[] | null {
    const declaration = new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*=\\s*\\[`).exec(text);
    return declaration ? readArrayLiteral(text, declaration.index + declaration[0].length - 1) : null;
}

/** JSON array starting at `start` (a `[`), found by bracket depth outside strings. */
function readArrayLiteral(text: string, start: number): unknown[] | null {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (inString) {
            if (c === '\\') i++;
            else if (c === '"') inString = false;
        } else if (c === '"') {
            inString = true;
        } else if (c === '[' || c === '{') {
            depth++;
        } else if (c === ']' || c === '}') {
            depth--;
            if (depth === 0) {
                try {
                    const parsed: unknown = JSON.parse(text.slice(start, i + 1));
                    return Array.isArray(parsed) ? parsed : null;
                } catch {
                    return null;
                }
            }
        }
    }
    return null;
}
