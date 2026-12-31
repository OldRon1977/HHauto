// The menu and the declarations of the settings have to name the same inputs: a
// setting without its row cannot be changed, and a row without its setting
// looks like one but stores nothing.
import "../../../src/app/stateSetup";
// These three load every feature and with it the settings it declares.
import "../../../src/app/autoLoop";
import "../../../src/app/eventKinds";
import "../../../src/app/start";
import { stateRegistry } from "../../../src/core/state/stateRegistry";
import { BUY_LIST_PATTERN } from "../../../src/features/market/buyList";
import { getMenu } from "../../../src/ui/menu/MenuTemplate";
import { findFieldMistake, menuIdOf } from "../../../src/ui/menu/menuValues";

const DIGITS = "[0-9]+";
const AMOUNT = "200|1[0-9][0-9]|[1-9]?[0-9]";
const UP_TO_100 = "(100|[1-9][0-9]|[0-9])";
const MYTHIC = "MB(?:[1-9]|1[0-2])";

/** What each field accepts for a player without a monthly card. */
const PATTERNS: Record<string, string> = {
    mousePauseTimeout: DIGITS,
    collectAllTimer: "[1-9][0-9]|[1-9]",
    safeSecondsForContest: DIGITS,
    autoPentaDrillDelay: "1[0-9]|20|[3-9]",
    autoPowerPlacesIndexFilter: "[1-9][0-9]{0,1}(;[1-9][0-9]{0,1})*",
    autoQuestThreshold: "[1-9]?[0-9]",
    autoTrollThreshold: "[1]?[0-9]",
    autoTrollRunThreshold: "(20|[1]?[0-9])",
    eventTrollOrder: "([1-2][0-9]|[1-9])(;([1-2][0-9]|[1-9]))*",
    buyCombTimer: DIGITS,
    autoBuyTrollNumber: AMOUNT,
    autoBuyMythicTrollNumber: AMOUNT,
    buyMythicCombTimer: DIGITS,
    autoBuyLoveRaidTrollNumber: AMOUNT,
    sandalwoodMinShardsThreshold: UP_TO_100,
    minShardsX10: UP_TO_100,
    minShardsX50: UP_TO_100,
    autoSeasonMaxTierNb: "[1-7][0-9]|[1-9]",
    autoSeasonThreshold: "[0-9]",
    autoSeasonRunThreshold: "10|[0-9]",
    autoLeaguesThreshold: "1[0-4]|[0-9]",
    autoLeaguesRunThreshold: "1[0-5]|[0-9]",
    autoLeaguesSecurityThreshold: DIGITS,
    autoChampsFilter: "[1-6](;[1-6])*",
    autoClubChampMax: DIGITS,
    autoChampsTeamLoop: "[1-9][0-9]|[1-9]",
    autoPantheonThreshold: "[0-9]",
    autoPantheonRunThreshold: "10|[0-9]",
    // Has to be the one the parser uses; buyList.spec.ts checks what it accepts.
    autoBuyBoostersFilter: BUY_LIST_PATTERN,
    autoEquipBoostersSlots: "B[1-4](;B[1-4]){0,3}",
    autoEquipMythicBooster: `(?:\\s*${MYTHIC}\\s*(?:;\\s*${MYTHIC}\\s*)*)?`,
    autoPentaDrillThreshold: "[0-9]",
    autoPentaDrillRunThreshold: "10|[0-9]",
    bossBangMinTeam: "[1-5]",
};

/** Amounts of money, shown with the separators of the player's language. */
const THOUSANDS_FIELDS = [
    "autoAff", "autoChampsGirlThreshold", "autoExp", "autoSalaryMinSalary", "autoStats", "kobanBank", "maxAff", "maxExp",
];

const KOBAN_SWITCHES = [
    "autoBuyBoosters", "autoSeasonPassReds", "buyCombat", "buyLoveRaidCombat", "buyMythicCombat",
    "spendKobans0", "useX10Fights", "useX50Fights",
];

describe("the inputs of the menu and the declared settings", () => {
    const gm = GM as unknown as { info?: unknown };
    const inputs = () => Array.from(document.querySelectorAll<HTMLInputElement>("#sMenu input, #sMenu select"));

    beforeEach(() => {
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        gm.info = { script: { version: "0" } };
        document.body.innerHTML = getMenu();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        delete gm.info;
        document.body.innerHTML = "";
    });

    it("are the same", () => {
        const declared = Object.entries(stateRegistry)
            .filter(([, entry]) => entry.menuType !== undefined)
            .map(([key, entry]) => menuIdOf(key, entry));
        expect(declared.length).toBeGreaterThan(100);
        expect(declared.sort()).toEqual(inputs().map((input) => input.id).sort());
    });

    it("are a checkbox exactly where the setting is read from one", () => {
        const checkedOnes = Object.entries(stateRegistry)
            .filter(([, entry]) => entry.menuType === "checked")
            .map(([key, entry]) => menuIdOf(key, entry));
        expect(checkedOnes.sort()).toEqual(inputs().filter((input) => input.type === "checkbox").map((input) => input.id).sort());
    });

    it("check every text field against its own pattern", () => {
        const shown = inputs().filter((input) => input.type === "text")
            .map((input) => [input.id, input.getAttribute("pattern")]);
        const thousands = (11111).toLocaleString().replace(/1+/g, "");
        const expected = { ...PATTERNS, ...Object.fromEntries(THOUSANDS_FIELDS.map((id) => [id, `[0-9${thousands}]+`])) };
        expect(Object.fromEntries(shown)).toEqual(expected);
    });

    it("show the koban colour on the switches that spend kobans", () => {
        const ids = Array.from(document.querySelectorAll("#sMenu .slider.kobans"))
            .map((slider) => slider.parentElement!.querySelector("input")!.id);
        expect(ids.sort()).toEqual(KOBAN_SWITCHES);
    });

    it("have a second check only for the list of boosters to buy", () => {
        expect(findFieldMistake("autoBuyBoostersFilter", "B1:5;B1:9")).toContain("B1");
        expect(findFieldMistake("autoBuyBoostersFilter", "B1:5;B2:9")).toBe("");
        expect(findFieldMistake("autoEquipBoostersSlots", "B1;B1")).toBe("");
    });
});
