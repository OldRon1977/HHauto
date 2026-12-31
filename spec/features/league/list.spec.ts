import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { FOUGHT, HERO_ID, leaveLeague, showLeague } from "../../testHelpers/LeaguePage";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { GREEN, ORANGE, RED } from "../../testHelpers/SeasonArena";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

function makeContext(): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "leaderboard",
    };
}

// What the script does once per page load is remembered in its modules, so each test loads it anew.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    // The texts of the buttons.
    require("../../../src/ui/i18n/en");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    return {
        tick: () => handlePageSpecific(makeContext()),
        /** One tick, and the simulations it starts. */
        show: async () => {
            await handlePageSpecific(makeContext());
            await jest.advanceTimersByTimeAsync(1000);
        },
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const LIST_KEY = "HHAuto_Temp_LeagueOpponentList";
const readList = () => JSON.parse(sessionStorage.getItem(LIST_KEY) ?? "null");
/** The log is written with a delay. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

const button = (id: number) => $(`#row-${id} a.go_pre_battle`);
const readScore = (id: number) => {
    const visible = button(id).clone();
    visible.find("span").remove();
    return visible.text().trim();
};
const readScoreClass = (id: number) => button(id).find(".matchRatingNew").attr("class");
const readOrder = () => $(".data-list .body-row").toArray().map(row => Number(row.id.replace("row-", "")));
const readShown = () => $(".data-list .body-row:visible").toArray().map(row => Number(row.id.replace("row-", "")));

describe("the opponent list of the league", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    // Compiling the whole script takes longer than an async test may.
    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
            return (this.closest(`[style*="display: none"]`) ? [] : [{}]) as unknown as DOMRectList;
        };
        // jsdom has no innerText of its own.
        Object.defineProperty(HTMLElement.prototype, "innerText", {
            configurable: true,
            get(this: HTMLElement) { return this.textContent; },
        });
        localStorage.clear();
        sessionStorage.clear();
        setSetting("showCalculatePower", "true");
        setSetting("leagueListDisplayPowerCalc", "true");
        MockHelper.mockHeroLevel(100);
        (unsafeWindow.shared!.Hero as unknown as { infos: { id: number } }).infos.id = HERO_ID;
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        HTMLElement.prototype.getClientRects = savedRects;
        leaveLeague();
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("the chances to win", () => {
        it("puts the chance and the expected points on the fight button", async () => {
            showLeague([{ ego: RED }, { ego: ORANGE }, { ego: GREEN }]);
            await loadPage().show();

            expect([1000, 1001, 1002].map(readScore)).toEqual(["0.00% (4.0)", "60.00% (19.0)", "100.00% (25.0)"]);
            expect([1000, 1001, 1002].map(readScoreClass))
                .toEqual(["matchRatingNew minus", "matchRatingNew close", "matchRatingNew plus"]);
        });

        it("adds nothing while the power calculation is switched off", async () => {
            setSetting("showCalculatePower", "false");
            showLeague([{ ego: GREEN }]);
            await loadPage().show();

            expect(readScore(1000)).toBe("Go!");
            expect($("#HideBeatenOppo, #change_team, #RefreshOppoList, #sortPowerCalc")).toHaveLength(0);
        });

        it("leaves the buttons alone while the display in the league is switched off", async () => {
            setSetting("leagueListDisplayPowerCalc", "false");
            showLeague([{ ego: GREEN }]);
            await loadPage().show();

            expect(readScore(1000)).toBe("Go!");
            expect($("#RefreshOppoList, #sortPowerCalc")).toHaveLength(0);
            expect($("#HideBeatenOppo")).toHaveLength(1);
            expect($("#change_team").attr("href")).toBe("/teams.html?battle_type=leagues");
        });

        it("simulates only the opponents with an open fight", async () => {
            showLeague([{ ego: GREEN, fights: [FOUGHT, FOUGHT, FOUGHT] }, { ego: GREEN, fights: [FOUGHT, FOUGHT, null] }]);
            await loadPage().show();

            expect(readList().opponentsList.map((o: { opponent_id: number }) => o.opponent_id)).toEqual([1001]);
        });

        it("leaves an opponent alone that another script has rated", async () => {
            showLeague([{ ego: GREEN, extra: `<div class="matchRating">99%</div>` }, { ego: GREEN }]);
            await loadPage().show();

            expect([1000, 1001].map(readScore)).toEqual(["Go!", "100.00% (25.0)"]);
        });

        it("goes on with the next opponent when one cannot be simulated", async () => {
            showLeague([{ ego: GREEN, isBroken: true }, { ego: GREEN }]);
            await loadPage().show();

            expect([1000, 1001].map(readScore)).toEqual(["Go!", "100.00% (25.0)"]);
            expect(readLog()).toContain("Simulation failed for one opponent, skipping it");
        });

        it("says in the log when the page has no opponents", async () => {
            showLeague([{ ego: GREEN }]);
            delete (unsafeWindow as unknown as Record<string, unknown>).opponents_list;
            await loadPage().show();

            expect(readScore(1000)).toBe("Go!");
            expect($("#HideBeatenOppo")).toHaveLength(1);
            expect(readLog()).toContain("ERROR: Can't find opponent list");
        });

        it("draws once per page load", async () => {
            showLeague([{ ego: GREEN }]);
            const { show } = loadPage();
            await show();
            button(1000).html("Go!");
            await show();

            expect(readScore(1000)).toBe("Go!");
            expect($("#HideBeatenOppo")).toHaveLength(1);
            expect($("#change_team")).toHaveLength(1);
        });

        it("adds the styles once per page load", async () => {
            const addStyle = jest.spyOn(globalThis as unknown as { GM_addStyle: (css: string) => void }, "GM_addStyle");
            showLeague([{ ego: GREEN }]);
            const { show } = loadPage();
            await show();
            await show();

            expect(addStyle.mock.calls.filter(([css]) => css.startsWith(".powerLevelScouter {"))).toHaveLength(1);
            expect(addStyle.mock.calls.filter(([css]) => css.startsWith(".leagues_middle_header_script {"))).toHaveLength(1);
        });
    });

    describe("the stored list", () => {
        it("keeps what was simulated for two minutes", async () => {
            showLeague([{ ego: ORANGE }]);
            await loadPage().show();

            const { expirationDate, opponentsList } = readList();
            expect(expirationDate).toBe(NOW + 120_000);
            expect(opponentsList).toEqual([expect.objectContaining(
                { opponent_id: 1000, nickname: "Player_1000", power: 100, simuPoints: 19 })]);
        });

        it("is written after every opponent, not after the last", async () => {
            showLeague([{ ego: GREEN }, { ego: GREEN }, { ego: GREEN }]);
            await loadPage().tick();
            expect(readList().opponentsList).toHaveLength(1);

            await jest.advanceTimersByTimeAsync(10);
            expect(readList().opponentsList).toHaveLength(2);
        });

        it("is used again on the next page load", async () => {
            showLeague([{ ego: GREEN }]);
            await loadPage().show();
            // Simulated anew, this opponent would be red.
            showLeague([{ ego: RED }]);
            await loadPage().show();

            expect(readScore(1000)).toBe("100.00% (25.0)");
        });

        it("is simulated anew after two minutes", async () => {
            showLeague([{ ego: GREEN }]);
            await loadPage().show();
            jest.setSystemTime(NOW + 121_000);
            showLeague([{ ego: RED }]);
            await loadPage().show();

            expect(readScore(1000)).toBe("0.00% (4.0)");
            expect(readList().opponentsList).toEqual([expect.objectContaining({ opponent_id: 1000, simuPoints: 4 })]);
        });
    });

    describe("the buttons above the list", () => {
        it("sorts by the chance to win", async () => {
            showLeague([{ ego: RED }, { ego: GREEN }, { ego: ORANGE }]);
            await loadPage().show();
            $("#sortPowerCalc").trigger("click");

            // The hero has no score and counts as 0 % with 0 points.
            expect(readOrder()).toEqual([1001, 1002, 1000, HERO_ID]);
        });

        it("sorts by the points when the chance is the same", async () => {
            // Both lost for sure. Of 3000 ego 1000 or 2000 are gone: 3 + 4 or 3 + 7 points.
            showLeague([{ ego: RED }, { ego: 3000 }]);
            await loadPage().show();
            expect([1000, 1001].map(readScore)).toEqual(["0.00% (4.0)", "0.00% (8.8)"]);
            $("#sortPowerCalc").trigger("click");

            expect(readOrder()).toEqual([1001, 1000, HERO_ID]);
        });

        it("offers no sorting without a score", async () => {
            showLeague([{ ego: GREEN, fights: [FOUGHT, FOUGHT, FOUGHT] }]);
            await loadPage().show();

            expect($("#sortPowerCalc")).toHaveLength(0);
            expect($("#RefreshOppoList")).toHaveLength(1);
        });

        it("puts the refresh left of the change of the team", async () => {
            showLeague([{ ego: GREEN }]);
            await loadPage().show();

            expect($(".change_team_container").prev().find("#RefreshOppoList")).toHaveLength(1);
        });

        it("puts the sorting below the refresh", async () => {
            showLeague([{ ego: GREEN }]);
            await loadPage().show();

            const ids = $(".change_team_container").prev().find("label").toArray().map(label => label.id);
            expect(ids).toEqual(["RefreshOppoList", "sortPowerCalc"]);
        });

        describe("a refresh", () => {
            const summarize = () => readList().opponentsList
                .map((o: { opponent_id: number, simuPoints: number }) => [o.opponent_id, o.simuPoints]);

            // What is stored is from before a change: the opponent was green.
            beforeEach(async () => {
                showLeague([{ ego: GREEN }]);
                await loadPage().show();
                showLeague([{ ego: RED }, { ego: ORANGE }, { ego: RED }]);
            });

            it("simulates all opponents anew, as often as the player wants", async () => {
                await loadPage().show();
                expect($("#RefreshOppoList").text()).toBe("Refresh Opponent list");
                expect(readScore(1000)).toBe("100.00% (25.0)");

                for (let i = 0; i < 2; i++) {
                    $("#RefreshOppoList").trigger("click");
                    await jest.advanceTimersByTimeAsync(1000);
                    expect([1000, 1001, 1002].map(readScore)).toEqual(["0.00% (4.0)", "60.00% (19.0)", "0.00% (4.0)"]);
                    expect(summarize()).toEqual([[1000, 4], [1001, 19], [1002, 4]]);
                    expect($("#RefreshOppoList, #sortPowerCalc")).toHaveLength(2);
                }
            });

            it("takes the place of a simulation still going on", async () => {
                await loadPage().tick();
                await jest.advanceTimersByTimeAsync(10);
                $("#RefreshOppoList").trigger("click");
                await jest.advanceTimersByTimeAsync(1000);

                expect(readScore(1000)).toBe("0.00% (4.0)");
                expect(summarize()).toEqual([[1000, 4], [1001, 19], [1002, 4]]);
            });
        });
    });

    describe("hiding the beaten opponents", () => {
        const beaten = { ego: GREEN, fights: [FOUGHT, FOUGHT, FOUGHT] };
        const halfBeaten = { ego: GREEN, fights: [FOUGHT, FOUGHT, null] };

        it("hides those without an open fight and shows them again", async () => {
            showLeague([beaten, halfBeaten]);
            await loadPage().show();
            expect($("#HideBeatenOppo").text()).toBe("Hide");
            expect(readShown()).toEqual([HERO_ID, 1000, 1001]);

            $("#HideBeatenOppo").trigger("click");
            expect(readShown()).toEqual([HERO_ID, 1001]);
            expect($("#HideBeatenOppo").text()).toBe("Display");

            $("#HideBeatenOppo").trigger("click");
            expect(readShown()).toEqual([HERO_ID, 1000, 1001]);
            expect($("#HideBeatenOppo").text()).toBe("Hide");
        });

        it("remembers the choice for the next page load", async () => {
            showLeague([beaten, halfBeaten]);
            await loadPage().show();
            $("#HideBeatenOppo").trigger("click");
            showLeague([beaten, halfBeaten]);
            await loadPage().show();

            expect(readShown()).toEqual([HERO_ID, 1001]);
            expect($("#HideBeatenOppo").text()).toBe("Display");
        });

        it("hides them again when the game sorts the list and draws it anew", async () => {
            showLeague([beaten, halfBeaten]);
            await loadPage().show();
            $("#HideBeatenOppo").trigger("click");
            $("#row-1000").css("display", "");
            document.querySelector<HTMLElement>(".head-column")!.click();

            expect(readShown()).toEqual([HERO_ID, 1001]);
        });

        it("leaves the list alone on a sort while they are shown", async () => {
            showLeague([beaten]);
            await loadPage().show();
            document.querySelector<HTMLElement>(".head-column")!.click();

            expect(readShown()).toEqual([HERO_ID, 1000]);
        });

        it.each(["beaten_opponents", "league_filter"])("adds no button next to the #%s of another script", async (id) => {
            showLeague([beaten], { header: `<div id="${id}"></div>` });
            await loadPage().show();

            expect($("#HideBeatenOppo")).toHaveLength(0);
        });
    });

    it("simulates neither beaten opponents nor the hero while only one fight at a time is allowed", async () => {
        setSetting("autoLeaguesForceOneFight", "true");
        showLeague([{ ego: GREEN, fights: [FOUGHT, FOUGHT, FOUGHT] }, { ego: GREEN }]);
        await loadPage().show();

        expect(readList().opponentsList.map((o: { opponent_id: number }) => o.opponent_id)).toEqual([1001]);
    });
});
