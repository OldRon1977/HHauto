// state.ts -- the stored values of the team feature.

import { defineState } from "../../core/state/defineState";
import { isRecord, jsonType, nullableType } from "../../core/state/stateTypes";
import type { BlessingsResponse } from "../../game/girlBlessings";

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
