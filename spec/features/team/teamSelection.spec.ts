import { MockHelper } from "../../testHelpers/MockHelpers";
import { loadTeamScript, openTeamPopup, tickEditTeam, type TeamPageGirl } from "../../testHelpers/TeamPages";

// The button on the edit-team page, and what applying a proposed team does:
// the request, the theme kept for the gear tools, and the reload. The proposal
// itself is not calculated here, the popup's actions are called directly.

const PREFIX = "HHAuto_";
// randomInterval(a, b) is the middle of the two, see beforeEach.
const RELOAD_LOG = "safeReload: scheduled in 1000ms";

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls", "teamGirls"];
const saved: Record<string, unknown> = {};

const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
const readTheme = () => localStorage.getItem(PREFIX + "Temp_teamTheme");

let answer: (data: unknown) => void;
let sent: Record<string, unknown>[] = [];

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
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 0 } },
        general: {
            hh_ajax: (params: Record<string, unknown>, onAnswer: (data: unknown) => void) => {
                sent.push(params);
                answer = onAnswer;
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

const girl = (id: number): TeamPageGirl => ({ id, rarity: "mythic", grades: 5 });
const GIRLS = [girl(1001), girl(1002), girl(1003), girl(1004)];

/** Opens the popup and applies a team; the returned list takes the outcome. */
function applyTeam(ids: number[], elements: Record<number, object>): unknown[][] {
    const { TeamSelectionPopup } = require("../../../src/Module/TeamSelectionPopup") as typeof import("../../../src/Module/TeamSelectionPopup");
    const open = jest.spyOn(TeamSelectionPopup, "open");
    openTeamPopup(GIRLS);
    game.availableGirls = (game.availableGirls as { id_girl: number }[])
        .map((entry) => ({ ...entry, element: undefined, ...elements[entry.id_girl] }));
    const outcomes: unknown[][] = [];
    open.mock.calls[0][0].saveTeam(ids, (...outcome) => outcomes.push(outcome));
    return outcomes;
}

const SUN = { element: "sun" };
const WATER = { element: "water" };

describe("the button", () => {
    it("is added once, however often the page is worked on", () => {
        openTeamPopup(GIRLS);
        tickEditTeam();
        expect($("#contains_all section > #hhTeamWorkflow > .tooltipHH > label.myButton#hhTeamSelectionOpen")).toHaveLength(1);
        expect($("[id=hhTeamSelectionOpen]")).toHaveLength(1);
        expect($("#hhTeamSelectionOpen").text()).toBe("Team optimization");
        expect($("#hhTeamWorkflow .tooltipHHtext").text()).not.toBe("");
    });

    it("opens the popup and keeps the blocks waiting", () => {
        openTeamPopup(GIRLS);
        expect($("#hhTeamSel")).toHaveLength(1);
        expect(JSON.parse(sessionStorage.getItem(PREFIX + "Temp_workPause") ?? "null")).toMatchObject({ zone: "team" });
    });
});

describe("applying a team", () => {
    it("saves it, keeps its theme and reloads, all after the answer", () => {
        const outcomes = applyTeam([1003, 1001, 1002, 1004], { 1001: SUN, 1002: SUN, 1003: SUN, 1004: WATER });
        expect(sent).toEqual([expect.objectContaining({ action: "edit_team", girls: ["1003", "1001", "1002", "1004"] })]);
        expect(outcomes).toEqual([]);
        expect(readTheme()).toBeNull();
        expect(readLog()).not.toContain(RELOAD_LOG);

        answer({ success: true });
        expect(outcomes).toEqual([[true, ""]]);
        expect(readTheme()).toBe("sun");
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it("keeps no theme and does not reload when the game refuses", () => {
        const outcomes = applyTeam([1001, 1002, 1003], { 1001: SUN, 1002: SUN, 1003: SUN });
        answer({ success: false, error: "refused" });
        expect(outcomes).toEqual([[false, "refused"]]);
        expect(readTheme()).toBeNull();
        expect(readLog()).not.toContain(RELOAD_LOG);
    });

    it("prefers the element in element_data", () => {
        const blessed = { element: "water", element_data: { type: "sun" } };
        applyTeam([1001, 1002, 1003], { 1001: blessed, 1002: blessed, 1003: blessed });
        answer({ success: true });
        expect(readTheme()).toBe("sun");
    });

    it("counts neither a girl without an element nor one the page does not list", () => {
        applyTeam([1001, 1002, 1003, 1999], { 1001: SUN, 1002: SUN });
        answer({ success: true });
        expect(readTheme()).toBe("balanced");
    });
});
