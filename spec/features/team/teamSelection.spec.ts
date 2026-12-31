import { MockHelper } from "../../testHelpers/MockHelpers";
import { loadTeamScript, openTeamPopup, tickEditTeam } from "../../testHelpers/TeamPages";
import { calculateLikeTheGame, NO_HAREM_SYNERGIES, rubricGirl, type Params } from "../../testHelpers/TeamRubrics";

// The button on the edit-team page, and what applying a proposed team does:
// the request, the theme kept for the gear tools, and the reload. Which team a
// rubric proposes is teamRubrics.spec.ts.

const PREFIX = "HHAuto_";
// randomInterval(a, b) is the middle of the two, see beforeEach.
const RELOAD_LOG = "safeReload: scheduled in 1000ms";

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls", "teamGirls", "synergies"];
const saved: Record<string, unknown> = {};

// The caracs lie 100 apart: the first seven are the strongest.
const GIRLS = [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008].map((id, index) => rubricGirl(id, 2700 - 100 * index));
const HEXAGONS = GIRLS.slice(0, 7);
const OTHERS = GIRLS.slice(7);

const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
const readTheme = () => localStorage.getItem(PREFIX + "Temp_teamTheme");
const readOutput = () => $("#hhTsOutS1").text();

/** Answers the request to save the team; the other requests are answered at once. */
let answerSave: (data: unknown) => void;
let saves: Params[] = [];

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
    saves = [];
    game.synergies = NO_HAREM_SYNERGIES;
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 0 } },
        general: {
            hh_ajax: (params: Params, onAnswer: (data: unknown) => void) => {
                if (params.action === "edit_team") {
                    saves.push(params);
                    answerSave = onAnswer;
                } else {
                    onAnswer(params.action === "team_calculate_caracs"
                        ? calculateLikeTheGame(params) : { items: [], items_count: 0 });
                }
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

/**
 * Lets the popup propose the strongest seven and applies them. By then the page
 * lists the girls with these elements, and those of `gone` no more.
 */
async function applyProposal(elements: Record<number, object>, gone: number[] = []): Promise<void> {
    openTeamPopup(HEXAGONS, OTHERS);
    $("#hhTsCalcS1").trigger("click");
    await jest.advanceTimersByTimeAsync(120_000);
    game.availableGirls = (game.availableGirls as { id_girl: number }[])
        .filter(({ id_girl }) => !gone.includes(id_girl))
        .map((entry) => ({ ...entry, element: undefined, ...elements[entry.id_girl] }));
    $("#hhTsApplyS1").trigger("click");
}

const SUN = { element: "sun" };
const WATER = { element: "water" };

describe("the button", () => {
    it("is added once, however often the page is worked on", () => {
        openTeamPopup(HEXAGONS);
        tickEditTeam();
        expect($("#contains_all section > #hhTeamWorkflow > .tooltipHH > label.myButton#hhTeamSelectionOpen")).toHaveLength(1);
        expect($("[id=hhTeamSelectionOpen]")).toHaveLength(1);
        expect($("#hhTeamSelectionOpen").text()).toBe("Team optimization");
        expect($("#hhTeamWorkflow .tooltipHHtext").text()).not.toBe("");
    });

    it("opens the popup and keeps the blocks waiting", () => {
        openTeamPopup(HEXAGONS);
        expect($("#hhTeamSel")).toHaveLength(1);
        expect(JSON.parse(sessionStorage.getItem(PREFIX + "Temp_workPause") ?? "null")).toMatchObject({ zone: "team" });
    });
});

describe("applying a team", () => {
    it("saves it leader first, keeps its theme and reloads, all after the answer", async () => {
        await applyProposal({ 1001: SUN, 1002: SUN, 1003: SUN, 1004: WATER });
        const proposed = [...readOutput().matchAll(/Girl_(\d+) \(/g)].map(([, id]) => id);
        expect(proposed).toHaveLength(7);
        expect(saves).toEqual([expect.objectContaining({ girls: proposed })]);
        expect(readOutput()).not.toContain("Saved.");
        expect(readTheme()).toBeNull();
        expect(readLog()).not.toContain(RELOAD_LOG);

        answerSave({ success: true });
        expect(readOutput()).toContain("Saved.");
        expect(readTheme()).toBe("sun");
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it("keeps no theme and does not reload when the game refuses", async () => {
        await applyProposal({ 1001: SUN, 1002: SUN, 1003: SUN });
        answerSave({ success: false, error: "refused" });
        expect(readOutput()).toContain("Not saved: refused");
        expect(readTheme()).toBeNull();
        expect(readLog()).not.toContain(RELOAD_LOG);
    });

    it("prefers the element in element_data", async () => {
        const blessed = { element: "water", element_data: { type: "sun" } };
        await applyProposal({ 1001: blessed, 1002: blessed, 1003: blessed });
        answerSave({ success: true });
        expect(readTheme()).toBe("sun");
    });

    it("counts neither a girl without an element nor one the page does not list", async () => {
        await applyProposal({ 1001: SUN, 1002: SUN, 1003: SUN }, [1003]);
        answerSave({ success: true });
        expect(readTheme()).toBe("balanced");
    });
});
