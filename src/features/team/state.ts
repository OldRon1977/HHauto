// state.ts -- the stored values of the team feature.

import { defineState } from "../../core/state/defineState";
import { isRecord, jsonType, nullableType } from "../../core/state/stateTypes";
import type { BlessingsResponse } from "../../game/girlBlessings";
import type { Definition } from "./baseStats";

export interface BlessingData {
    timestamp: number;
    raw: BlessingsResponse;
    blessedTraits: string[];
    blessedValues: Record<string, string>;
    blessedElement?: string;
}

// Only the time is checked: it is the one field that is read back.
const isBlessingData = (value: unknown): value is BlessingData =>
    isRecord(value) && typeof value.timestamp === "number";

export const blessingsCache = defineState({
    key: "Temp_blessingsCache",
    kind: "cache",
    type: nullableType(jsonType(isBlessingData)),
    default: null,
    storage: "localStorage",
});

/** Null marks a girl a complete read of the harem list did not carry. */
type StoredDefinitions = Record<string, Definition | null>;

// Only the script writes this value, so the entries are not checked.
const isStoredDefinitions = (value: unknown): value is StoredDefinitions => isRecord(value);

// The girls' definition caracs from the harem list. localStorage: they never
// change for a girl, and reading them costs one request per 24 girls.
export const girlDefinitions = defineState({
    key: "Temp_girlDefinitions",
    kind: "cache",
    type: nullableType(jsonType(isStoredDefinitions)),
    default: null,
    storage: "localStorage",
});
