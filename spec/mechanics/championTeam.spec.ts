import type { AutoLoopContext } from "../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../testHelpers/MockHelpers";

// Building the team on the battle page of a champion and of the club champion,
// through the page handler that adds the buttons and the blocks that press them.

const PREFIX = "HHAuto_";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

interface Girl { id_girl: string; figure: number; damage: number }

// The champion asks for the poses 1 to 5 in this order.
//
// Best order: the strongest girl of each pose, then the second strongest.
//   pose:      1   2   3   4   5  | 1   2   3   4  5
//   girl:     11  13  14  15  18  | 12  17  19  -  -
// Worst order, weakest first: 18 20 19 17 16 15 14 13 12 11
const TEAM: Girl[] = [
    { id_girl: "16", figure: 9, damage: 400 },
    { id_girl: "12", figure: 1, damage: 800 },
    { id_girl: "11", figure: 1, damage: 900 },
    { id_girl: "17", figure: 2, damage: 300 },
    { id_girl: "13", figure: 2, damage: 700 },
    { id_girl: "19", figure: 3, damage: 200 },
    { id_girl: "14", figure: 3, damage: 600 },
    { id_girl: "15", figure: 4, damage: 500 },
    { id_girl: "18", figure: 5, damage: 40 },
    { id_girl: "20", figure: 9, damage: 100 },
];

// The same girls, already in the best order; 16 and 20 fill the end.
const SORTED_TEAM: Girl[] = ["11", "13", "14", "15", "18", "12", "17", "19", "16", "20"]
    .map((id) => TEAM.find((girl) => girl.id_girl === id)!);

const setSetting = (name: string, value: string) => localStorage.setItem(`${PREFIX}Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`${PREFIX}Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`${PREFIX}Temp_${name}`, value);

/** Where the script is going: a reload names no page. Null while it stays. */
const readNavigation = () => {
    if (readTemp("autoLoop") !== "false") return null;
    const target = readTemp("LastPageCalled");
    return target ? JSON.parse(target).page : null;
};

describe("Champion team", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedMenuCommand = GM_registerMenuCommand;

    /** What the script did on the page, in order. */
    let actions: string[];
    let menuCommands: Record<string, () => void>;
    /** The orders the script asked the game for. */
    let sentOrders: Record<string, unknown>[];

    function showBattlePage({ page = "champions", team = TEAM, selected = [] as string[], freeDrafts = 0, tickets = 3,
        impression = "0/1,000", hasPoses = true, isDrafting = false } = {}) {
        MockHelper.mockDomain("www.hentaiheroes.com", page === "champions" ? "/champions/3" : "/club-champion.html");
        unsafeWindow.championData = {
            team, freeDrafts, hero_damage: 0,
            champion: { id: 3, poses: hasPoses ? [1, 2, 3, 4, 5] : null },
            fight: { active: false, participants: [] },
        };
        MockHelper.mockPage(page, `
            <div class="champions-top__inner-wrapper"></div>
            <div class="champions-over__champion-info champions-animation">
                ${[1, 2, 3, 4, 5].map((pose) => `<img class="champion-pose" src="https://cdn.example/pictures/poses/${pose}.png">`).join("")}
            </div>
            <div class="stage-progress-bar-wrapper" champion-healing-tooltip='{"impression_info":"${impression}"}'></div>
            <div class="champions-middle__girl-selection champions-animation">
                ${team.map(({ id_girl }) => `<div class="girl-selection__girl-box"><div id_girl="${id_girl}"
                    class="girl-box__draggable ${selected.includes(id_girl) ? "selected" : ""}"></div></div>`).join("")}
            </div>
            <div class="input-field"><span></span><span class="tickets"></span></div>
            <button rel="perform" class="blue_button_L"></button>
            <div class="champions-bottom__footer">
                <button class="champions-bottom__draft-team"></button>
                ${isDrafting ? `<button class="champions-bottom__make-draft"></button>
                    <button class="champions-bottom__confirm-team"></button>` : ""}
            </div>`);
        // jsdom has no innerText of its own.
        Object.defineProperty(document.querySelector(".tickets"), "innerText", { value: `x / ${tickets}` });

        actions = [];
        $(".girl-box__draggable").on("click", function () {
            $(this).toggleClass("selected");
            actions.push(`${$(this).hasClass("selected") ? "select" : "unselect"} ${$(this).attr("id_girl")}`);
        });
        $(".champions-bottom__draft-team").on("click", () => { actions.push("change draft"); });
        $(".champions-bottom__make-draft").on("click", () => { actions.push("new draft"); });
        $(".champions-bottom__confirm-team").on("click", () => { actions.push("confirm"); });
        $("button[rel=perform]").on("click", () => { actions.push("fight"); });
    }

    /** The game's answer to a draft. */
    const answerDraft = (team: (Omit<Girl, "id_girl"> & { id_girl: string | number })[], freeDrafts: number) => $(document).trigger("ajaxComplete", [
        { responseJSON: { success: true, teamArray: team, freeDrafts } },
        { data: "action=champion_team_draft&id_champion=3" },
    ]);

    // Navigation is possible once per page load, so each test loads the script anew.
    function loadScript() {
        jest.resetModules();
        require("../../src/app/stateSetup");
        const { handlePageSpecific } = require("../../src/app/pageHandlers") as typeof import("../../src/app/pageHandlers");
        const { pipeline } = require("../../src/app/pipeline") as typeof import("../../src/app/pipeline");
        const makeContext = (page: string) => ({ currentPage: page, busy: false, lastActionPerformed: "none" }) as unknown as AutoLoopContext;
        return {
            handlePage: (page = "champions") => handlePageSpecific(makeContext(page)),
            /** Runs a block to its end, for at most a minute. */
            runBlock: async (name: string) => {
                const context = makeContext("champions");
                const running = pipeline.find((block) => block.name === name)!.steps[0].fn(context);
                await jest.advanceTimersByTimeAsync(60000);
                expect(await running).toEqual({ ok: true });
                return context.busy;
            },
        };
    }

    /** The numbers on the girls, as "girl:number". */
    const readMarks = (kind: "best" | "worst") => $(`.hhgirlOrder.${kind}`).toArray()
        .map((mark) => ({ number: Number(mark.textContent), girl: $(mark).closest("[id_girl]").attr("id_girl") }))
        .sort((a, b) => a.number - b.number)
        .map(({ number, girl }) => `${girl}:${number}`);

    const findBuildButton = () => $("#updateChampTeamButton");

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        setSetting("autoChampsGirlThreshold", "100");
        MockHelper.mockHeroLevel(500);
        MockHelper.mockEnergiesQuest(50, 100);
        menuCommands = {};
        window.GM_registerMenuCommand = ((name: string, run: () => void) => { menuCommands[name] = run; }) as typeof GM_registerMenuCommand;
        sentOrders = [];
        unsafeWindow.shared!.general = {
            hh_ajax: (params: Record<string, unknown>, onSuccess: (answer: unknown) => void) => {
                sentOrders.push(params);
                onSuccess({ success: true });
            },
        } as unknown as NonNullable<typeof unsafeWindow.shared>["general"];
    });

    afterEach(() => {
        $(document).off();
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        window.GM_registerMenuCommand = savedMenuCommand;
        document.body.innerHTML = "";
        unsafeWindow.championData = undefined;
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("numbers on the girls", () => {
        it("shows the order to fight in and the weakest girls", async () => {
            showBattlePage();

            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);

            expect(readMarks("best")).toEqual(["11:1", "13:2", "14:3", "15:4", "18:5", "12:6", "17:7", "19:8"]);
            expect(readMarks("worst")).toEqual(["18:1", "20:2", "19:3", "17:4", "16:5", "15:6", "14:7", "13:8", "12:9", "11:10"]);
            expect($(".hhgirlOrder.best").attr("title")).toMatch(/^Girl to be used at position \d$/);
        });

        it("reads the poses from the pictures when the game's data names none", async () => {
            showBattlePage({ hasPoses: false });

            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);

            expect(readMarks("best")).toEqual(["11:1", "13:2", "14:3", "15:4", "18:5", "12:6", "17:7", "19:8"]);
        });

        it("leaves out a girl who is not where the game's data has her", async () => {
            showBattlePage();
            $("[id_girl=11]").attr("id_girl", "99");

            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);

            expect(readMarks("best")).toEqual(["12:1", "13:2", "14:3", "15:4", "18:5", "17:7", "19:8"]);
        });

        it("draws them anew after a draft, with the girls it brought", async () => {
            showBattlePage();
            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);
            // Girl 11 now has pose 5 and girl 12 is the only one with pose 1.
            const drafted = TEAM.map((girl) => girl.id_girl === "11" ? { ...girl, figure: 5 } : girl);

            answerDraft(drafted, 0);
            await jest.advanceTimersByTimeAsync(1000);

            expect(readMarks("best")).toEqual(["12:1", "13:2", "14:3", "15:4", "11:5", "17:7", "19:8", "18:10"]);
        });

        it("passes over a request without data as text, and still reads the next draft", async () => {
            showBattlePage();
            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);
            const complete = (settings: object) => () => $(document).trigger("ajaxComplete", [{}, settings]);

            expect(complete({})).not.toThrow();
            expect(complete({ data: new FormData() })).not.toThrow();

            answerDraft(TEAM.map((girl) => girl.id_girl === "11" ? { ...girl, figure: 5 } : girl), 0);
            await jest.advanceTimersByTimeAsync(1000);
            expect(readMarks("best")).toEqual(["12:1", "13:2", "14:3", "15:4", "11:5", "17:7", "19:8", "18:10"]);
        });

        it.each(["champions-bottom__draft-team", "champions-bottom__make-draft", "champions-bottom__confirm-team"])(
            "draws them anew when the player clicks %s", async (button) => {
                showBattlePage({ isDrafting: true });
                await loadScript().handlePage();
                await jest.advanceTimersByTimeAsync(2000);
                $(".hhgirlOrder").remove();

                $(`.${button}`).trigger("click");

                expect(readMarks("best")).toHaveLength(8);
            });

        it("draws them from the menu of the script manager", async () => {
            showBattlePage();
            await loadScript().handlePage();

            menuCommands["Indicate team order"]();

            expect(readMarks("best")).toHaveLength(8);
        });
    });

    describe("buttons", () => {
        it("adds each button once", async () => {
            showBattlePage({ freeDrafts: 2 });
            const { handlePage } = loadScript();

            await handlePage();
            await handlePage();

            expect(findBuildButton().map((_i, button) => button.textContent!).get()).toEqual(["Find best team x10"]);
            expect($("#orderTeam").map((_i, button) => button.textContent!).get()).toEqual(["Order team"]);
            expect(findBuildButton().attr("disabled")).toBeUndefined();
        });

        it("disables the search when no free draft is left", async () => {
            showBattlePage({ freeDrafts: 0 });

            await loadScript().handlePage();
            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(5000);

            expect(findBuildButton().attr("disabled")).toBe("disabled");
            expect(menuCommands["Find best team"]).toBeUndefined();
            expect(actions).toEqual([]);
        });
    });

    describe("search for the best team", () => {
        it("selects the best girl of each pose, unless she is too weak", async () => {
            showBattlePage({ freeDrafts: 5, selected: ["11", "16"], isDrafting: true });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(2500);

            // 18 is the only girl with pose 5 and has 40 damage.
            expect(actions).toEqual(["change draft", "unselect 16", "select 13", "select 14", "select 15"]);
            expect(findBuildButton().text()).toBe("Loop 1/10");
            expect($("#popup_message_champ").text()).toContain("Auto team Loops : 1/10 (50sec)");
            expect(readTemp("autoLoop")).toBe("false");
        });

        it("keeps a selected girl when the draft names the ids as numbers", async () => {
            showBattlePage({ freeDrafts: 5, selected: ["11", "16"], isDrafting: true });
            await loadScript().handlePage();
            answerDraft(TEAM.map((girl) => ({ ...girl, id_girl: Number(girl.id_girl) })), 5);

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(2500);

            expect(actions).toEqual(["change draft", "unselect 16", "select 13", "select 14", "select 15"]);
        });

        it("logs one line per draft with every girl and what happens to her", async () => {
            const log = jest.spyOn(console, "log");
            showBattlePage({ freeDrafts: 5, selected: ["11", "16"], isDrafting: true });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(2500);

            const lines = log.mock.calls.map(([line]) => String(line)).filter((line) => line.includes("Champion draft "));
            expect(lines).toHaveLength(1);
            expect(lines[0]).toContain("Champion draft 1/10 on /champions/3: team=11,13,14,15,-1 selected=11"
                + " click=13,14,15 unselect=16 offered=10 minPower=100 heroDamage=0 freeDrafts=5");
        });

        it("takes 50000 damage as the threshold when the player sets none", async () => {
            setSetting("autoChampsGirlThreshold", "0");
            const team = TEAM.map((girl) => ({ ...girl, damage: girl.id_girl === "13" ? 50000 : 49999 }));
            showBattlePage({ team, freeDrafts: 5, isDrafting: true });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(2500);

            expect(actions).toEqual(["change draft", "select 13"]);
        });

        it("counts the hero's damage towards the threshold", async () => {
            showBattlePage({ freeDrafts: 5, isDrafting: true });
            (unsafeWindow.championData as { hero_damage: number }).hero_damage = 60;
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(2500);

            expect(actions).toEqual(["change draft", "select 11", "select 13", "select 14", "select 15", "select 18"]);
        });

        it("fills the team with the second best girls when the player keeps them", async () => {
            setSetting("autoChampsTeamKeepSecondLine", "true");
            showBattlePage({ freeDrafts: 5, isDrafting: true });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(2500);

            expect(actions).toEqual(["change draft", "select 11", "select 13", "select 14", "select 15", "select 12"]);
        });

        it("asks for drafts until the free ones are used, then confirms and reloads", async () => {
            showBattlePage({ freeDrafts: 2, selected: ["11", "13", "14", "15"], isDrafting: true });
            $(".champions-bottom__make-draft").on("click", () => { answerDraft(TEAM, actions.filter((action) => action === "new draft").length === 1 ? 1 : 0); });
            $(".champions-bottom__confirm-team").on("click", () => { $(".champions-bottom__make-draft").remove(); });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(60000);

            expect(actions).toEqual(["change draft", "new draft", "new draft", "confirm"]);
            expect($("#popup_message_champ")).toHaveLength(0);
            expect(findBuildButton().text()).toBe("Find best team x10");
            expect(JSON.parse(readTemp("lastNavTarget")!)).toMatchObject({ page: "/champions/3" });
            expect(sentOrders).toEqual([]);
        });

        it("stops after the loops the player allows", async () => {
            setSetting("autoChampsTeamLoop", "2");
            showBattlePage({ freeDrafts: 50, selected: ["11", "13", "14", "15"], isDrafting: true });
            $(".champions-bottom__confirm-team").on("click", () => { $(".champions-bottom__make-draft").remove(); });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(60000);

            // The loop after the last one only confirms.
            expect(actions).toEqual(["change draft", "new draft", "new draft", "confirm"]);
        });

        it("puts the team in order afterwards when it is built automatically", async () => {
            setSetting("autoBuildChampsTeam", "true");
            setSetting("autoChampsTeamLoop", "1");
            showBattlePage({ team: SORTED_TEAM, freeDrafts: 50, selected: ["11", "13", "14", "15"], isDrafting: true });
            // The draft swaps the first two girls.
            const [first, second, ...others] = SORTED_TEAM;
            $(".champions-bottom__make-draft").on("click", () => {
                $("[id_girl=11]").parent().before($("[id_girl=13]").parent());
                answerDraft([second, first, ...others], 1);
            });
            $(".champions-bottom__confirm-team").on("click", () => { $(".champions-bottom__make-draft").remove(); });
            await loadScript().handlePage();

            findBuildButton().trigger("click");
            await jest.advanceTimersByTimeAsync(120000);

            expect(sentOrders.map((order) => order.team_order))
                .toEqual([["11", "13", "14", "15", "18", "12", "17", "19", "16", "20"]]);
        });
    });

    describe("ordering the team", () => {
        it.each([
            { page: "champions", type: "champion", url: "/champions/3" },
            { page: "club_champion", type: "club_champion", url: "/club-champion.html" },
        ])("swaps girl by girl on $page and reloads", async ({ page, type, url }) => {
            // 13 and 11 have changed places, and so have 18 and 15.
            const team = ["13", "11", "14", "18", "15", "12", "17", "19", "16", "20"]
                .map((id) => TEAM.find((girl) => girl.id_girl === id)!);
            showBattlePage({ page, team });
            await loadScript().handlePage(page);
            await jest.advanceTimersByTimeAsync(2000);

            $("#orderTeam").trigger("click");
            expect($("#orderTeam").attr("disabled")).toBe("disabled");
            await jest.advanceTimersByTimeAsync(60000);

            expect(sentOrders).toEqual([
                {
                    action: "champion_team_reorder", id_champion: 3, champion_type: type,
                    team_order: ["11", "13", "14", "18", "15", "12", "17", "19", "16", "20"],
                },
                {
                    action: "champion_team_reorder", id_champion: 3, champion_type: type,
                    team_order: ["11", "13", "14", "15", "18", "12", "17", "19", "16", "20"],
                },
            ]);
            expect($(".switching")).toHaveLength(0);
            expect(JSON.parse(readTemp("lastNavTarget")!)).toMatchObject({ page: url });
        });

        it.each([
            { way: "with its error popup", hasPopup: true, waitMs: 10_000 },
            // The rest for the server after a request grows with its duration.
            { way: "without an answer in 20 s", hasPopup: false, waitMs: 120_000 },
        ])("reloads after the first swap the game refuses $way", async ({ hasPopup, waitMs }) => {
            showBattlePage({ team: [...SORTED_TEAM].reverse() });
            unsafeWindow.shared!.general = {
                hh_ajax: (params: Record<string, unknown>) => {
                    sentOrders.push(params);
                    if (hasPopup) $("body").append(`<div id="simple_text_popup"></div>`);
                },
            } as unknown as NonNullable<typeof unsafeWindow.shared>["general"];
            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);

            $("#orderTeam").trigger("click");
            await jest.advanceTimersByTimeAsync(waitMs);

            expect(sentOrders).toHaveLength(1);
            expect(JSON.parse(readTemp("lastNavTarget")!)).toMatchObject({ page: "/champions/3" });
        });

        it("sends nothing for a team in order", async () => {
            showBattlePage({ team: SORTED_TEAM });
            await loadScript().handlePage();
            await jest.advanceTimersByTimeAsync(2000);

            $("#orderTeam").trigger("click");
            await jest.advanceTimersByTimeAsync(60000);

            expect(sentOrders).toEqual([]);
            expect(readTemp("lastNavTarget")).not.toBeNull();
        });
    });

    describe.each([
        { block: "handleChampion", page: "champions", builtFor: "champ_3", nextPage: "/champions-map.html" },
        { block: "handleClubChampion", page: "club_champion", builtFor: "club", nextPage: "/clubs.html" },
    ])("before the first fight of $block", ({ block, page, builtFor, nextPage }) => {
        it("starts the search and remembers it", async () => {
            setSetting("autoBuildChampsTeam", "true");
            showBattlePage({ page, freeDrafts: 5 });

            expect(await loadScript().runBlock(block)).toBe(true);

            expect(actions[0]).toBe("change draft");
            expect(actions).not.toContain("fight");
            expect(readTemp("champBuildTeam")).toBe(builtFor);
        });

        it("fights with the team it has built", async () => {
            setSetting("autoBuildChampsTeam", "true");
            setTemp("champBuildTeam", builtFor);
            showBattlePage({ page, freeDrafts: 5 });

            expect(await loadScript().runBlock(block)).toBe(true);

            expect(actions).toEqual(["fight"]);
            expect(readTemp("champBuildTeam")).toBeNull();
            expect(readNavigation()).toBe(nextPage);
        });

        it("builds again when the last team was for another fight", async () => {
            setSetting("autoBuildChampsTeam", "true");
            setTemp("champBuildTeam", "champ_5");
            showBattlePage({ page, freeDrafts: 5 });

            await loadScript().runBlock(block);

            expect(actions).not.toContain("fight");
            expect(readTemp("champBuildTeam")).toBe(builtFor);
        });

        it("fights without a new team when no free draft is left", async () => {
            setSetting("autoBuildChampsTeam", "true");
            showBattlePage({ page, freeDrafts: 0 });

            await loadScript().runBlock(block);

            expect(actions).toEqual(["fight"]);
            expect(readTemp("champBuildTeam")).toBeNull();
        });

        it("fights at once when the player builds the team", async () => {
            showBattlePage({ page, freeDrafts: 5 });

            await loadScript().runBlock(block);

            expect(actions).toEqual(["fight"]);
        });
    });
});
