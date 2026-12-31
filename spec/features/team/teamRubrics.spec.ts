import { MockHelper } from "../../testHelpers/MockHelpers";
import { loadTeamScript, openTeamPopup } from "../../testHelpers/TeamPages";
import {
    calculateLikeTheGame, NO_HAREM_SYNERGIES, rubricGirl, weakOpponent, type Params,
} from "../../testHelpers/TeamRubrics";

// The rubrics of the team popup, calculated and applied through the page
// handler. The caracs of the girls lie 100 apart, so it is known which seven
// are the strongest.
//
// Worked out by hand: Stuff Team gives a class 1 girl with three caracs c
// 0.05 x c on the first and 350 on each of the others, 3.05 x c + 700 in all.
// The effective power goes with the square of the team's sum, because ego and
// damage both grow with it (spec/testHelpers/TeamRubrics.ts).
//   1001-1007, c 2700 to 2100: 3.05 x 16800 + 4900 = 56140
//   1008 (c 2000) instead of 1007:                   55835

const PREFIX = "HHAuto_";
const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls", "teamGirls", "synergies", "GT"];
const saved: Record<string, unknown> = {};

const TOP_SIX = [1001, 1002, 1003, 1004, 1005, 1006].map((id, index) => rubricGirl(id, 2700 - 100 * index));
const SEVENTH = rubricGirl(1007, 2100);
const EIGHTH = rubricGirl(1008, 2000);
const BEST_IDS = [1001, 1002, 1003, 1004, 1005, 1006, 1007];
const WITH_EIGHTH = [1001, 1002, 1003, 1004, 1005, 1006, 1008];

let sent: Params[] = [];
/** The game's answers; a request without one here stays without an answer. */
let answers: Record<string, (params: Params) => unknown> = {};

const sentActions = (action: string) => sent.filter((params) => params.action === action);

const restoreLocation = MockHelper.snapshotLocation();

beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    jest.spyOn(console, "log").mockImplementation(() => {});
    // jsdom reports every navigation as not implemented.
    jest.spyOn(console, "error").mockImplementation(() => {});
    localStorage.clear();
    sessionStorage.clear();
    GAME_KEYS.forEach((key) => { saved[key] = game[key]; });
    sent = [];
    answers = {
        team_calculate_caracs: (params) => calculateLikeTheGame(params),
        girl_equipment_list: () => ({ items: [], items_count: 0 }),
        edit_team: () => ({ success: true }),
    };
    game.synergies = NO_HAREM_SYNERGIES;
    game.GT = undefined;
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 0 } },
        general: {
            hh_ajax: (params: Params, onAnswer: (data: unknown) => void) => {
                sent.push(params);
                const answer = answers[String(params.action)];
                if (answer) setTimeout(() => { onAnswer(answer(params)); }, 0);
            },
        },
    };
    loadTeamScript();
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
    $(document).off("click");
    GAME_KEYS.forEach((key) => { game[key] = saved[key]; });
    document.body.innerHTML = "";
    restoreLocation();
});

type RubricId = "S1" | "S2" | "L1" | "L2" | "N1" | "N2";

const press = (rubric: RubricId) => { $(`#hhTsCalc${rubric}`).trigger("click"); };
async function calculate(rubric: RubricId): Promise<void> {
    press(rubric);
    await jest.advanceTimersByTimeAsync(120_000);
}
const readOutput = (rubric: RubricId) => $(`#hhTsOut${rubric}`).text().replace(/\s+/g, " ").trim();
/** The ids of the proposed girls, from the names "Girl_<id> (element, rarity)". */
const readProposal = (rubric: RubricId) =>
    [...readOutput(rubric).matchAll(/Girl_(\d+) \(/g)].map(([, id]) => Number(id)).sort();
const readNewGirls = (rubric: RubricId) => $(`#hhTsOut${rubric} b.tsGood`).toArray().map((el) => el.textContent);
const isLocked = (id: string) => $(`#${id}`).hasClass("tsDisabled");

describe("this week, by stats", () => {
    it("proposes the strongest seven and compares them with the hexagons", async () => {
        openTeamPopup([...TOP_SIX, EIGHTH], [SEVENTH]);
        await calculate("S1");
        expect(readProposal("S1")).toEqual(BEST_IDS);
        const output = readOutput("S1");
        // Seven fire girls with 1 % of Tier 3 each: damage 2 x 56140 x 1.07.
        // A hit is worth 0.85 + 0.15 x (2 + 7 x 0.1) = 1.255 times that, the ego is 561400.
        expect(output).toContain("Effective power 8.465e+10");
        expect(output).toMatch(/Damage 120\D?140 · Ego 561\D?400 · Defense 56\D?140/);
        // (56140 / 55835)^2 and back
        expect(output).toContain("(+1.10 % vs. the hexagons)");
        expect(output).toContain("Hexagons compared with this team (effective power): -1.08 % -- stats -1.08 % · elements 0.00 % · Tier 3 0.00 %");
        expect(output).toContain("in place of Girl_1008: +1.10 % -- stats +1.10 % · elements 0.00 % · Tier 3 0.00 %");
        expect(readNewGirls("S1")).toEqual(["Girl_1007 (fire, mythic)"]);
        expect(output).not.toContain("Next week and full development");
    });

    it("says so when the hexagons already hold the best team", async () => {
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("S1");
        expect(readProposal("S1")).toEqual(BEST_IDS);
        expect(readOutput("S1")).toContain("(no better than the hexagons)");
        expect(readOutput("S1")).not.toContain("Hexagons compared with this team");
        expect(readNewGirls("S1")).toEqual([]);
    });

    it("does not count the gear a girl wears, and reads what she is without it from the harem list", async () => {
        const geared = rubricGirl(1009, 9000, { fields: { armor: [{
            id_girl_armor_equipped: 1, slot_index: 1, level: 10, rarity: "mythic", caracs: {}, resonance_bonuses: [],
        }] } });
        const bare = 1000 / 210;
        answers.get_girls_list = () => ({ girls_list: [{ id_girl: 1009, carac1: bare, carac2: bare, carac3: bare }] });
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH, geared]);
        await calculate("S1");
        expect(sentActions("get_girls_list")).toHaveLength(1);
        expect(readProposal("S1")).toEqual(BEST_IDS);
    });

    it("does not count the skills a girl holds", async () => {
        // c 2000 with all ten points of tier 2, which every girl of the team gets anyway.
        const skilled = rubricGirl(1008, 2000, {
            spent: [0, 10], fields: { caracs: { carac1: 2100, carac2: 2350, carac3: 2350 } },
        });
        openTeamPopup([...TOP_SIX, skilled], [SEVENTH]);
        await calculate("S1");
        expect(readProposal("S1")).toEqual(BEST_IDS);
        expect(readOutput("S1")).toContain("(+1.10 % vs. the hexagons)");
    });

    it("shows the traits of a girl under her name", async () => {
        const [first, ...rest] = TOP_SIX;
        const traits = { eye_color1: "00F", hair_color1: "F90", zodiac: "\u2648 Aries", position_img: "3.png" };
        openTeamPopup([{ ...first, fields: { ...first.fields, ...traits } }, ...rest, SEVENTH], [EIGHTH]);
        await calculate("S1");
        expect($("#hhTsOutS1 .tsTraits").text()).toBe("Eyes Blue · Hair Orange · Aries · Pose 3");
    });

    it("says so when no girl may enter a team", async () => {
        openTeamPopup([...BEST_IDS, 1008].map((id) => rubricGirl(id, id, { rarity: "epic", grades: 3 })));
        await calculate("S1");
        expect(readOutput("S1")).toBe("Not enough eligible girls for a team.");
        expect(isLocked("hhTsApplyS1")).toBe(true);
    });

    it("says so when there are too few girls to fit the team stats on", async () => {
        openTeamPopup(TOP_SIX);
        await calculate("S1");
        expect(readOutput("S1")).toBe("The game did not calculate the teams the team stats are fitted on. Nothing was changed.");
        expect(isLocked("hhTsApplyS1")).toBe(true);
    });
});

describe("the possibly best team", () => {
    it("counts every girl as fully developed", async () => {
        const young = rubricGirl(1010, 3000, { level: 100, graded: 1 });
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH, young]);
        await calculate("S1");
        expect(readProposal("S1")).toEqual(BEST_IDS);
        await calculate("S2");
        expect(readProposal("S2")).toEqual([1001, 1002, 1003, 1004, 1005, 1006, 1010]);
        // 3.05 x 17700 + 4900 = 58885 against 56140
        expect(readOutput("S2")).toContain("(+10.02 % vs. the hexagons)");
        expect(readOutput("S2")).toContain("Next week and full development: with those blessings and levels.");
    });
});

describe("next week", () => {
    const entry = (condition: string, percent: number) => ({
        description: `All girls with <span class="blessing-condition">${condition}</span> gain <span class="blessing-bonus">+${percent}%</span>`,
        // 2 days and 3 hours
        starts_in: 183_600,
    });

    beforeEach(() => {
        game.GT = { colors: { FD0: "Golden" }, design: { haremdex_eye_color: "Eye Color", haremdex_hair_color: "Hair Color" } };
        openTeamPopup([...TOP_SIX, SEVENTH], [rubricGirl(1008, 2000, { fields: { eye_color1: "FD0" } })]);
    });

    it("counts the coming blessings", async () => {
        answers.get_girls_blessings = () =>
            ({ success: true, active: [], upcoming: [entry("Eye Color Golden", 40), entry("Something else", 10)] });
        await calculate("N1");
        expect(readProposal("N1")).toEqual(WITH_EIGHTH);
        const output = readOutput("N1");
        expect(output).toContain("Eye Color Golden +40 % · change in 2 d 3 h · Not recognised: Something else");
        // 1008 blessed: 3.05 x 2800 + 2 x 350 x 1.4 = 9520; with the first six 58555 against 56140
        expect(output).toContain("(+8.79 % vs. the hexagons)");
    });

    it("says so when the game refuses or does not answer within 15 s", async () => {
        answers.get_girls_blessings = () => ({ success: false });
        await calculate("N1");
        expect(readOutput("N1")).toBe("The blessings could not be read.");
        delete answers.get_girls_blessings;
        press("N2");
        await jest.advanceTimersByTimeAsync(14_900);
        expect(readOutput("N2")).not.toBe("The blessings could not be read.");
        await jest.advanceTimersByTimeAsync(200);
        expect(readOutput("N2")).toBe("The blessings could not be read.");
        expect(isLocked("hhTsApplyN2")).toBe(true);
    });
});

describe("against the league opponents", () => {
    const keepOpponents = (...openFights: number[]) => {
        localStorage.setItem(PREFIX + "Temp_leagueOpponentSnapshot", JSON.stringify({
            timestamp: Date.now() - 5 * 60_000, leagueEndsAt: 0, opponents: openFights.map(weakOpponent),
        }));
    };

    it.each([["without a list", []], ["with every opponent fought", [0, 0]]])("asks for a league visit %s", async (_case, openFights) => {
        if (openFights.length > 0) keepOpponents(...openFights);
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("L1");
        expect(readOutput("L1")).toBe("No opponent list yet: open the league page once.");
        expect(sent).toEqual([]);
    });

    it("gives the expected points over the open fights", async () => {
        keepOpponents(3, 0, 1);
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("L1");
        const output = readOutput("L1");
        expect(output).toContain("4 open fights against 2 opponents, read 5 min ago");
        // 4 wins without a scratch, 25 points each
        expect(output).toContain("Expected 100 points, win chance 100.0 %");
        expect(output).toContain("(no better than the hexagons)");
        expect(sentActions("girl_equipment_list")).toEqual([]);
    });

    it("adds the points to the answer of 'Why not?'", async () => {
        keepOpponents(1);
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("L1");
        const outsider = [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008].find((id) => !readProposal("L1").includes(id));
        $("#hhTsWhyInL1").val(`Girl_${outsider}`);
        $("#hhTsWhyGoL1").trigger("click");
        expect($("#hhTsWhyOutL1").text()).toBe("Simulating the league fights ...");
        await jest.advanceTimersByTimeAsync(10_000);
        expect($("#hhTsWhyOutL1").text().match(/\+0\.0 expected points/g)).toHaveLength(7);
    });
});

describe("the team model", () => {
    it("is fitted once per page", async () => {
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("S1");
        const count = sentActions("team_calculate_caracs").length;
        expect(count).toBeGreaterThanOrEqual(3);
        await calculate("S2");
        expect(sentActions("team_calculate_caracs")).toHaveLength(count);
        expect(readProposal("S2")).toEqual(BEST_IDS);
    });

    it("is fitted again when a booster ran out meanwhile", async () => {
        answers.team_calculate_caracs = (params) =>
            calculateLikeTheGame(params, sentActions("team_calculate_caracs").length <= 3 ? 1.5 : 1);
        openTeamPopup([...TOP_SIX, EIGHTH], [SEVENTH]);
        await calculate("S1");
        expect(readOutput("S1")).toContain("Effective power 8.465e+10");
    });

    it("asks before it calculates with a large miss, once per page", async () => {
        answers.team_calculate_caracs = (params) =>
            calculateLikeTheGame(params, sentActions("team_calculate_caracs").length % 2 === 0 ? 1.5 : 1);
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("S1");
        expect(readOutput("S1")).toMatch(/^The team stats differ by \d+\.\d % from the game's own calculation/);
        expect(isLocked("hhTsApplyS1")).toBe(true);
        $("#hhTsGoOnS1").trigger("click");
        await jest.advanceTimersByTimeAsync(120_000);
        expect(readOutput("S1")).toContain("Effective power");
        await calculate("S2");
        expect(readOutput("S2")).toContain("Effective power");
    });

    it("tries a team three times and gives up without the game's stats, but not for good", async () => {
        const answer = answers.team_calculate_caracs;
        answers.team_calculate_caracs = () => ({ success: false });
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("S1");
        expect(sentActions("team_calculate_caracs")).toHaveLength(3);
        expect(readOutput("S1")).toBe("The game did not calculate the teams the team stats are fitted on. Nothing was changed.");
        answers.team_calculate_caracs = answer;
        await calculate("S1");
        expect(readProposal("S1")).toEqual(BEST_IDS);
    });
});

describe("a girl as strong as one of the team", () => {
    // Fits figure 9 only, and none of the girls but 1011 has it.
    const listGear = ({ slot_index }: Params) => ({
        items: [9, 99, 99, 99, 99, 99, 99].map((figure, index) => ({
            id_girl_armor: Number(slot_index) * 100 + index, slot_index, level: 10, rarity: "mythic",
            caracs: { carac1: 300, carac2: 300, carac3: 300, damage: 75, defense: 120, ego: 450 },
            resonance_bonuses: { figure: { identifier: String(figure), resonance: "damage", bonus: 0.5 } },
        })),
        items_count: 7,
    });
    const TWIN = rubricGirl(1011, 2100, { fields: { figure: 9 } });

    beforeEach(() => { answers.girl_equipment_list = listGear; });

    it("takes her place when Best gear gives her more resonance", async () => {
        openTeamPopup([...TOP_SIX, SEVENTH], [TWIN]);
        await calculate("S1");
        expect(readProposal("S1")).toEqual([1001, 1002, 1003, 1004, 1005, 1006, 1011]);
        const output = readOutput("S1");
        expect(output).toContain("(as strong as the hexagons, more resonance with Best gear)");
        // One fitting item in each of the six slots.
        expect(output).toContain("0 → 6 matches. Swapped for an equal girl: 7. Girl_1007 → Girl_1011");
        expect(output).toContain("in place of Girl_1007: as strong (same stats, element and Tier 3)");
    });

    it("is not swapped back, and the gear is read once per page", async () => {
        openTeamPopup([...TOP_SIX, TWIN], [SEVENTH]);
        await calculate("S1");
        await calculate("S2");
        for (const rubric of ["S1", "S2"] as const) {
            expect(readProposal(rubric)).toEqual([1001, 1002, 1003, 1004, 1005, 1006, 1011]);
            expect(readOutput(rubric)).toContain("(no better than the hexagons)");
            expect(readOutput(rubric)).not.toContain("Swapped for an equal girl");
        }
        // One page for each of the six slots.
        expect(sentActions("girl_equipment_list")).toHaveLength(6);
    });
});

describe("Why not ...?", () => {
    const ask = async (name: string, byEnter = false) => {
        $("#hhTsWhyInS1").val(name);
        if (byEnter) $("#hhTsWhyInS1").trigger($.Event("keydown", { key: "Enter" }));
        else $("#hhTsWhyGoS1").trigger("click");
        await jest.advanceTimersByTimeAsync(0);
        return $("#hhTsWhyOutS1").text();
    };

    // c 2000 like 1008, but the only darkness girl: 2 % more damage, and one fire
    // girl less, so a hit is worth 0.85 + 0.15 x 2.6 = 1.24 instead of 1.255.
    const DARK = rubricGirl(1008, 2000, { fields: { name: "Zoé", element: "darkness" } });
    const EPIC = rubricGirl(1012, 2050, { rarity: "epic", grades: 3 });

    beforeEach(async () => {
        openTeamPopup([...TOP_SIX, SEVENTH], [DARK, EPIC]);
        await calculate("S1");
    });

    it("offers the girls that are weighed and not in the team", () => {
        expect($("#hhTsWhyListS1 option").toArray().map((el) => (el as HTMLOptionElement).value)).toEqual(["Zoé"]);
    });

    it.each([["the button", false], ["Enter", true]])("puts her on every position she may take, asked with %s", async (_case, byEnter) => {
        const answer = await ask(" zoe ", byEnter);
        // 3.05 x 2000 + 700
        expect(answer).toMatch(/Zoé \(darkness, mythic, stats 6\D?800\) in place of:/);
        // (55835 / 56140)^2 and 1.24 / 1.255 x 1.02
        expect(answer).toContain("Girl_1007: -0.31 % -- stats -1.08 % · elements +0.78 % · Tier 3 0.00 %");
        expect($("#hhTsWhyOutS1 b").text()).toContain("Girl_1007:");
        // Not the leader's Tier-5 skill.
        expect(answer).not.toContain("Girl_1001:");
        expect(answer).toContain("Position 1 is left out");
    });

    it("says why a girl gives no answer", async () => {
        expect(await ask("<b>Nobody")).toBe("No girl named <b>Nobody.");
        expect(await ask("Girl_1012")).toBe("Girl_1012 is not weighed: only mythics and legendaries with 5 grades are.");
        expect(await ask("Girl_1003")).toBe("Girl_1003 is already in this team.");
    });
});

describe("applying a rubric", () => {
    beforeEach(async () => {
        openTeamPopup([...TOP_SIX, EIGHTH], [SEVENTH]);
        expect(isLocked("hhTsApplyS1")).toBe(true);
        await calculate("S1");
        sent = [];
    });

    it("saves the proposed team", async () => {
        expect(isLocked("hhTsApplyS1")).toBe(false);
        expect(isLocked("hhTsApplyS2")).toBe(true);
        $("#hhTsApplyS1").trigger("click");
        expect(sent).toHaveLength(1);
        expect(sent[0].action).toBe("edit_team");
        expect([...sent[0].girls as string[]].map(Number).sort()).toEqual(BEST_IDS);
        await jest.advanceTimersByTimeAsync(0);
        expect(readOutput("S1")).toMatch(/^Saved\. The page reloads\./);
        expect(isLocked("hhTsApplyS1")).toBe(true);
    });

    it("can be tried again when the game refuses", async () => {
        answers.edit_team = () => ({ success: false, error: "refused" });
        $("#hhTsApplyS1").trigger("click");
        expect(isLocked("hhTsApplyS1")).toBe(true);
        await jest.advanceTimersByTimeAsync(0);
        expect(readOutput("S1")).toMatch(/^Not saved: refused/);
        expect(isLocked("hhTsApplyS1")).toBe(false);
    });
});

describe("while a rubric calculates", () => {
    const readHolder = () => (require("../../../src/core/scheduler/autoLoopHold") as typeof import("../../../src/core/scheduler/autoLoopHold")).autoLoopHolder();
    const LOOP_KEY = PREFIX + "Temp_autoLoop";

    it.each(["true", "false"])("the loop waits, and is as before (%s) at the end", async (before) => {
        sessionStorage.setItem(LOOP_KEY, before);
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        press("S1");
        expect(sessionStorage.getItem(LOOP_KEY)).toBe("false");
        expect(readHolder()).toBe("team selection");
        await jest.advanceTimersByTimeAsync(120_000);
        expect(sessionStorage.getItem(LOOP_KEY)).toBe(before);
        expect(readHolder()).toBeNull();
    });

    it("no other rubric starts", async () => {
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        press("S1");
        expect(readOutput("S1")).toMatch(/^Game calculation 0\/\d+ \.\.\.$/);
        expect(isLocked("hhTsCalcS2")).toBe(true);
        await calculate("S2");
        expect(readOutput("S1")).toContain("Effective power");
        expect(readOutput("S2")).toBe("");
        expect(isLocked("hhTsCalcS2")).toBe(false);
    });

    it("the status line of Best gear stays free of its progress", async () => {
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        press("S1");
        $("#hhTsBestGear").trigger("click");
        await jest.advanceTimersByTimeAsync(120_000);
        // Both have read the six slots.
        expect(sentActions("girl_equipment_list")).toHaveLength(12);
        expect($("#HHTeamGearStatus")).toHaveLength(1);
        expect($("#HHTeamGearStatus").text()).toBe("");
    });

    it("an error is shown and ends it", async () => {
        answers.girl_equipment_list = () => ({ items: [null], items_count: 1 });
        openTeamPopup([...TOP_SIX, SEVENTH], [EIGHTH]);
        await calculate("S1");
        expect(readOutput("S1")).toContain("TypeError");
        expect(readHolder()).toBeNull();
        expect(isLocked("hhTsCalcS1")).toBe(false);
    });
});

describe("the right-hand column", () => {
    it("shows the gear on the team, and gear and skills in the harem", () => {
        const wearing = (id: number, armor: unknown) => rubricGirl(id, 2000, { fields: { armor } });
        openTeamPopup([wearing(1001, [{}, {}]), wearing(1002, { 3: {} })],
            [wearing(1003, [{}]), rubricGirl(1004, 2000, { spent: [1] })]);
        expect($("#hhTsGearState").text()).toBe("Team gear: 3 pieces");
        expect($("#hhTsPrepState").text()).toBe("Gear on 3 girls, skills on 1 girls");
    });

    it("compares the hexagons with the saved team, whatever the order", () => {
        openTeamPopup([...TOP_SIX, SEVENTH]);
        const readState = () => $("#hhTsSavedState").text();
        expect(readState()).toBe("Hexagons = saved team");
        game.teamGirls = [...BEST_IDS].reverse().map((id) => ({ id_girl: id }));
        $("#hhTeamSelectionOpen").trigger("click");
        expect(readState()).toBe("Hexagons = saved team");
        game.teamGirls = WITH_EIGHTH.map((id) => ({ id_girl: id }));
        $("#hhTeamSelectionOpen").trigger("click");
        expect(readState()).toBe("Hexagons differ from the saved team");
    });

    it("asks before Stuff Team works on hexagons that are not saved", () => {
        const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
        const readPopupClass = () => $("#HHAutoPopupGlobalPopup").attr("class");
        openTeamPopup([...TOP_SIX, SEVENTH]);
        game.teamGirls = [];
        $("#hhTsStuff").trigger("click");
        expect(confirm).toHaveBeenCalledTimes(1);
        expect(readPopupClass()).toBe("hhTeamSelectionPopup");
        confirm.mockReturnValue(true);
        $("#hhTsStuff").trigger("click");
        expect(readPopupClass()).not.toBe("hhTeamSelectionPopup");
    });

    it("folds the reason for the wait open and shut", () => {
        openTeamPopup(TOP_SIX);
        const info = document.getElementById("hhTsSlowInfo")!;
        expect(info.style.display).toBe("none");
        $("#hhTsSlowInfoToggle").trigger("click");
        expect(info.style.display).not.toBe("none");
        $("#hhTsSlowInfoToggle").trigger("click");
        expect(info.style.display).toBe("none");
    });
});
