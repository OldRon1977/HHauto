// stateTypes.ts
//
// How a stored text becomes a typed value and back. Web Storage only holds
// text, and the text may come from an older version, an imported settings file
// or a hand edit. parse returns undefined for a text it cannot read, and the
// reader then gets the declared default.

export interface StateType<T> {
    parse(text: string): T | undefined;
    format(value: T): string;
    /** What the settings menu calls this type. */
    valueType: string;
    /** Set when the type itself knows every valid text. */
    isValid?: RegExp;
}

/** Everything but "true" is false, as the menu writes and reads it. */
export const booleanType: StateType<boolean> = {
    parse: (text) => text === "true",
    format: String,
    valueType: "Boolean",
};

export const numberType: StateType<number> = {
    // Number("") is 0, but an empty input field is no number.
    parse: (text) => text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : undefined,
    format: String,
    valueType: "Small Integer",
};

export const textType: StateType<string> = {
    parse: (text) => text,
    format: (value) => value,
    valueType: "String",
};

/** Entries separated by ";", the way the player types them into the menu. */
export const listType: StateType<string[]> = {
    parse: (text) => text.split(";").map((item) => item.trim()).filter((item) => item !== ""),
    format: (value) => value.join(";"),
    valueType: "List",
};

/** One of a fixed set of words. The words must not contain regex characters. */
export function oneOfType<const T extends string>(...words: T[]): StateType<T> {
    return {
        parse: (text) => words.find((word) => word === text),
        format: (value) => value,
        valueType: "String",
        isValid: new RegExp(`^(${words.join("|")})$`),
    };
}

/**
 * For a value whose stored text "" means "nothing there": "" reads as null and
 * null is stored as "". Any other text goes to the inner type. With
 * `default: null` the registered default is "".
 */
export function nullableType<T>(type: StateType<T>): StateType<T | null> {
    return {
        parse: (text) => text === "" ? null : type.parse(text),
        format: (value) => value === null ? "" : type.format(value),
        valueType: type.valueType,
    };
}

/**
 * Anything JSON can hold. hasShape is required: JSON.parse accepts "null" and
 * "5" as well, and a type annotation does not stop them (#1846).
 */
export function jsonType<T>(hasShape: (value: unknown) => value is T): StateType<T> {
    return {
        parse: (text) => {
            try {
                const value: unknown = JSON.parse(text);
                return hasShape(value) ? value : undefined;
            } catch {
                return undefined;
            }
        },
        format: (value) => JSON.stringify(value),
        valueType: "Array",
    };
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

export const stringListType = jsonType((value): value is string[] =>
    Array.isArray(value) && value.every((item) => typeof item === "string"));
