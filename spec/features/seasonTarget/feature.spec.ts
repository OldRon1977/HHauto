import { MockHelper } from "../../testHelpers/MockHelpers";
import { GREEN, leaveArena, ORANGE, RED, showArena } from "../../testHelpers/SeasonArena";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// What the script does once per page load is remembered in its modules, so each test loads it anew.
// Everything goes through the loop, which decides who gets the tick.
function loadPage() {
    jest.resetModules();
    require("../../../src/config/HHStoredVars");
    const { autoLoop } = require("../../../src/app/autoLoop") as typeof import("../../../src/app/autoLoop");
    const { getBlockScheduler } = require("../../../src/app/schedulerSetup") as typeof import("../../../src/app/schedulerSetup");
    const { setAutoLoopKick } = require("../../../src/core/scheduler/autoLoopKick") as typeof import("../../../src/core/scheduler/autoLoopKick");
    const { acquirePostMutex } = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    const { connectLoopToMenu } = require("../../../src/Service/StartService") as typeof import("../../../src/Service/StartService");
    connectLoopToMenu();
    const blockTick = jest.spyOn(getBlockScheduler(), "tick").mockResolvedValue();
    const kick = jest.fn();
    setAutoLoopKick(kick);
    return {
        /** One tick; the pauses between the opponents take less than 200 ms. */
        tick: async () => {
            const work = autoLoop();
            await jest.advanceTimersByTimeAsync(200);
            await work;
        },
        blockTick,
        kick,
        acquirePostMutex,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTarget = () => JSON.parse(readTemp("seasonTarget") ?? "null");
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** The address of a link the script follows; only the log has it. */
const readFollowedLink = () => /safeNavigateHref: (\S+) in/.exec(readLog())?.[1];
/** Where the script goes and after how many ms. */
const readNavigation = () => /GotoPage : (\S+) in (\d+)ms/.exec(readLog())?.slice(1);

const ARENA = "/season-arena.html";

const FIGHT = { opponentId: "1002", mojoBefore: 480, kissBefore: 6, at: NOW - 10_000 };

function startTarget(changes: Record<string, unknown> = {}) {
    setTemp("seasonTarget", JSON.stringify(
        { mode: "wins", target: 5, buyKisses: false, wins: 0, fights: 0, since: NOW, ...changes }));
}

const hero = () => unsafeWindow.shared!.Hero as unknown as Record<string, unknown>;
const pageData = unsafeWindow as unknown as Record<string, unknown>;

function setKobans(amount: number) {
    hero().currencies = { hard_currency: amount };
}

/** A kiss takes an hour, so it costs 24 kobans at 0.4 a minute. */
function setKisses(amount: number) {
    MockHelper.mockEnergiesKiss(amount, 10);
    Object.assign(unsafeWindow.shared!.Hero!.energies.kiss, { seconds_per_point: 3600 });
    pageData.hh_prices = { kiss_cost_per_minute: 0.4 };
}

/** Records the recharges and what the game's own confirmation was set to at that moment. */
function recordRecharges() {
    const recharges: unknown[] = [];
    (hero().infos as Record<string, unknown>).hc_confirm = false;
    hero().recharge = (_button: unknown, ...args: unknown[]) =>
        recharges.push([...args, (hero().infos as Record<string, unknown>).hc_confirm]);
    return recharges;
}

const THREE_GREEN = [{ ego: GREEN, mojo: 10 }, { ego: GREEN, mojo: 20 }, { ego: GREEN, mojo: 30 }];

const showBattle = (opponentId: number) => {
    MockHelper.mockDomain("www.hentaiheroes.com", "season-battle.html", `?id_opponent=${opponentId}`);
    MockHelper.mockPage("season-battle");
};

const showHome = () => {
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    MockHelper.mockPage("home");
};

const showSeason = () => {
    MockHelper.mockDomain("www.hentaiheroes.com", "season.html");
    MockHelper.mockPage("season", `<div class="seasons_controls_holder_global"><div class="seasons_controls_holder">
        <a href="/season-arena.html"><button class="blue_button_L">Find Opponents</button></a></div></div>`);
    const button = $(".blue_button_L").get(0)!;
    // jsdom lays nothing out.
    for (const [name, value] of Object.entries({ offsetTop: 40, offsetLeft: 100, offsetWidth: 150, offsetHeight: 50 })) {
        Object.defineProperty(button, name, { value, configurable: true });
    }
};

const readNotice = () => $("#hhSeasonTarget .hhSeasonTargetText").text();
const readNoticeKind = () => $("#hhSeasonTarget").attr("data-kind");
const clickNotice = () => $("#hhSeasonTargetNoticeButton").trigger("click");

const isPopupOpen = () => $("#HHAutoPopupGlobal").length > 0 && $("#HHAutoPopupGlobal").css("display") !== "none";
const readWarnings = () => $("#hhSeasonTargetPopup .hhstWarn").toArray().map(element => $(element).text());

describe("the season target", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    // Compiling the whole script takes longer than an async test may.
    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        // jsdom cannot navigate and says so.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        localStorage.setItem("HHAuto_Temp_autoLoopTimeMili", "1000");
        setTemp("burst", "true");
        setSetting("master", "true");
        setSetting("kobanBank", "1000");
        setSetting("showInfo", "true");
        // Its look at the contests would keep the blocks from their tick.
        setSetting("waitforContest", "false");
        MockHelper.mockHeroLevel(100);
        for (const energy of ["Fight", "Quest", "Challenge", "Worship", "Drill"] as const) {
            MockHelper[`mockEnergies${energy}`](0, 10);
        }
        MockHelper.mockBoosterInventory();
        setKisses(5);
        setKobans(0);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        leaveArena();
        delete pageData.hh_prices;
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("holds the pipeline", () => {
        it("on the season page, and goes to the arena", async () => {
            startTarget();
            showSeason();
            const { tick, blockTick } = loadPage();
            await tick();
            expect(blockTick).not.toHaveBeenCalled();
            expect(readNavigation()).toEqual([ARENA, "300"]);
            expect(readTemp("lastActionPerformed")).toBe("season");
        });

        it("until it ends, then the blocks get the ticks again", async () => {
            startTarget();
            showHome();
            const { tick, blockTick } = loadPage();
            await tick();
            expect(blockTick).not.toHaveBeenCalled();
            await tick();
            expect(blockTick).toHaveBeenCalled();
        });

        it("not while the script is switched off", async () => {
            setSetting("master", "false");
            startTarget();
            showHome();
            await loadPage().tick();
            expect(readTarget()).toMatchObject({ target: 5 });
        });

        it("not after it has ended", async () => {
            startTarget({ ended: { reason: "reached", at: NOW } });
            showHome();
            const { tick, blockTick } = loadPage();
            await tick();
            expect(blockTick).toHaveBeenCalled();
        });

        it("not when what is stored cannot be read", async () => {
            setTemp("seasonTarget", JSON.stringify({ mode: "wins" }));
            showHome();
            const { tick, blockTick } = loadPage();
            await tick();
            expect(blockTick).toHaveBeenCalled();
            expect($("#hhSeasonTarget").length).toBe(0);
        });

        it("and navigates only once from a page", async () => {
            startTarget();
            showArena(THREE_GREEN);
            const { tick } = loadPage();
            await tick();
            const launched = readTarget();
            setTemp("autoLoop", "true");
            jest.setSystemTime(NOW + 5000);
            await tick();
            expect(readTarget()).toEqual(launched);
            expect(readLog().match(/Season target: fighting/g)).toHaveLength(1);
        });
    });

    describe("on the way", () => {
        it("ends without a result when the player has left the season", async () => {
            startTarget();
            showHome();
            await loadPage().tick();
            expect(readTarget()).toBeNull();
            expect($("#hhSeasonTarget").length).toBe(0);
        });

        it("ends on the Lust Arena, where the close button of the season leads", async () => {
            startTarget();
            MockHelper.mockDomain("www.hentaiheroes.com", "pvp-arena.html");
            MockHelper.mockPage("pvp-arena");
            await loadPage().tick();
            expect(readTarget()).toBeNull();
        });

        it("marks the fight on its battle page and goes back 2 s later", async () => {
            startTarget({ pending: FIGHT });
            showBattle(1002);
            await loadPage().tick();
            expect(readTarget().pending).toEqual({ ...FIGHT, fought: true });
            expect(readNavigation()).toEqual([ARENA, "2000"]);
        });

        it.each([
            ["another opponent than its own", { pending: FIGHT }],
            ["a fight it did not launch", {}],
        ])("ends on the battle page of %s", async (_name, changes) => {
            startTarget(changes);
            showBattle(1001);
            await loadPage().tick();
            expect(readTarget()).toBeNull();
            expect(readNavigation()).toBeUndefined();
        });

        it("goes back to the arena after a rest", async () => {
            startTarget({ suspended: true });
            showHome();
            await loadPage().tick();
            expect(readTarget()).toMatchObject({ target: 5, suspended: false });
            expect(readNavigation()).toEqual([ARENA, "300"]);
        });

        it("is suspended when the script goes to rest", async () => {
            setSetting("paranoia", "true");
            setSetting("paranoiaSpendsBefore", "false");
            setSetting("paranoiaSettings", "140-320/Sleep:28800-30400/24:Sleep");
            startTarget();
            showArena(THREE_GREEN);
            const { tick, acquirePostMutex } = loadPage();
            // The target gets no tick while a request runs, but the rest may begin.
            acquirePostMutex("a test");
            await tick();
            expect(readTarget()).toMatchObject({ target: 5, suspended: true });
            expect(readTemp("burst")).toBe("false");
        });
    });

    describe("counts from the mojo of the arena, 500 now", () => {
        it.each([
            ["more than before as a win", { mojoBefore: 480 }, { wins: 1, fights: 1 }],
            ["less than before as a loss", { mojoBefore: 507 }, { wins: 0, fights: 1 }],
            ["the same with a kiss gone as a fight", { mojoBefore: 500 }, { wins: 0, fights: 1 }],
            ["the same with no kiss gone as nothing", { mojoBefore: 500, kissBefore: 5 }, { wins: 0, fights: 0 }],
        ])("%s", async (_name, changes, expected) => {
            startTarget({ pending: { ...FIGHT, ...changes, fought: true } });
            showArena(THREE_GREEN);
            await loadPage().tick();
            expect(readTarget()).toMatchObject(expected);
            expect(readTarget().pending).toEqual({ opponentId: "1002", mojoBefore: 500, kissBefore: 5, at: expect.any(Number) });
        });

        it("nothing before the battle page was seen", async () => {
            startTarget({ pending: FIGHT });
            showArena(THREE_GREEN);
            await loadPage().tick();
            expect(readTarget()).toMatchObject({ wins: 0, fights: 0 });
        });

        it("takes the mojo of the hero when the page has none of its own", async () => {
            startTarget({ pending: { ...FIGHT, fought: true } });
            showArena(THREE_GREEN);
            delete pageData.season_mojo_s;
            await loadPage().tick();
            expect(readTarget()).toMatchObject({ wins: 1, fights: 1 });
        });
    });

    describe("ends in the arena", () => {
        it("when the last win was counted, with the result in place of the notice", async () => {
            startTarget({ wins: 4, fights: 6, pending: { ...FIGHT, fought: true } });
            showArena(THREE_GREEN);
            await loadPage().tick();
            expect(readTarget()).toMatchObject({ wins: 5, fights: 7, ended: { reason: "reached" } });
            expect(readTarget().pending).toBeUndefined();
            expect(readFollowedLink()).toBeUndefined();
            expect(readNoticeKind()).toBe("done");
            expect(readNotice()).toBe("Season target: 5/5 wins. Target reached.");
        });

        it("when the fights are done, won or lost", async () => {
            startTarget({ mode: "fights", wins: 1, fights: 4, pending: { ...FIGHT, mojoBefore: 507, fought: true } });
            showArena(THREE_GREEN);
            await loadPage().tick();
            expect(readNotice()).toBe("Season target: 5/5 fights (1 wins). Target reached.");
        });

        it("when the page names no mojo", async () => {
            startTarget();
            showArena(THREE_GREEN);
            delete pageData.season_mojo_s;
            delete (pageData.hero_data as Record<string, unknown>).current_season_mojo;
            await loadPage().tick();
            expect(readTarget().ended.reason).toBe("unreadable");
        });

        it("when the chosen opponent has no link", async () => {
            startTarget();
            showArena([{ ego: GREEN, mojo: 10, hasLink: false }, { ego: ORANGE, mojo: 20 }, { ego: RED, mojo: 30 }]);
            await loadPage().tick();
            expect(readTarget().ended.reason).toBe("unreadable");
            expect(readTarget().pending).toBeUndefined();
        });
    });

    describe("without a kiss", () => {
        beforeEach(() => {
            setKisses(0);
            setSetting("spendKobans0", "true");
            showArena(THREE_GREEN);
        });

        it("buys one for 24 kobans down to exactly the reserve, without the game asking", async () => {
            startTarget({ buyKisses: true });
            setKobans(1024);
            const recharges = recordRecharges();
            await loadPage().tick();
            expect(recharges).toEqual([["kiss", 1, 24, true]]);
            expect((hero().infos as Record<string, unknown>).hc_confirm).toBe(false);
            expect(readFollowedLink()).toBeUndefined();
        });

        it("does not buy a second one for 15 s", async () => {
            startTarget({ buyKisses: true });
            setKobans(1100);
            const recharges = recordRecharges();
            const { tick } = loadPage();
            await tick();
            jest.setSystemTime(NOW + 14_000);
            await tick();
            expect(recharges).toHaveLength(1);
            jest.setSystemTime(NOW + 15_500);
            await tick();
            expect(recharges).toHaveLength(2);
        });

        it.each([
            ["it may not buy one", "noKisses", "Stopped: no kiss left.",
                () => startTarget()],
            ["no kobans may be spent", "spendOff", "Stopped: no kiss left, and Spend Kobans is switched off.",
                () => setSetting("spendKobans0", "false")],
            ["the kobans would go below the reserve", "reserve", "Stopped: no kiss left, and buying one would go below the koban reserve.",
                () => setKobans(1023)],
            ["the game names no price", "reserve", "Stopped: no kiss left, and buying one would go below the koban reserve.",
                () => { delete pageData.hh_prices; }],
        ])("ends when %s", async (_name, reason, text, prepare) => {
            startTarget({ buyKisses: true });
            setKobans(1024);
            const recharges = recordRecharges();
            prepare();
            await loadPage().tick();
            expect(recharges).toEqual([]);
            expect(readTarget().ended.reason).toBe(reason);
            expect(readNotice()).toBe(`Season target: 0/5 wins. ${text}`);
        });
    });

    describe("the notice", () => {
        it("shows the progress while the target runs, and Cancel ends it", async () => {
            startTarget({ wins: 2, fights: 3 });
            showArena(THREE_GREEN);
            await loadPage().tick();
            expect(readNoticeKind()).toBe("run");
            expect(readNotice()).toBe("Season target: 2/5 wins — other automation waits");
            expect($("#hhSeasonTargetNoticeButton").text()).toBe("Cancel target");
            clickNotice();
            expect(readTarget()).toBeNull();
            expect($("#hhSeasonTarget").length).toBe(0);
        });

        it("shows the result on every page until OK, also while the script is off", async () => {
            setSetting("master", "false");
            startTarget({ wins: 5, ended: { reason: "reached", at: NOW } });
            showHome();
            const { tick } = loadPage();
            await tick();
            await tick();
            expect($("[id=hhSeasonTarget]").length).toBe(1);
            expect(readNotice()).toBe("Season target: 5/5 wins. Target reached.");
            expect($("#hhSeasonTargetNoticeButton").text()).toBe("OK");
            clickNotice();
            expect(readTarget()).toBeNull();
            expect($("#hhSeasonTarget").length).toBe(0);
        });

        it.each([
            ["is still there just before half an hour", 30 * 60_000 - 1000, 1],
            ["is gone after half an hour", 30 * 60_000, 0],
        ])("%s", async (_name, age, count) => {
            startTarget({ ended: { reason: "reached", at: NOW - age } });
            showHome();
            await loadPage().tick();
            expect($("#hhSeasonTarget").length).toBe(count);
            expect(readTarget() === null).toBe(count === 0);
        });
    });

    describe("the row of the status panel", () => {
        async function renderRow() {
            $("body").append(`<div id="pInfo"></div>`);
            await loadPage().tick();
            return $("#pInfo li").toArray().map(row => $(row).children().toArray().map(cell => $(cell).text()))
                .filter(([label]) => label === "Season target");
        }

        it("counts while the target runs", async () => {
            startTarget({ mode: "fights", wins: 1, fights: 2 });
            showSeason();
            expect(await renderRow()).toEqual([["Season target", "2/5 fights (1 wins)"]]);
        });

        it("names the end of the last target", async () => {
            startTarget({ ended: { reason: "noKisses", at: NOW } });
            showHome();
            expect(await renderRow()).toEqual([["Season target", "0/5 wins -- Stopped: no kiss left."]]);
        });

        it("is missing without a target", async () => {
            showHome();
            expect(await renderRow()).toEqual([]);
        });
    });

    describe("the button on the season page", () => {
        /** The season page with the popup open. */
        async function openPopup() {
            showSeason();
            const page = loadPage();
            await page.tick();
            $("#hhSeasonTargetButton").trigger("click");
            return page;
        }

        const pressStart = () => $("#hhSeasonTargetStart").trigger("click");

        it("stands once beside Find Opponents, 8 px to its right", async () => {
            showSeason();
            const { tick } = loadPage();
            await tick();
            await tick();
            expect($("[id=hhSeasonTargetButton]").length).toBe(1);
            expect($("#hhSeasonTargetButton").text()).toBe("Season target");
            const holder = $("#hhSeasonTargetButtonHolder");
            expect(holder.prev().is("a[href='/season-arena.html']")).toBe(true);
            expect(holder.find(".tooltipHHtext").text()).toMatch(/^Fight in the season until a number/);
            expect([holder.css("top"), holder.css("left"), holder.css("height")]).toEqual(["40px", "258px", "50px"]);
        });

        it("is left out when the page has no Find Opponents", async () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "season.html");
            MockHelper.mockPage("season");
            await loadPage().tick();
            expect($("#hhSeasonTargetButton").length).toBe(0);
        });

        it("starts a target for wins", async () => {
            await openPopup();
            expect(isPopupOpen()).toBe(true);
            expect($("#HHAutoPopupGlobalTitle").text()).toBe("Season target");
            expect($("#HHAutoPopupGlobalPopup").attr("class")).toBe("HHSeasonTarget");
            expect($("#hhstCount").val()).toBe("10");
            pressStart();
            expect(isPopupOpen()).toBe(false);
            expect(readTarget()).toEqual(
                { mode: "wins", target: 10, buyKisses: false, wins: 0, fights: 0, since: expect.any(Number) });
        });

        it("starts a target for fights that may buy kisses", async () => {
            setSetting("spendKobans0", "true");
            await openPopup();
            $("input[name=hhstMode][value=fights]").prop("checked", true);
            $("#hhstCount").val("40");
            $("#hhstBuy").prop("checked", true);
            pressStart();
            expect(readTarget()).toMatchObject({ mode: "fights", target: 40, buyKisses: true });
        });

        it("starts nothing for a number out of range, and marks the field", async () => {
            await openPopup();
            $("#hhstCount").val("1000");
            pressStart();
            expect(readTarget()).toBeNull();
            expect(isPopupOpen()).toBe(true);
            expect($("#hhstCount").css("border-color")).toBe("red");
        });

        it.each([
            ["starts the loop half a second later when it stands still", "true", "false", 1],
            ["leaves a running loop alone", "true", "true", 0],
            ["starts no loop while the script is off", "false", "false", 0],
        ])("%s", async (_name, master, autoLoop, kicks) => {
            setSetting("master", master);
            const { kick } = await openPopup();
            jest.clearAllTimers();
            setTemp("autoLoop", autoLoop);
            pressStart();
            jest.advanceTimersByTime(499);
            expect(kick).not.toHaveBeenCalled();
            jest.advanceTimersByTime(1);
            expect(kick).toHaveBeenCalledTimes(kicks);
        });

        it("names the price of a kiss and the reserve when kobans may be spent", async () => {
            setSetting("spendKobans0", "true");
            await openPopup();
            expect($("#hhstBuy").prop("disabled")).toBe(false);
            expect($(".hhstNote").text()).toBe(
                "One kiss at a time, 24 kobans each, as long as the koban reserve of 1000 stays untouched.");
        });

        it("does not offer to buy when no kobans may be spent", async () => {
            await openPopup();
            expect($("#hhstBuy").prop("disabled")).toBe(true);
            expect($(".hhstNote").text()).toBe("Buying needs Spend Kobans switched on in the menu.");
        });

        it("warns when the script is off and when three reds are paid away", async () => {
            setSetting("spendKobans0", "true");
            setSetting("autoSeasonPassReds", "true");
            setSetting("master", "false");
            await openPopup();
            expect(readWarnings()).toEqual([
                "The script is switched off. The target starts once it is switched on.",
                "Pass 3 reds is on: three red opponents are replaced for kobans, as in normal season fights.",
            ]);
        });

        it("warns of nothing otherwise", async () => {
            await openPopup();
            expect(readWarnings()).toEqual([]);
        });

        it("shows a running target with Cancel", async () => {
            // Off, or the target would leave the page.
            setSetting("master", "false");
            startTarget({ wins: 2 });
            await openPopup();
            expect($("#hhSeasonTargetPopup b").text()).toBe("2/5 wins");
            expect($("#hhSeasonTargetStart").length).toBe(0);
            $("#hhSeasonTargetCancel").trigger("click");
            expect(readTarget()).toBeNull();
            expect(isPopupOpen()).toBe(false);
        });
    });
});
