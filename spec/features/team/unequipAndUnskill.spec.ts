import { MockHelper } from "../../testHelpers/MockHelpers";
import { loadTeamScript, openTeamPopup, type TeamPageGirl } from "../../testHelpers/TeamPages";

// "Unequip & Unskill" of the team popup, asked through the page handler: what
// the popup says, which girls are reset for the money, the address the
// requests are sent from, and what happens when the game does not answer.

const game = unsafeWindow as unknown as Record<string, unknown>;
const GAME_KEYS = ["shared", "availableGirls", "teamGirls"];
const saved: Record<string, unknown> = {};

// randomInterval(a, b) is the middle of the two, see beforeEach.
const PAUSE_MS = 375;
const RELOAD_LOG = "safeReload: scheduled in 2000ms";

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const readLog = () => jest.mocked(console.log).mock.calls.join("\n");

interface SentRequest {
    params: Record<string, unknown>;
    address: string;
}

let sent: SentRequest[] = [];
/** Whether the game answers the reset of this girl. */
let isAnswered: (girlId: number) => boolean;
/** The game answers this action with its error popup only. */
let refusedAction = "";

const readAddress = () => window.location.pathname + window.location.search;
const readResets = () => sent.filter(({ params }) => params.action === "girl_skills_reset");
const readResetIds = () => readResets().map(({ params }) => params.id_girl);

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
    isAnswered = () => true;
    refusedAction = "";
    game.shared = {
        Hero: { infos: { id: 1, level: 400, class: 3 }, energies: {}, currencies: { soft_currency: 1_000_000_000 } },
        general: {
            hh_ajax: (params: Record<string, unknown>, onAnswer: (data: unknown) => void) => {
                sent.push({ params, address: readAddress() });
                if (params.action === refusedAction) {
                    $("body").append(`<div id="simple_text_popup"></div>`);
                    return;
                }
                if (params.action !== "girl_skills_reset" || isAnswered(Number(params.id_girl))) {
                    setTimeout(() => onAnswer({ success: true }), 0);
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

// 5M per point: 25M, 100M, nothing, 50M.
const GIRLS: TeamPageGirl[] = [
    { id: 1001, rarity: "mythic", grades: 6, spent: [5] },
    { id: 1002, rarity: "mythic", grades: 6, spent: [6, 10, 4] },
    { id: 1003, rarity: "legendary", grades: 5 },
    { id: 1004, rarity: "legendary", grades: 5, spent: [6, 4] },
];

const openPopup = (girls = GIRLS) => {
    openTeamPopup(girls);
    $("#hhTsPrepare").trigger("click");
};
const launch = (moneyToKeep?: string) => {
    if (moneyToKeep !== undefined) $("#prepareCalcMoneyToKeep").val(moneyToKeep);
    $("#prepareCalcSubmit").trigger("click");
};
const readProgress = () => $("#prepareCalcProgress").text();
const readPopupClass = () => $("#HHAutoPopupGlobalPopup").attr("class");

describe("the popup of Unequip & Unskill", () => {
    it("names the girls with gear and skills and the cost of the reset", () => {
        openTeamPopup(GIRLS);
        (game.availableGirls as { armor: unknown }[])[2].armor = [{ id_girl_armor: 1 }];
        $("#hhTsPrepare").trigger("click");
        expect(readPopupClass()).toBe("prepareCalcMenu");
        const text = $("#HHAutoPopupGlobalContent").text();
        expect(text).toContain("Gear on 1 girls, skills on 3 girls");
        expect(text).toContain("175M");
        expect(sent).toEqual([]);
    });

    it("opens with zeros on a page without its list of girls", () => {
        openTeamPopup(GIRLS);
        delete game.availableGirls;
        $("#hhTsPrepare").trigger("click");
        expect($("#HHAutoPopupGlobalContent").text()).toContain("Gear on 0 girls, skills on 0 girls");
    });

    it("suggests keeping 500 million and takes digits with spaces", () => {
        openPopup();
        const field = document.getElementById("prepareCalcMoneyToKeep") as HTMLInputElement;
        expect(field.value).toBe("500000000");
        field.value = "500 000";
        expect(field.checkValidity()).toBe(true);
        field.value = "500\u202f000";
        expect(field.checkValidity()).toBe(false);
    });

    it("goes back to the team popup", () => {
        openPopup();
        $("#prepareCalcBack").trigger("click");
        expect(readPopupClass()).toBe("hhTeamSelectionPopup");
        expect(document.getElementById("hhTsPrepare")).not.toBeNull();
        expect(sent).toEqual([]);
    });
});

describe("the run of Unequip & Unskill", () => {
    it("takes the gear off first, then resets the girls with skills, most points first", async () => {
        openPopup();
        launch();
        expect(readProgress()).toBe("Taking the gear off all girls...");
        await pass(5_000);
        expect(sent.map(({ params }) => params)).toEqual([
            { action: "girl_equipment_unequip_all_girls" },
            { action: "girl_equipment_unequip_all", id_girl: 1001 },
            { action: "girl_skills_reset", id_girl: 1002 },
            { action: "girl_skills_reset", id_girl: 1004 },
            { action: "girl_skills_reset", id_girl: 1001 },
        ]);
    });

    it("sends each reset from the girl's skill page and restores the address", async () => {
        openPopup();
        launch();
        await pass(5_000);
        expect(readResets().map(({ address }) => address)).toEqual([
            "/girl/1002?resource=skills", "/girl/1004?resource=skills", "/girl/1001?resource=skills",
        ]);
        expect(readAddress()).toBe("/edit-team.html?battle_type=leagues");
    });

    it("pauses between two resets and counts them", async () => {
        openPopup();
        launch();
        await pass(1);
        expect(readResetIds()).toEqual([1002]);
        expect(readProgress()).toBe("Resetting skills: 0/3");
        await pass(PAUSE_MS - 10);
        expect(readResetIds()).toEqual([1002]);
        await pass(20);
        expect(readResetIds()).toEqual([1002, 1004]);
        expect(readProgress()).toBe("Resetting skills: 1/3");
    });

    // 1000M owned; the resets cost 100M, 50M and 25M in this order.
    it.each([
        ["825 000 000", [1002, 1004, 1001], 0],
        ["825000001", [1002, 1004], 1],
        // Too dear for the first, the cheaper ones still go.
        ["900000001", [1004, 1001], 1],
        ["1000000000", [], 3],
        ["", [1002, 1004, 1001], 0],
        ["abc", [1002, 1004, 1001], 0],
    ])("keeping '%s' resets %j and leaves %i", async (moneyToKeep, ids, keptCount) => {
        openPopup();
        launch(moneyToKeep);
        await pass(1_500);
        expect(readResetIds()).toEqual(ids);
        expect(readProgress()).toBe(`${ids.length} girls reset, ${keptCount} kept for the money limit. Reloading...`);
    });

    it("reloads at the end and not before", async () => {
        openPopup();
        launch();
        await pass(PAUSE_MS * 2);
        expect(readLog()).not.toContain(RELOAD_LOG);
        await pass(PAUSE_MS * 2);
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it("stops after 20 s without an answer, with the address restored, and reloads", async () => {
        isAnswered = (girlId) => girlId !== 1004;
        openPopup();
        launch();
        await pass(PAUSE_MS + 10);
        expect(readAddress()).toBe("/girl/1004?resource=skills");
        await pass(19_900);
        expect(readLog()).not.toContain(RELOAD_LOG);
        await pass(100);
        expect(readResetIds()).toEqual([1002, 1004]);
        expect(readAddress()).toBe("/edit-team.html?battle_type=leagues");
        expect(readProgress()).toBe("1 girls reset, 0 kept for the money limit. Reloading...");
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it.each([
        ["girl_equipment_unequip_all_girls", 1],
        ["girl_equipment_unequip_all", 2],
    ])("ends without a reset when the game refuses %s", async (action, requestCount) => {
        const { autoLoopHolder } = require("../../../src/core/scheduler/autoLoopHold") as typeof import("../../../src/core/scheduler/autoLoopHold");
        refusedAction = action;
        openPopup();
        launch();
        await pass(1_000);
        expect(sent).toHaveLength(requestCount);
        expect(readAddress()).toBe("/edit-team.html?battle_type=leagues");
        expect(autoLoopHolder()).toBeNull();
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it("ends without a request when nobody is on position 0", async () => {
        const { autoLoopHolder } = require("../../../src/core/scheduler/autoLoopHold") as typeof import("../../../src/core/scheduler/autoLoopHold");
        openPopup();
        $('[data-team-member-position="0"]').remove();
        launch();
        await pass(0);
        expect(sent).toEqual([]);
        expect(autoLoopHolder()).toBeNull();
        expect(readLog()).toContain(RELOAD_LOG);
    });

    it("locks both buttons and keeps the loop's actions out until it is done", async () => {
        const { autoLoopHolder } = require("../../../src/core/scheduler/autoLoopHold") as typeof import("../../../src/core/scheduler/autoLoopHold");
        openPopup();
        expect(autoLoopHolder()).toBeNull();
        launch();
        for (const id of ["prepareCalcSubmit", "prepareCalcBack"]) {
            expect(document.getElementById(id)!.style.pointerEvents).toBe("none");
        }
        expect(autoLoopHolder()).toBe("prepare for calculation");
        await pass(5_000);
        expect(autoLoopHolder()).toBeNull();
    });
});
