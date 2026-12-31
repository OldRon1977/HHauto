import { calculateThresholdPatterns } from "../../../src/features/monthlyCard/decide";
import type { EnergyName } from "../../../src/game/HeroHelper";

describe("calculateThresholdPatterns", () => {
    // The maximum without a card. The menu keeps its fixed pattern.
    it.each<[EnergyName, number]>([
        ["fight", 20], ["kiss", 10], ["drill", 10], ["quest", 100], ["challenge", 15], ["worship", 10],
        ["fight", 0], ["fight", NaN], ["quest", NaN], ["challenge", NaN],
        // Not listed: the fixed pattern is better than a guess.
        ["challenge", 20], ["worship", 40],
        // An energy without a threshold in the menu.
        ["reply", 50],
    ])("%s with a maximum of %d needs no pattern", (energy, cap) => {
        expect(calculateThresholdPatterns(energy, cap)).toEqual({});
    });

    it.each<[EnergyName, number, Record<string, string>]>([
        ["fight", 30, { autoTrollThreshold: "[1-2]?[0-9]", autoTrollRunThreshold: "30|[1-2]?[0-9]" }],
        ["fight", 60, { autoTrollThreshold: "[1-5]?[0-9]", autoTrollRunThreshold: "60|[1-5]?[0-9]" }],
        ["kiss", 20, { autoSeasonThreshold: "[1-1]?[0-9]", autoSeasonRunThreshold: "20|[1-1]?[0-9]" }],
        ["kiss", 50, { autoSeasonThreshold: "[1-4]?[0-9]", autoSeasonRunThreshold: "50|[1-4]?[0-9]" }],
        ["drill", 20, { autoPentaDrillThreshold: "[1-1]?[0-9]", autoPentaDrillRunThreshold: "20|[1-1]?[0-9]" }],
    ])("%s with a maximum of %d", (energy, cap, expected) => {
        expect(calculateThresholdPatterns(energy, cap)).toEqual(expected);
    });

    // What counts for the player is which numbers the input takes. The pattern
    // attribute has to match the whole value, hence ^(?:...)$.
    const accepts = (pattern: string, value: number) => new RegExp(`^(?:${pattern})$`).test(String(value));

    it.each<[EnergyName, number, string, string | null]>([
        ["fight", 30, "autoTrollThreshold", "autoTrollRunThreshold"],
        ["fight", 40, "autoTrollThreshold", "autoTrollRunThreshold"],
        ["fight", 50, "autoTrollThreshold", "autoTrollRunThreshold"],
        ["fight", 60, "autoTrollThreshold", "autoTrollRunThreshold"],
        ["kiss", 20, "autoSeasonThreshold", "autoSeasonRunThreshold"],
        ["kiss", 30, "autoSeasonThreshold", "autoSeasonRunThreshold"],
        ["kiss", 40, "autoSeasonThreshold", "autoSeasonRunThreshold"],
        ["kiss", 50, "autoSeasonThreshold", "autoSeasonRunThreshold"],
        ["drill", 20, "autoPentaDrillThreshold", "autoPentaDrillRunThreshold"],
        ["drill", 30, "autoPentaDrillThreshold", "autoPentaDrillRunThreshold"],
        ["drill", 40, "autoPentaDrillThreshold", "autoPentaDrillRunThreshold"],
        ["drill", 50, "autoPentaDrillThreshold", "autoPentaDrillRunThreshold"],
        ["quest", 150, "autoQuestThreshold", null],
        ["quest", 200, "autoQuestThreshold", null],
        ["quest", 250, "autoQuestThreshold", null],
        ["quest", 300, "autoQuestThreshold", null],
        ["challenge", 18, "autoLeaguesThreshold", "autoLeaguesRunThreshold"],
        ["challenge", 23, "autoLeaguesThreshold", "autoLeaguesRunThreshold"],
        ["challenge", 26, "autoLeaguesThreshold", "autoLeaguesRunThreshold"],
        ["challenge", 30, "autoLeaguesThreshold", "autoLeaguesRunThreshold"],
        ["worship", 15, "autoPantheonThreshold", "autoPantheonRunThreshold"],
        ["worship", 20, "autoPantheonThreshold", "autoPantheonRunThreshold"],
        ["worship", 25, "autoPantheonThreshold", "autoPantheonRunThreshold"],
        ["worship", 30, "autoPantheonThreshold", "autoPantheonRunThreshold"],
    ])("%s with a maximum of %d: %s takes 0 to one below it, %s takes the maximum too", (energy, cap, threshold, runThreshold) => {
        const patterns = calculateThresholdPatterns(energy, cap);
        const numbers = Array.from({ length: 1000 }, (_, n) => n);

        expect(numbers.filter((n) => accepts(patterns[threshold], n))).toEqual(numbers.slice(0, cap));
        if (runThreshold !== null) {
            expect(numbers.filter((n) => accepts(patterns[runThreshold], n))).toEqual(numbers.slice(0, cap + 1));
        }
        expect(Object.keys(patterns)).toEqual(runThreshold === null ? [threshold] : [threshold, runThreshold]);
    });
});
