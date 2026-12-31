import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// "Unequip All" on the team page, asked through the page handler and the team
// popup: the two requests, the address they are sent from, and the reload.

const LEADER = 1001;
const SECOND = 1002;

// randomInterval(a, b) is the middle of the two, see beforeEach.
const RELOAD_LOG = "safeReload: scheduled in 350ms";

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls"];
const saved: Record<string, unknown> = {};

let handlePageSpecific: (context: AutoLoopContext) => Promise<void>;

function loadPage() {
    jest.resetModules();
    ({ handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers"));
    // index.ts connects these.
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    setAutoLoopKick(jest.fn());
}

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");

interface SentRequest {
    params: Record<string, unknown>;
    path: string;
    answer: () => void;
}

let sent: SentRequest[] = [];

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
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 1_000_000 } },
        general: {
            hh_ajax: (params: Record<string, unknown>, onAnswer: (data: unknown) => void) => {
                sent.push({ params, path: window.location.pathname, answer: () => onAnswer({ success: true }) });
            },
        },
    };
    loadPage();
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

/** The team page with these girls in the hexagons, by position, and its popup open. */
function openTeamPopup(positions: Array<number | null>) {
    MockHelper.mockDomain("www.hentaiheroes.com", "edit-team.html", "battle_type=leagues");
    MockHelper.mockPage("edit-team", `<div id="contains_all"><section></section></div><div class="team-hexagon">${
        positions.map((id, position) => id === null ? "" :
            `<div class="team-member-container" data-team-member-position="${position}" data-girl-id="${id}"></div>`).join("")
    }</div>`);
    game.availableGirls = [[LEADER, "Girl_1"], [SECOND, "Girl_2"]].map(([id, name]) => ({
        id_girl: id, name, class: 1, element: "fire", figure: 1, armor: [],
    }));
    void handlePageSpecific({
        busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
        currentPage: "edit-team",
    });
    $("#hhTeamSelectionOpen").trigger("click");
}

const pressUnequipAll = () => { $("#hhTsUnequip").trigger("click"); };

describe("Unequip All", () => {
    it("takes all gear off, then, once answered, that of the girl on position 0", async () => {
        openTeamPopup([LEADER, SECOND]);
        pressUnequipAll();
        await pass(0);
        expect(sent.map(({ params }) => params)).toEqual([{ action: "girl_equipment_unequip_all_girls" }]);

        sent[0].answer();
        expect(sent.map(({ params }) => params)).toEqual([
            { action: "girl_equipment_unequip_all_girls" },
            { action: "girl_equipment_unequip_all", id_girl: 1001 },
        ]);
    });

    it("sends both requests from the girl's address and restores the page's", async () => {
        openTeamPopup([LEADER, SECOND]);
        pressUnequipAll();
        expect(window.location.pathname).toBe("/characters/1001");

        sent[0].answer();
        expect(window.location.pathname).toBe("/characters/1001");
        expect(sent.map(({ path }) => path)).toEqual(["/characters/1001", "/characters/1001"]);

        sent[1].answer();
        expect(window.location.pathname).toBe("/edit-team.html");
        expect(window.location.search).toBe("?battle_type=leagues");
    });

    it("reloads after the second answer and not before", async () => {
        openTeamPopup([LEADER, SECOND]);
        pressUnequipAll();
        sent[0].answer();
        await pass(0);
        expect(readLog()).not.toContain(RELOAD_LOG);

        sent[1].answer();
        await pass(0);
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it("sends nothing more for a second click, neither while it runs nor before the reload", async () => {
        openTeamPopup([LEADER, SECOND]);
        pressUnequipAll();
        pressUnequipAll();
        expect(sent).toHaveLength(1);
        expect($("#hhTsUnequip").hasClass("tsDisabled")).toBe(true);

        sent[0].answer();
        pressUnequipAll();
        sent[1].answer();
        await pass(0);
        pressUnequipAll();
        expect(sent).toHaveLength(2);
        expect($("#hhTsUnequip").hasClass("tsDisabled")).toBe(true);
    });

    it("can be pressed again after the game refused", async () => {
        openTeamPopup([LEADER, SECOND]);
        pressUnequipAll();
        $("body").append(`<div id="simple_text_popup"></div>`);
        await pass(1_000);
        expect($("#hhTsUnequip").hasClass("tsDisabled")).toBe(false);

        $("#simple_text_popup").remove();
        pressUnequipAll();
        expect(sent).toHaveLength(2);
    });

    // Closing the game's popup reloads the address of the page.
    it("restores the page's address when the game refuses", async () => {
        openTeamPopup([LEADER, SECOND]);
        pressUnequipAll();
        $("body").append(`<div id="simple_text_popup"></div>`);
        await pass(1_000);
        expect(window.location.pathname).toBe("/edit-team.html");
        expect(sent).toHaveLength(1);
        expect(readLog()).not.toContain(RELOAD_LOG);
    });

    it.each([
        ["no slot for position 0", [null, SECOND]],
        ["nobody in the hexagons", []],
    ])("sends nothing with %s", async (_case, positions) => {
        openTeamPopup(positions);
        pressUnequipAll();
        await pass(0);
        expect(sent).toEqual([]);
        expect(window.location.pathname).toBe("/edit-team.html");
        expect(readLog()).toContain("Error: can't get mandatory girl id, cancel action");
    });
});
