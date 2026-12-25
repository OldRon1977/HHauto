// feature.ts -- manifest of the monthly card. The rules are in README.md.

import { defineFeature } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { calculateThresholdPatterns } from "./decide";
import { readEnergyCaps } from "./read";

function readInputPatterns(): Record<string, string> {
    const patterns: Record<string, string> = {};
    try {
        for (const { energy, cap } of readEnergyCaps()) {
            Object.assign(patterns, calculateThresholdPatterns(energy, cap));
        }
    } catch (e) {
        logHHAuto("Catched error : Couldn't parse card info, input patern kept as default : " + e);
    }
    return patterns;
}

export const monthlyCard = defineFeature({
    id: "monthlyCard",
    summary: "Lets the threshold settings go up to the energy caps a monthly card raises.",
    readInputPatterns,
});
