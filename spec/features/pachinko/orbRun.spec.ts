import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// What the script does once per page load is remembered in its modules, so each test loads it anew.
// Everything goes through the page handler, the button and the answers of the game.
function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    const kick = jest.fn();
    setAutoLoopKick(kick);
    const context: AutoLoopContext = {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "pachinko",
    };
    return { kick, tick: () => handlePageSpecific(context) };
}

const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
const countReloads = () => readLog().match(/safeReload: scheduled/g)?.length ?? 0;

const girls = (marker: string, count: number) =>
    `<div class="${marker}" data-rewards='${JSON.stringify(new Array(count).fill({ id_girl: 1 }))}'></div>`;

interface Panel {
    type?: string;
    orbs?: Record<string, number>;
    /** The content of the prize list, undefined for a page without the list. */
    prizes?: string;
}

/** The pachinko page. Returns the names of the orb buttons in the order they are clicked. */
function showPanel({ type = "mythic", orbs = { o_m1: 5, o_m3: 2 }, prizes = girls("pachinko-pool-girl", 3) }: Panel = {}): string[] {
    MockHelper.mockDomain("www.hentaiheroes.com", "pachinko.html");
    MockHelper.mockPage("pachinko", `<div id="contains_all"><section>
        <div class="playing-zone" type-panel="${type}">
          <div id="playzone-replace-info"><div class="cover"><h2>Pachinko</h2></div></div>
          <div class="game-rewards">${prizes === "missing" ? "" : `<div class="list-prizes">${prizes}</div>`}</div>
          <div class="btns-section">${Object.entries(orbs).map(([name, count]) =>
            `<button class="blue_button_L" orb_name="${name}"><span total_orbs>${count}</span></button>`).join("")}</div>
        </div></section></div>`);
    const pulls: string[] = [];
    $("button[orb_name]").on("click", function () { pulls.push($(this).attr("orb_name")!); });
    return pulls;
}

/** The answer of the game to a pull. */
function answer(response: unknown, data = "action=play&class=Pachinko"): void {
    $(document).trigger("ajaxComplete", [{ responseText: JSON.stringify(response) }, { data }]);
}
const answerOrbs = (orbs: Record<string, number>) =>
    answer({ success: true, rewards: { heroChangesUpdate: { orbs } } });

const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

const isPopupOpen = () => $("#HHAutoPopupGlobal").length > 0 && $("#HHAutoPopupGlobal").css("display") !== "none";
const readPopupClass = () => $("#HHAutoPopupGlobalPopup").attr("class");
const readError = () => $("#PachinkoError").text();
const readSpent = () => $("#PachinkoOrbsSpent").text();
const readProgress = () => $("#PachinkoPlayedTimes").text();

async function openPopup() {
    const page = loadPage();
    await page.tick();
    $("#PachinkoButton").trigger("click");
    return page;
}

interface Choice { orbs?: string; orbName?: string; switches?: string[] }

/** Starts a run; the first pull is taken 500 ms later. */
async function launch({ orbs = "3", orbName, switches = [] }: Choice = {}) {
    const page = await openPopup();
    if (orbName) $("#PachinkoSelector").val(orbName);
    $("#PachinkoXTimes").val(orbs);
    for (const id of switches) $(`#${id}`).prop("checked", true);
    $("#PachinkoPlayX").trigger("click");
    return page;
}

describe("the run of several pulls", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;
    const savedInnerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText");
    const savedMenuCommand = GM_registerMenuCommand;
    let menuCommands: Record<string, () => void>;

    // Compiling the whole script takes longer than an async test may.
    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        // jsdom lays nothing out: jQuery's :visible needs a client rect, and innerText is missing.
        HTMLElement.prototype.getClientRects = function () {
            return (this.closest("[data-unseen]") ? [] : [{}]) as unknown as DOMRectList;
        };
        Object.defineProperty(HTMLElement.prototype, "innerText", {
            configurable: true,
            get(this: HTMLElement) { return this.textContent; },
        });
        menuCommands = {};
        window.GM_registerMenuCommand = ((name: string, run: () => void) => { menuCommands[name] = run; }) as typeof GM_registerMenuCommand;
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        localStorage.setItem("HHAuto_Temp_autoLoopTimeMili", "1700");
        MockHelper.mockHeroLevel(15);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        // The handlers of the script this test has loaded.
        $(document).off();
        HTMLElement.prototype.getClientRects = savedRects;
        if (savedInnerText) Object.defineProperty(HTMLElement.prototype, "innerText", savedInnerText);
        else delete (HTMLElement.prototype as unknown as Record<string, unknown>).innerText;
        window.GM_registerMenuCommand = savedMenuCommand;
        delete unsafeWindow.shared;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("the button", () => {
        it("stands on the page once and opens the popup", async () => {
            showPanel();
            const { tick } = loadPage();
            await tick();
            await tick();
            expect($("[id=PachinkoButton]").length).toBe(1);
            expect($("#contains_all section").children().first().find("#PachinkoButton").text()).toBe("Use Pachinko");
            expect(isPopupOpen()).toBe(false);
            $("#PachinkoButton").trigger("click");
            expect(isPopupOpen()).toBe(true);
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect($("#HHAutoPopupGlobalTitle").text()).toBe("Use Pachinko");
        });

        it("is in the menu of the userscript manager as well", async () => {
            showPanel();
            await loadPage().tick();
            menuCommands["Use Pachinko"]();
            expect(readPopupClass()).toBe("PachinkoMenu");
        });
    });

    describe("the popup", () => {
        const readOptions = () => $("#PachinkoSelector option").toArray().map((option) => $(option).text());
        const isStopSwitchShown = () => $("#PachinkoStopFirstGirl").closest(".labelAndButton").css("display") !== "none";

        it("offers the orbs of the page by the number of pulls", async () => {
            showPanel({ orbs: { o_m1: 5, o_m3: 2, o_ed: 1, o_new7: 4 } });
            await openPopup();
            expect(readOptions()).toEqual(["Pachinko x1", "Pachinko x3", "Pachinko xDraft", "Pachinko xUnknown"]);
            expect($("#PachinkoLeft").text()).toBe("5 orbs remaining.");
            expect($("#PachinkoXTimes").val()).toBe("1");
            expect(readSpent()).toBe("");
        });

        it("names the switches and their hints", async () => {
            showPanel();
            await openPopup();
            const rows = $(".HHAutoScriptMenu .labelAndButton").toArray();
            expect(rows.map((row) => $(row).find(".HHMenuItemName").text()))
                .toEqual(["Fill all orbs", "Bypass no girls", "Stop first girl"]);
            expect($(rows[2]).find(".tooltipHHtext").text()).toBe("Stop when a girl is won.");
        });

        it("fills in all orbs of the chosen kind, or 1", async () => {
            showPanel();
            await openPopup();
            $("#PachinkoFillOrbs").prop("checked", true).trigger("change");
            expect($("#PachinkoXTimes").val()).toBe("5");
            $("#PachinkoSelector").val("o_m3").trigger("change");
            expect($("#PachinkoLeft").text()).toBe("2 orbs remaining.");
            expect($("#PachinkoXTimes").val()).toBe("2");
            $("#PachinkoFillOrbs").prop("checked", false).trigger("change");
            expect($("#PachinkoXTimes").val()).toBe("1");
        });

        it("says so when the page has no orbs", async () => {
            showPanel({ orbs: {} });
            await openPopup();
            expect(readOptions()).toEqual(["No Orbs available."]);
            $("#PachinkoSelector").trigger("change");
            expect($("#PachinkoLeft").text()).toBe("");
        });

        // Event and Epic mark their girls with .girl_shards, Mythic with .pachinko-pool-girl.
        it.each([
            ["event", girls("girl_shards", 5), "5 girls to win", true],
            ["mythic", girls("pachinko-pool-girl", 3), "3 girls to win", true],
            ["equipment", girls("girl_armor", 5), "0 girls to win", false],
        ])("counts the girls of the %s pachinko", async (type, prizes, text, isShown) => {
            showPanel({ type, prizes });
            await openPopup();
            expect($("#girls_to_win").text()).toBe(text);
            expect(isStopSwitchShown()).toBe(isShown);
        });
    });

    describe("does not start", () => {
        it.each([
            ["without a girl to win", { type: "epic", prizes: "" }, "3", "No more any girls available."],
            ["without an orb", { orbs: { o_m1: 0 } }, "1", "No Orbs available."],
            ["with more orbs than there are", {}, "6", "Invalid orbs number : 6"],
            ["with no orbs to spend", {}, "0", "Invalid orbs number : 0"],
            ["with a text for a number", {}, "abc", "Invalid orbs number : NaN"],
        ])("%s", async (_name, panel: Panel, orbs, error) => {
            const pulls = showPanel(panel);
            await launch({ orbs });
            await wait(10_000);
            expect(readError()).toBe(error);
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect(pulls).toEqual([]);
            expect(readTemp("autoLoop")).toBe("true");
        });
    });

    describe("starts without a girl to win", () => {
        it.each([
            ["on the equipment pachinko, which never has one", { type: "equipment", prizes: girls("girl_armor", 5) }, []],
            ["when the page does not show its prizes", { type: "epic", prizes: "missing" }, []],
            ["when the player wants it", { type: "epic", prizes: "" }, ["PachinkoByPassNoGirls"]],
        ])("%s", async (_name, panel: Panel, switches: string[]) => {
            const pulls = showPanel(panel);
            await launch({ switches });
            await wait(500);
            expect(pulls).toEqual(["o_m1"]);
        });
    });

    describe("spends the orbs", () => {
        it("pull by pull, holds the loop and reloads the page at the end", async () => {
            const pulls = showPanel();
            await launch({ orbs: "2" });
            expect(readPopupClass()).toBe("PachinkoPlay");
            expect(readProgress()).toBe("0/2");
            expect(readTemp("autoLoop")).toBe("false");
            await wait(499);
            expect(pulls).toEqual([]);
            await wait(1);
            expect(pulls).toEqual(["o_m1"]);

            answerOrbs({ o_m1: 4, o_m3: 2 });
            await wait(199);
            expect(pulls).toHaveLength(1);
            await wait(1);
            expect(pulls).toHaveLength(2);
            expect(readProgress()).toBe("1/2");

            // The page still shows 5 orbs: the answer of the game counts.
            answerOrbs({ o_m1: 3, o_m3: 2 });
            await wait(200);
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect(readSpent()).toBe("Orbs spent: 2");
            expect(countReloads()).toBe(1);
            await wait(10_000);
            expect(pulls).toHaveLength(2);
        });

        it("of the chosen kind", async () => {
            const pulls = showPanel();
            await launch({ orbs: "1", orbName: "o_m3" });
            expect($("#HHAutoPopupGlobalContent p").first().text()).toBe("Pachinko x3 : ");
            await wait(500);
            answerOrbs({ o_m1: 5, o_m3: 1 });
            await wait(200);
            expect(pulls).toEqual(["o_m3"]);
            expect(readSpent()).toBe("Orbs spent: 1");
        });

        it("by the count of the page when the answer does not name the kind", async () => {
            const pulls = showPanel();
            await launch({ orbs: "2" });
            await wait(500);
            $("[orb_name=o_m1] span").text("3");
            answerOrbs({ o_m3: 2 });
            await wait(200);
            expect(pulls).toHaveLength(1);
            expect(readSpent()).toBe("Orbs spent: 2");
        });

        it("and stops when more are gone than it was to spend", async () => {
            const pulls = showPanel();
            await launch({ orbs: "2" });
            await wait(500);
            answerOrbs({ o_m1: 1 });
            await wait(200);
            expect(pulls).toHaveLength(1);
            expect(readSpent()).toBe("Orbs spent: 4");
        });

        it("without a reload when the player is on another page by then", async () => {
            showPanel();
            await launch({ orbs: "1" });
            await wait(500);
            $("#hh_hentai").attr("page", "home");
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(readSpent()).toBe("Orbs spent: 1");
            expect(countReloads()).toBe(0);
        });

        it("and takes no other answer of the game for its own", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            const response = { success: true, rewards: { heroChangesUpdate: { orbs: { o_m1: 4 } } } };
            answer(response, "action=play&class=Other");
            answer(response, "");
            await wait(4000);
            expect(pulls).toHaveLength(1);
        });

        it("a second time with a count of its own", async () => {
            const pulls = showPanel();
            await launch({ orbs: "1" });
            await wait(500);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            $("[orb_name=o_m1] span").text("4");
            $("#PachinkoXTimes").val("1");
            $("#PachinkoPlayX").trigger("click");
            expect(readProgress()).toBe("0/1");
            await wait(500);
            answerOrbs({ o_m1: 3 });
            await wait(200);
            expect(pulls).toHaveLength(2);
            expect(readSpent()).toBe("Orbs spent: 1");
        });
    });

    describe("between two pulls", () => {
        it("clicks the play again of the game instead of the orb button", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            const again = jest.fn();
            $("body").append(`<div class="popup_buttons"><button id="play_again"></button></div>`);
            $("#play_again").on("click", again);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(again).toHaveBeenCalledTimes(1);
            expect(pulls).toHaveLength(1);
        });

        it("closes the reward first", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`);
            $("#rewards_popup button").on("click", () => { $("#rewards_popup").remove(); });
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect($("#rewards_popup").length).toBe(0);
            await wait(499);
            expect(pulls).toHaveLength(1);
            await wait(1);
            expect(pulls).toHaveLength(2);
        });

        it("waits for the button of a won girl, and does not go to the harem", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            const toHarem = jest.fn();
            const claim = jest.fn(() => { $("#rewards_popup").remove(); });
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L" id="redirect-to-harem"></button>
                <button class="purple_button_L" id="ok_button_pachinko" data-unseen></button></div>`);
            $("#redirect-to-harem").on("click", toHarem);
            $("#ok_button_pachinko").on("click", claim);
            answerOrbs({ o_m1: 4 });
            await wait(1000);
            expect(pulls).toHaveLength(1);
            $("#ok_button_pachinko").removeAttr("data-unseen");
            await wait(150);
            expect(claim).toHaveBeenCalledTimes(1);
            await wait(500);
            expect(toHarem).not.toHaveBeenCalled();
            expect(pulls).toHaveLength(2);
        });

        it("goes on after 3 s when the button does not come", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L" id="redirect-to-harem"></button></div>`);
            answerOrbs({ o_m1: 4 });
            await wait(3199);
            expect(pulls).toHaveLength(1);
            await wait(1);
            expect(pulls).toHaveLength(2);
        });
    });

    describe("stops for the girls", () => {
        it("when the last one is won, before the orbs are spent", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            $(".list-prizes").empty();
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(pulls).toHaveLength(1);
            expect(readError()).toBe("No more any girls available.");
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect(countReloads()).toBe(1);
        });

        it("at the warning of the game", async () => {
            const pulls = showPanel();
            await launch();
            $("body").append(`<div id="confirm_pachinko"><button id="popup_confirm" class="blue_button_L"></button></div>`);
            const confirm = jest.fn();
            $("#popup_confirm").on("click", confirm);
            await wait(500);
            expect(confirm).not.toHaveBeenCalled();
            expect(pulls).toEqual([]);
            expect(readError()).toBe("No more any girls available.");
        });

        it("not at the warning when the player wants to go on", async () => {
            const pulls = showPanel();
            await launch({ switches: ["PachinkoByPassNoGirls"] });
            $("body").append(`<div id="confirm_pachinko"><button id="popup_confirm" class="blue_button_L"></button></div>`);
            const confirm = jest.fn();
            $("#popup_confirm").on("click", confirm);
            await wait(500);
            expect(confirm).toHaveBeenCalledTimes(1);
            expect(pulls).toEqual(["o_m1"]);
        });

        it.each([
            ["at the first one when the player wants it", ["PachinkoStopFirstGirl"], 1],
            ["not at the first one otherwise", [], 2],
        ])("%s", async (_name, switches: string[], count) => {
            const pulls = showPanel();
            await launch({ switches });
            await wait(500);
            $("body").append(`<div id="rewards_popup"><div id="reward_holder"><div class="shards_wrapper"></div></div></div>`);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(pulls).toHaveLength(count);
            expect(readSpent()).toBe(count === 1 ? "Orbs spent: 1" : "");
        });
    });

    describe("without an answer of the game", () => {
        it("pulls again after 5 s, three times, then gives up", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            await wait(5099);
            expect(pulls).toHaveLength(1);
            await wait(1);
            expect(pulls).toHaveLength(2);
            await wait(2 * 5100);
            expect(pulls).toHaveLength(4);
            await wait(5000);
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect(readError()).toBe("ERROR: no response from server in 5s.");
            await wait(20_000);
            expect(pulls).toHaveLength(4);
            expect(countReloads()).toBe(0);
        });

        it("clicks play again once more after 5 s, three times, then gives up", async () => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            const again = jest.fn();
            $("body").append(`<div class="popup_buttons"><button id="play_again"></button></div>`);
            $("#play_again").on("click", again);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(again).toHaveBeenCalledTimes(1);
            await wait(5099);
            expect(again).toHaveBeenCalledTimes(1);
            await wait(1);
            expect(again).toHaveBeenCalledTimes(2);
            await wait(2 * 5100 + 5000);
            expect(again).toHaveBeenCalledTimes(4);
            expect(readError()).toBe("ERROR: no response from server in 5s.");
            expect(readTemp("autoLoop")).toBe("true");
            await wait(1700);
            expect(kick).toHaveBeenCalledTimes(1);
            expect(pulls).toHaveLength(1);
        });

        it.each([
            ["a refusal", { success: false }],
            ["an answer without orbs", { success: true, rewards: {} }],
        ])("pulls again 100 ms after %s", async (_name, response) => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            answer(response);
            await wait(99);
            expect(pulls).toHaveLength(1);
            await wait(1);
            expect(pulls).toHaveLength(2);
        });

        it("waits for the answer to the last pull, not for one to a refused pull", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            answer({ success: false });
            await wait(100);
            expect(pulls).toHaveLength(2);
            // 5 s for the answer to the second pull and 100 ms until the third.
            await wait(5099);
            expect(pulls).toHaveLength(2);
            await wait(1);
            expect(pulls).toHaveLength(3);
        });

        it("takes no pull after the end of a run that had a refused one", async () => {
            const pulls = showPanel();
            await launch({ switches: ["PachinkoStopFirstGirl"] });
            await wait(500);
            answer({ success: false });
            await wait(100);
            $("body").append(`<div id="rewards_popup"><div id="reward_holder"><div class="shards_wrapper"></div></div></div>`);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(readSpent()).toBe("Orbs spent: 1");
            // The player closes the reward.
            $("#rewards_popup").remove();
            await wait(20_000);
            expect(pulls).toHaveLength(2);
            expect(readSpent()).toBe("Orbs spent: 1");
            expect(readError()).toBe("");
        });
    });

    // The popup stays open for the next choice, and the player may not be there to close it.
    describe("starts the loop again when it ends without a reload", () => {
        const expectLoopStarts = async (kick: jest.Mock) => {
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect(countReloads()).toBe(0);
            expect(readTemp("autoLoop")).toBe("true");
            await wait(1700);
            expect(kick).toHaveBeenCalledTimes(1);
        };

        it("after three tries without an answer", async () => {
            showPanel();
            const { kick } = await launch();
            await wait(500 + 3 * 5100 + 5000);
            await expectLoopStarts(kick);
        });

        it("at the warning of the game", async () => {
            showPanel();
            const { kick } = await launch();
            $("body").append(`<div id="confirm_pachinko"><button id="popup_confirm" class="blue_button_L"></button></div>`);
            await wait(500);
            await expectLoopStarts(kick);
        });

        it("at the first girl", async () => {
            showPanel();
            const { kick } = await launch({ switches: ["PachinkoStopFirstGirl"] });
            await wait(500);
            $("body").append(`<div id="rewards_popup"><div id="reward_holder"><div class="shards_wrapper"></div></div></div>`);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            await expectLoopStarts(kick);
        });

        it("with the orbs spent on another page", async () => {
            showPanel();
            const { kick } = await launch({ orbs: "1" });
            await wait(500);
            $("#hh_hentai").attr("page", "home");
            answerOrbs({ o_m1: 4 });
            await wait(200);
            await expectLoopStarts(kick);
        });

        it("without the orb button", async () => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            $("[orb_name=o_m1]").remove();
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(readError()).toBe("No Orbs available.");
            await expectLoopStarts(kick);
            await wait(20_000);
            expect(pulls).toHaveLength(1);
        });

        it.each([
            ["play again", `<div class="popup_buttons"><button id="play_again"></button></div>`, "#play_again"],
            ["closing the reward", `<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`, "#rewards_popup button"],
        ])("when the game fails on %s", async (_name, html, button) => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            $("body").append(html);
            $(button).on("click", () => { throw new Error("broken game"); });
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(readError()).toBe("Error: broken game");
            await expectLoopStarts(kick);
            await wait(20_000);
            expect(pulls).toHaveLength(1);
        });

        // The loop can take a free pull while the popup is still open.
        it("and takes no refused pull after its end for its own", async () => {
            const pulls = showPanel();
            await launch({ switches: ["PachinkoStopFirstGirl"] });
            await wait(500);
            $("body").append(`<div id="rewards_popup"><div id="reward_holder"><div class="shards_wrapper"></div></div></div>`);
            answerOrbs({ o_m1: 4 });
            await wait(200);
            $("#rewards_popup").remove();
            answer({ success: false });
            await wait(1000);
            expect(pulls).toHaveLength(1);
        });
    });

    describe("ends by the player", () => {
        it("with Cancel, and starts the loop again half a second later", async () => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            expect($("#PachinkoPlayCancel").text()).toBe("Cancel");
            $("#PachinkoPlayCancel").trigger("click");
            expect(isPopupOpen()).toBe(false);
            expect(readTemp("autoLoop")).toBe("true");
            await wait(499);
            expect(kick).not.toHaveBeenCalled();
            await wait(1);
            expect(kick).toHaveBeenCalledTimes(1);
            // The answer to the last pull starts nothing.
            answerOrbs({ o_m1: 4 });
            await wait(20_000);
            expect(pulls).toHaveLength(1);
            expect(kick).toHaveBeenCalledTimes(1);
        });

        it.each([
            ["with Cancel", "#PachinkoPlayCancel"],
            ["by closing the popup", "#HHAutoPopupGlobalClose"],
        ])("%s while the reward closes, without a further pull", async (_name, button) => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L">OK</button></div>`);
            $("#rewards_popup button").on("click", () => { $("#rewards_popup").remove(); });
            answerOrbs({ o_m1: 4 });
            // The reward is closed after 200 ms, the next pull would come 500 ms later.
            await wait(300);
            $(button).trigger("click");
            await wait(20_000);
            expect(pulls).toHaveLength(1);
            expect(isPopupOpen()).toBe(false);
            expect(readTemp("autoLoop")).toBe("true");
            expect(kick).toHaveBeenCalled();
        });

        it("with Cancel while the reward closes, and leaves the loop off for a run started since", async () => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L" id="redirect-to-harem"></button></div>`);
            answerOrbs({ o_m1: 4 });
            // The first run waits up to 3 s for the button that closes the reward.
            await wait(2800);
            $("#PachinkoPlayCancel").trigger("click");
            $("#PachinkoButton").trigger("click");
            $("#PachinkoXTimes").val("1");
            $("#PachinkoPlayX").trigger("click");
            await wait(450);
            expect(pulls).toHaveLength(1);
            expect(readPopupClass()).toBe("PachinkoPlay");
            expect(readTemp("autoLoop")).toBe("false");
        });

        const restart = (orbs: string) => {
            $("#PachinkoPlayCancel").trigger("click");
            $("#PachinkoButton").trigger("click");
            $("#PachinkoXTimes").val(orbs);
            $("#PachinkoPlayX").trigger("click");
        };

        it.each([
            ["the answer is still to come", false],
            ["the next round is already due", true],
        ])("by closing the popup and opening the choice again while %s", async (_name, isAnswered) => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            if (isAnswered) answerOrbs({ o_m1: 4 });
            $("#HHAutoPopupGlobalClose").trigger("click");
            $("#PachinkoButton").trigger("click");
            expect(readTemp("autoLoop")).toBe("true");
            await wait(1700);
            expect(kick).toHaveBeenCalledTimes(1);
            if (!isAnswered) answerOrbs({ o_m1: 4 });
            await wait(20_000);
            expect(pulls).toHaveLength(1);
            expect(readPopupClass()).toBe("PachinkoMenu");
            expect(readError()).toBe("");
            expect(kick).toHaveBeenCalledTimes(1);
        });

        it.each([
            ["the next round is due", true],
            ["the answer is still to come", false],
        ])("with Cancel while %s, and a run started since takes its own pulls only", async (_name, isAnsweredBefore) => {
            const pulls = showPanel();
            await launch();
            await wait(500);
            if (isAnsweredBefore) answerOrbs({ o_m1: 4 });
            restart("3");
            if (!isAnsweredBefore) answerOrbs({ o_m1: 4 });
            await wait(499);
            expect(pulls).toHaveLength(1);
            await wait(1);
            expect(pulls).toHaveLength(2);
            // The next one would be the retry, 5 s after the pull.
            await wait(4999);
            expect(pulls).toHaveLength(2);
        });

        it("with Cancel, and an error in its last round leaves the loop off for a run started since", async () => {
            showPanel();
            await launch();
            await wait(500);
            $("body").append(`<div id="rewards_popup"><button class="blue_button_L" id="redirect-to-harem"></button>
                <button class="purple_button_L" id="ok_button_pachinko" data-unseen></button></div>`);
            const fail = jest.fn(() => { throw new Error("broken game"); });
            $("#ok_button_pachinko").on("click", fail);
            answerOrbs({ o_m1: 4 });
            await wait(1000);
            restart("1");
            $("#ok_button_pachinko").removeAttr("data-unseen");
            await wait(150);
            expect(fail).toHaveBeenCalledTimes(1);
            expect(readPopupClass()).toBe("PachinkoPlay");
            expect(readTemp("autoLoop")).toBe("false");
        });

        it("by closing the popup, and starts the loop again after its interval", async () => {
            const pulls = showPanel();
            const { kick } = await launch();
            await wait(500);
            $("#HHAutoPopupGlobalClose").trigger("click");
            expect(readTemp("autoLoop")).toBe("false");
            answerOrbs({ o_m1: 4 });
            await wait(200);
            expect(readTemp("autoLoop")).toBe("true");
            await wait(1699);
            expect(kick).not.toHaveBeenCalled();
            await wait(1);
            expect(kick).toHaveBeenCalledTimes(1);
            expect(pulls).toHaveLength(1);
        });
    });
});
