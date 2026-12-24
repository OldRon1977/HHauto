// json.ts
//
// Parsing a text that may be missing or broken.

/** The parsed text, or defaultValue when it is missing or no JSON. T is not checked. */
export function safeJsonParse<T>(json: string | undefined | null, defaultValue: T, reviver?: (key: string, value: any) => any): T {
    if (json === undefined || json === null) return defaultValue;
    try {
        return reviver ? JSON.parse(json, reviver) : JSON.parse(json);
    } catch {
        return defaultValue;
    }
}
