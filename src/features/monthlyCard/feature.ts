// feature.ts -- manifest of the monthly card.
//
// A monthly card raises the maximum of six energies, and the fixed patterns in
// config/InputPattern.ts stop at the maximum without a card. This feature reads
// the maxima of the account (read.ts) and returns the wider patterns
// (decide.ts). It collects nothing and has no settings, timer or block.
//
// When the hero data cannot be read, the patterns found so far are used and
// the rest stay fixed.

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
