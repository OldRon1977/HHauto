// json.ts
//
// Parsing a text that may be missing or broken.

/** The parsed text, or defaultValue when it is missing or no JSON. T is not checked. */
export function safeJsonParse<T>(json: string | undefined | null, defaultValue: T, reviver?: (key: string, value: unknown) => unknown): T {
    if (json === undefined || json === null) return defaultValue;
    try {
        return reviver ? JSON.parse(json, reviver) : JSON.parse(json);
    } catch {
        return defaultValue;
    }
}

/**
 * A quick look at the text, not a proof: "[1,2," passes. Whoever parses it
 * afterwards still has to expect a failure.
 */
export function looksLikeJson(text: string | null | undefined): boolean {
    if (text === undefined || text === null || /^\s*$/.test(text)) return false;
    const skeleton = text
        .replace(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/g, "@")
        .replace(/"[^"\\\n\r]*"|true|false|null|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?/g, "]")
        .replace(/(?:^|:|,)(?:\s*\[)+/g, "");
    return /^[\],:{}\s]*$/.test(skeleton);
}
