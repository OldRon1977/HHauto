import { LEVEL_CHOICES, RARITY_CHOICES } from "../../../src/features/pentaDrill/teamBuild";
import {
    fillLabyrinthSelects, fillLeagueSelect, fillLeagueSortSelect, fillPentaDrillSelects, fillRaidStarsSelect,
    fillSeasonFocusSelect, fillTrollSelect,
} from "../../../src/ui/menu/menuSelects";
import { MockHelper } from "../../testHelpers/MockHelpers";

// The raids in the menu are in spec/mechanics/loveRaids.spec.ts.

/** The entries as "value: text", a separator as "-- text". */
const entries = (id: string) =>
    Array.from(document.querySelectorAll<HTMLOptionElement>(`#${id} option`))
        .map((option) => option.disabled ? `-- ${option.text}` : `${option.value}: ${option.text}`);

const showSelects = (...ids: string[]) => {
    document.body.innerHTML = ids.map((id) => `<select id="${id}"></select>`).join("");
};

describe("the dropdowns of the settings menu", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => MockHelper.mockDomain("www.hentaiheroes.com", "/home.html"));

    afterEach(() => {
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("offers the main trolls up to the last one, the side trolls and the two rules", () => {
        showSelects("autoTrollSelector");
        fillTrollSelect(3);
        expect(entries("autoTrollSelector")).toEqual([
            "-- Main adventure", "0: Latest troll of main adventure", "1: Dark Lord", "2: Ninja Spy", "3: Gruntt",
            "-- Side adventure", "20: Arthur", "21: Venam Kharney", "23: Stheno",
            "25: Cunt City Police", "26: Assaka Middle Management",
            "-- Others", "98: First troll with girl", "99: Last troll with girl",
        ]);
    });

    it("lists a side troll once, although it has a place among the main ones", () => {
        showSelects("autoTrollSelector");
        fillTrollSelect(22);
        const names = entries("autoTrollSelector");
        expect(names.filter((name) => name.startsWith("20:"))).toEqual(["20: Arthur"]);
        expect(names.filter((name) => name.startsWith("21:"))).toEqual(["21: Venam Kharney"]);
        expect(names.filter((name) => /^\d+: $/.test(name))).toEqual([]);
    });

    it("numbers the leagues from 1", () => {
        showSelects("autoLeaguesSelector");
        fillLeagueSelect();
        expect(entries("autoLeaguesSelector")).toEqual([
            "1: Wanker I", "2: Wanker II", "3: Wanker III",
            "4: Sexpert I", "5: Sexpert II", "6: Sexpert III",
            "7: Dicktator I", "8: Dicktator II", "9: Dicktator III",
        ]);
    });

    // The setting stores the index of the entry, so its place counts.
    it.each<{ id: string, fill: () => void, values: string[] }>([
        { id: "autoLeaguesSortMode", fill: fillLeagueSortSelect, values: ["0", "1", "2"] },
        { id: "raidStarsSelector", fill: fillRaidStarsSelect, values: ["off", "exact3", "min3", "exact5"] },
        { id: "seasonFocusSelector", fill: fillSeasonFocusSelect, values: ["off", "girl", "girlAndSkin"] },
    ])("keeps the order in $id", ({ id, fill, values }) => {
        showSelects(id);
        fill();
        const options = Array.from(document.querySelectorAll<HTMLOptionElement>(`#${id} option`));
        expect(options.map((option) => option.value)).toEqual(values);
        expect(options.filter((option) => option.text === "" || option.text.includes("not found"))).toEqual([]);
    });

    it("offers what the labyrinth hands in, with its texts", () => {
        showSelects("autoLabyDifficulty", "autoLabyPath");
        fillLabyrinthSelects({
            difficulties: { EASY: "0", NORMAL: "1", HARD: "2" },
            pathStrategies: ["off", "treasure", "xp"],
        });
        expect(entries("autoLabyDifficulty")).toEqual(["0: Easy", "1: Normal", "2: Hard"]);
        expect(entries("autoLabyPath")).toEqual(["off: Step by step", "treasure: Treasures first", "xp: XP"]);
    });

    it("has a text for every choice of the penta drill", () => {
        showSelects("autoPentaDrillXpRarity", "autoPentaDrillXpLevel");
        fillPentaDrillSelects({ rarities: RARITY_CHOICES, levels: LEVEL_CHOICES });
        expect(entries("autoPentaDrillXpRarity")).toEqual([
            "any: Any", "mythicFirst: Mythic first", "legendaryFirst: Legendary first",
            "mythicToCommon: Mythic to common", "commonToMythic: Common to mythic", "onlyMythic: Only mythic",
            "onlyLegendary: Only legendary", "onlyEpic: Only epic", "onlyRare: Only rare", "onlyCommon: Only common",
        ]);
        expect(entries("autoPentaDrillXpLevel"))
            .toEqual(["low: Low first", "high: High first", "almostFinished: Almost finished first"]);
    });
});
