// decide.ts -- which thresholds the menu accepts for a given energy cap.
//
// A threshold goes up to one below the cap, a run threshold up to the cap.
// Without a card (or with a cap the game has not been seen to use) there is no
// pattern here, and the menu keeps the one from config/InputPattern.ts.

import type { EnergyName } from "../../game/HeroHelper";

type InputPatterns = Record<string, string>;

/** For caps that are a multiple of ten: 20, 30, ... */
function patternsUpToTens(cap: number, threshold: string, runThreshold: string): InputPatterns {
    const lastAllowedTenth = (cap / 10) - 1;
    const pattern = "[1-" + lastAllowedTenth + "]?[0-9]";
    return { [threshold]: pattern, [runThreshold]: cap + "|" + pattern };
}

function questPattern(cap: number): string {
    // 100 - 150 - 200 - 250 - 300
    if (cap === 200 || cap === 300) return "[1-" + ((cap / 100) - 1) + "][0-9][0-9]|[1-9]?[0-9]";
    if (cap === 250) return "2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9]";
    return "1[0-4][0-9]|[1-9]?[0-9]";
}

// 15 - 18 - 23 - 26 - 30
const LEAGUE_PATTERNS: Record<number, InputPatterns> = {
    18: { autoLeaguesThreshold: "1[0-7]|[0-9]", autoLeaguesRunThreshold: "1[0-8]|[0-9]" },
    23: { autoLeaguesThreshold: "2[0-2]|1[0-9]|[0-9]", autoLeaguesRunThreshold: "2[0-3]|1[0-9]|[0-9]" },
    26: { autoLeaguesThreshold: "2[0-5]|1[0-9]|[0-9]", autoLeaguesRunThreshold: "2[0-6]|1[0-9]|[0-9]" },
    30: { autoLeaguesThreshold: "2[0-9]|1[0-9]|[0-9]", autoLeaguesRunThreshold: "30|[1-2][0-9]|[0-9]" },
};

// 10 - 15 - 20 - 25 - 30
const PANTHEON_PATTERNS: Record<number, InputPatterns> = {
    15: { autoPantheonThreshold: "1[0-4]|[0-9]", autoPantheonRunThreshold: "1[0-5]|[0-9]" },
    20: { autoPantheonThreshold: "1[0-9]|[0-9]", autoPantheonRunThreshold: "20|1[0-9]|[0-9]" },
    25: { autoPantheonThreshold: "2[0-4]|1[0-9]|[0-9]", autoPantheonRunThreshold: "2[0-5]|1[0-9]|[0-9]" },
    30: { autoPantheonThreshold: "[1-2][0-9]|[0-9]", autoPantheonRunThreshold: "30|[1-2][0-9]|[0-9]" },
};

/** The patterns a cap raised by a card needs; empty when the cap is the one without a card. */
export function calculateThresholdPatterns(energy: EnergyName, cap: number): InputPatterns {
    switch (energy) {
        case "fight":
            return cap > 20 ? patternsUpToTens(cap, "autoTrollThreshold", "autoTrollRunThreshold") : {};
        case "kiss":
            return cap > 10 ? patternsUpToTens(cap, "autoSeasonThreshold", "autoSeasonRunThreshold") : {};
        case "drill":
            return cap > 10 ? patternsUpToTens(cap, "autoPentaDrillThreshold", "autoPentaDrillRunThreshold") : {};
        case "quest":
            return cap > 100 ? { autoQuestThreshold: questPattern(cap) } : {};
        case "challenge":
            return LEAGUE_PATTERNS[cap] ?? {};
        case "worship":
            return PANTHEON_PATTERNS[cap] ?? {};
        default:
            return {};
    }
}
