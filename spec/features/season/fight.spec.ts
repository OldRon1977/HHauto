import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { GREEN, leaveArena, ORANGE, RED, showArena } from "../../testHelpers/SeasonArena";
import type { Opponent } from "../../testHelpers/SeasonArena";
import { storeSpendingPlan } from "../../testHelpers/SpendingPlan";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "home",
        ...changes,
    };
}

// What the script does once per page load is remembered in its modules, so each test loads it anew.
// Everything is asked the way the loop asks it.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { applySlotHold } = require("../../../src/app/schedulerSetup") as typeof import("../../../src/app/schedulerSetup");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const { leaveBattlePage } = require("../../../src/app/battlePages") as typeof import("../../../src/app/battlePages");
    const { getPage } = require("../../../src/game/PageHelper") as typeof import("../../../src/game/PageHelper");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleSeason")!;
    /** Runs something that pauses between the opponents. */
    const settle = async <T>(work: Promise<T>) => {
        await jest.advanceTimersByTimeAsync(100);
        return work;
    };
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)) === true,
        /**
         * One run of the block. isHeld: it goes on next tick, before any other
         * block. isIdle: the loop may rest and forgets the last action.
         */
        run: async (currentPage = "season_arena") => {
            const context = makeContext({ currentPage });
            const result = await settle(block.steps[0].fn(context));
            const held = applySlotHold(result, context.busy, isLoopHeld());
            return { isOk: result.ok, isHeld: held.ok && held.repeat === true, isIdle: context.busy === false };
        },
        showPreview: (lastActionPerformed: string) =>
            settle(handlePageSpecific(makeContext({ currentPage: "season_arena", lastActionPerformed }))),
        leaveBattle: () => leaveBattlePage(getPage()),
        /** Whole seconds until the next look; a run itself takes up to 0.1 s. */
        readWait: () => Math.round((timers.getTimer("nextSeasonTime") - Date.now()) / 1000),
        /** The row of the status panel about the fights. */
        readRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            const row = $("#pInfo li").filter((_i, e) => /^Season \d/.test($(".pInfoLabel", e).text()));
            return row.length === 0 ? undefined : {
                label: $(".pInfoLabel", row).text(),
                value: $(".pInfoValue", row).text(),
                hint: row.attr("title"),
            };
        },
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const isLoopHeld = () => readTemp("autoLoop") === "false";
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};
/** The address of a link the script follows; only the log has it. */
const readFollowedLink = () => /safeNavigateHref: (\S+) in/.exec(readLog())?.[1];
const linkTo = (id: number) => `/season-battle.html?id_opponent=${id}`;

/** The points, and the seconds until the next one. */
function setKisses(amount: number, secondsToNext?: number) {
    MockHelper.mockEnergiesKiss(amount, 10);
    unsafeWindow.shared!.Hero!.energies.kiss.next_refresh_ts = secondsToNext as number;
}

const HALF_AN_HOUR = 30 * 60;
const FIGHT = { isOk: true, isHeld: true, isIdle: false };
const NO_FIGHT = { isOk: true, isHeld: false, isIdle: true };

const ONE_GREEN: Opponent[] = [{ ego: RED, mojo: 30 }, { ego: GREEN, mojo: 20 }, { ego: ORANGE, mojo: 10 }];

describe("the season fight", () => {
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
        setSetting("autoSeason", "true");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        setSetting("autoSeasonSkipLowMojo", "false");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(100);
        MockHelper.mockBoosterInventory();
        setKisses(5, 600);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        leaveArena();
        delete unsafeWindow.shared;
        restoreLocation();
    });

    describe("is ready", () => {
        it("with the switch on and the timer run out, also without the kisses for a fight", () => {
            const { isReady, setTimer, clearTimer } = loadPage();
            expect(isReady()).toBe(true);
            setKisses(0, 600);
            expect(isReady()).toBe(true);
            setTimer("nextSeasonTime", 1800);
            expect(isReady()).toBe(false);
            clearTimer("nextSeasonTime");
            setSetting("autoSeason", "false");
            expect(isReady()).toBe(false);
        });

        it("during the short pause between two fights, which ends at 15 s", () => {
            const { isReady, setTimer } = loadPage();
            setTimer("nextSeasonTime", 15);
            expect(isReady()).toBe(true);
            setTimer("nextSeasonTime", 16);
            expect(isReady()).toBe(false);
        });

        it("whatever the timer says while kisses would overflow during the rest", () => {
            const { isReady, setTimer } = loadPage();
            setTimer("nextSeasonTime", 1800);
            storeSpendingPlan({ kiss: 1 });
            expect(isReady()).toBe(true);
            setKisses(0, 600);
            expect(isReady()).toBe(false);
        });

        it("not while the loop is off, busy, waiting for a contest, or another feature is acting", () => {
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ canCollectCompetitionActive: false })).toBe(false);
            expect(isReady({ lastActionPerformed: "league" })).toBe(false);
            expect(isReady({ lastActionPerformed: "season" })).toBe(true);
            setTemp("autoLoop", "false");
            expect(isReady()).toBe(false);
        });
    });

    describe("when to fight", () => {
        // On the arena a fight follows the link, a wait does not.
        beforeEach(() => showArena(ONE_GREEN));

        it("while there are more kisses than the threshold", async () => {
            setSetting("autoSeasonThreshold", "5");
            const { run, readWait, clearTimer } = loadPage();
            expect(await run()).toEqual(NO_FIGHT);
            // 600 s until the next kiss and 10 s more.
            expect(readWait()).toBe(610);
            setSetting("autoSeasonThreshold", "4");
            clearTimer("nextSeasonTime");
            expect(await run()).toEqual(FIGHT);
            expect(readFollowedLink()).toBe(linkTo(1001));
        });

        it("from the run threshold down to the threshold", async () => {
            setSetting("autoSeasonThreshold", "2");
            setSetting("autoSeasonRunThreshold", "6");
            const { run, clearTimer } = loadPage();
            expect(await run()).toEqual(NO_FIGHT);
            expect(readTemp("SeasonHumanLikeRun")).not.toBe("true");

            clearTimer("nextSeasonTime");
            setKisses(6, 600);
            expect(await run()).toEqual(FIGHT);
            expect(readTemp("SeasonHumanLikeRun")).toBe("true");
        });

        it("goes on with a run below the run threshold and ends it at the threshold", async () => {
            setSetting("autoSeasonThreshold", "2");
            setSetting("autoSeasonRunThreshold", "6");
            setTemp("SeasonHumanLikeRun", "true");
            setKisses(3, 600);
            const { run, clearTimer } = loadPage();
            expect(await run()).toEqual(FIGHT);

            clearTimer("nextSeasonTime");
            setKisses(2, 600);
            expect(await run()).toEqual(NO_FIGHT);
            expect(readTemp("SeasonHumanLikeRun")).toBe("false");
        });

        it("spends what would overflow during the rest whatever threshold and booster say", async () => {
            setSetting("autoSeasonThreshold", "9");
            setSetting("autoSeasonBoostedOnly", "true");
            storeSpendingPlan({ kiss: 1 });
            expect(await loadPage().run()).toEqual(FIGHT);
        });

        it("only with a normal booster when the player wants that", async () => {
            setSetting("autoSeasonBoostedOnly", "true");
            MockHelper.mockBoosterInventory({ mythic: ["MB1"] });
            const { run, clearTimer } = loadPage();
            expect(await run()).toEqual(NO_FIGHT);
            MockHelper.mockBoosterInventory({ normal: [{ identifier: "B1" }] });
            clearTimer("nextSeasonTime");
            expect(await run()).toEqual(FIGHT);
        });

        it("looks again after a minute when only the booster is missing and the script equips one", async () => {
            setSetting("autoSeasonBoostedOnly", "true");
            const { run, readWait, clearTimer } = loadPage();
            await run();
            expect(readWait()).toBe(610);

            clearTimer("nextSeasonTime");
            setSetting("autoEquipBoosters", "true");
            await run();
            expect(readWait()).toBe(60);

            // Too few kisses as well: the booster alone would not help.
            clearTimer("nextSeasonTime");
            setSetting("autoSeasonThreshold", "5");
            await run();
            expect(readWait()).toBe(610);
        });

        it("waits 15 minutes while the kisses are full", async () => {
            setSetting("autoSeasonThreshold", "10");
            setKisses(10, 0);
            const { run, readWait } = loadPage();
            await run();
            expect(readWait()).toBe(15 * 60);
        });
    });

    describe("the way to a fight", () => {
        it("goes to the arena and leaves the slot to the others", async () => {
            expect(await loadPage().run("home")).toEqual({ isOk: true, isHeld: false, isIdle: false });
            expect(readTarget()).toBe("/season-arena.html");
        });

        it("follows the link, and the next fight is due 5 s later", async () => {
            showArena(ONE_GREEN);
            const { run, getTimer } = loadPage();
            expect(await run()).toEqual(FIGHT);
            // Three opponents at 10 ms each.
            expect(getTimer("nextSeasonTime")).toBe(NOW + 30 + 5000);
            expect(isLoopHeld()).toBe(true);
            expect(readFollowedLink()).toBe(linkTo(1001));
        });

        it.each([
            ["home", true],
            ["season_arena", true],
            ["season-battle", false],
            ["pvp-arena", false],
        ])("in the pause between two fights on the page %s, keeps the slot: %s", async (page, isHeld) => {
            const { run, setTimer, readWait } = loadPage();
            setTimer("nextSeasonTime", 5);
            expect(await run(page)).toEqual({ isOk: true, isHeld, isIdle: true });
            // Neither set anew nor fought.
            expect(readWait()).toBe(5);
            expect(isLoopHeld()).toBe(false);
        });

        it("waits half an hour when the opponent has no link", async () => {
            showArena([{ ego: GREEN, mojo: 20, hasLink: false }, { ego: RED, mojo: 20 }, { ego: RED, mojo: 20 }]);
            const { run, getTimer } = loadPage();
            expect(await run()).toEqual(NO_FIGHT);
            expect(getTimer("nextSeasonTime")).toBe(NOW + 30 + HALF_AN_HOUR * 1000);
        });

        it("waits half an hour without an opponent, and the action stays the season's", async () => {
            showArena([{ ego: GREEN, mojo: 20 }]);
            const { run, readWait } = loadPage();
            expect(await run()).toEqual({ isOk: true, isHeld: false, isIdle: false });
            expect(readWait()).toBe(HALF_AN_HOUR);
        });

        it("holds the slot for new opponents that are paid for", async () => {
            setSetting("spendKobans0", "true");
            setSetting("autoSeasonPassReds", "true");
            setSetting("kobanBank", "0");
            (unsafeWindow.shared!.Hero as unknown as Record<string, unknown>).currencies = { hard_currency: 100 };
            unsafeWindow.shared!.general = { hh_ajax: jest.fn() };
            showArena([{ ego: RED, mojo: 20 }, { ego: RED, mojo: 20 }, { ego: RED, mojo: 20 }]);
            const { run, getTimer } = loadPage();
            expect(await run()).toEqual(FIGHT);
            expect(getTimer("nextSeasonTime")).toBe(NOW + 30 + 5000);
            expect(readFollowedLink()).toBeUndefined();
        });
    });

    describe("the choice of the opponent", () => {
        const choose = async (opponents: Opponent[], tier = 1) => {
            showArena(opponents, { tier });
            await loadPage().run();
            return readFollowedLink();
        };

        it("takes the most mojo of the green ones", async () => {
            const greens = [{ ego: GREEN, mojo: 20 }, { ego: GREEN, mojo: 22 }, { ego: GREEN, mojo: 18 }];
            expect(await choose(greens)).toBe(linkTo(1001));
        });

        it("takes the least mojo when the player wants few points, but still a green one", async () => {
            setSetting("autoSeasonPreferLowMojo", "true");
            expect(await choose([{ ego: GREEN, mojo: 20 }, { ego: ORANGE, mojo: 5 }, { ego: GREEN, mojo: 18 }]))
                .toBe(linkTo(1002));
        });

        it("takes the most gains among those with the most mojo", async () => {
            expect(await choose([
                { ego: GREEN, mojo: 20, aff: 16 }, { ego: GREEN, mojo: 22, aff: 10 }, { ego: GREEN, mojo: 22, aff: 12 },
            ])).toBe(linkTo(1002));
        });

        const POOR = [{ ego: GREEN, mojo: 7 }, { ego: GREEN, mojo: 7 }, { ego: GREEN, mojo: 7 }];

        it("waits for more than 7 mojo when the player wants that", async () => {
            setSetting("autoSeasonSkipLowMojo", "true");
            expect(await choose(POOR)).toBeUndefined();
        });

        it.each([
            ["the kisses are one below full", () => setKisses(9, 600), 1],
            ["the last tier is passed", () => undefined, 64],
            ["the player wants few points", () => setSetting("autoSeasonPreferLowMojo", "true"), 1],
        ])("does not wait for more mojo when %s", async (_reason, prepare, tier) => {
            setSetting("autoSeasonSkipLowMojo", "true");
            prepare();
            expect(await choose(POOR, tier)).toBe(linkTo(1000));
        });
    });

    describe("the highest tier and the girls", () => {
        const RAID_GIRL = 4444;
        const GIRL_SLOT = `[{"id_girl":${RAID_GIRL}}]`;
        const OWNED = { shards: [{ is_girl_owned: true }], grade_skins: [{}] };
        const NOT_OWNED = { shards: [{ is_girl_owned: false }], grade_skins: [{}] };

        const storeRaid = (girlShards: number) => setTemp("loveRaids", JSON.stringify(
            [{ id_girl: RAID_GIRL, girl_shards: girlShards, raid_module_type: "season" }]));

        interface Case { girlSlot?: string, rewards?: unknown, raidShards?: number, tier?: number }

        /** A run against one green opponent with these rewards. */
        async function meet({ girlSlot, rewards, raidShards, tier = 10 }: Case) {
            if (raidShards !== undefined) storeRaid(raidShards);
            showArena([{ ego: RED, mojo: 30 }, { ego: GREEN, mojo: 20, girlSlot, rewards }, { ego: RED, mojo: 30 }], { tier });
            const { run, readWait } = loadPage();
            const result = await run();
            return { result, wait: readWait(), link: readFollowedLink() };
        }

        const fights = { result: FIGHT, link: linkTo(1001) };
        const skips = { result: NO_FIGHT, link: undefined };

        it("fights for anything without a focus", async () => {
            expect(await meet({})).toMatchObject(fights);
        });

        it.each<[string, Case, typeof fights | typeof skips]>([
            ["no girl", {}, skips],
            ["a girl nobody knows more about", { girlSlot: GIRL_SLOT }, fights],
            ["a girl the raid still misses shards of", { girlSlot: GIRL_SLOT, raidShards: 99 }, fights],
            ["a girl the raid has all shards of", { girlSlot: GIRL_SLOT, raidShards: 100 }, skips],
            ["another girl than the raid's", { girlSlot: `[{"id_girl":5555}]`, raidShards: 100 }, fights],
            ["the raid's girl and another one", { girlSlot: `[{"id_girl":${RAID_GIRL}},{"id_girl":5555}]`, raidShards: 100 }, fights],
            ["rewards that cannot be read", { girlSlot: "not json", raidShards: 100 }, fights],
            ["a skin according to the page, whatever the raid says", { girlSlot: GIRL_SLOT, rewards: OWNED, raidShards: 74 }, skips],
            ["neither girl nor skin according to the page", { girlSlot: GIRL_SLOT, rewards: { shards: [{ is_girl_owned: true }] } }, skips],
            ["a girl according to the page, whatever the raid says", { girlSlot: GIRL_SLOT, rewards: NOT_OWNED, raidShards: 100 }, fights],
            ["the page lists no shards", { girlSlot: GIRL_SLOT, rewards: { shards: [] }, raidShards: 100 }, skips],
        ])("with the focus on girls: %s", async (_name, rewards, expected) => {
            setSetting("autoSeasonIgnoreNoGirls", "girl");
            const { result, link, wait } = await meet(rewards);
            expect({ result, link }).toEqual(expected);
            if (expected === skips) expect(wait).toBe(HALF_AN_HOUR);
        });

        it("with the focus on girls and skins, fights for a skin but not for nothing", async () => {
            setSetting("autoSeasonIgnoreNoGirls", "girlAndSkin");
            expect(await meet({ girlSlot: GIRL_SLOT, rewards: OWNED, raidShards: 100 })).toMatchObject(fights);
            localStorage.removeItem("HHAuto_Temp_Timers");
            sessionStorage.removeItem("HHAuto_Temp_Timers");
            setTemp("autoLoop", "true");
            expect((await meet({})).result).toEqual(NO_FIGHT);
        });

        describe("with the focus on girls and several opponents", () => {
            const GIRL = { girlSlot: GIRL_SLOT, rewards: NOT_OWNED };

            async function meetAll(opponents: Opponent[]) {
                setSetting("autoSeasonIgnoreNoGirls", "girl");
                showArena(opponents, { tier: 10 });
                const { run, readWait } = loadPage();
                const result = await run();
                return { result, wait: readWait(), link: readFollowedLink() };
            }

            it("passes over a better opponent without a girl", async () => {
                expect(await meetAll([{ ego: GREEN, mojo: 30 }, { ego: ORANGE, mojo: 20, ...GIRL }, { ego: GREEN, mojo: 25 }]))
                    .toMatchObject(fights);
            });

            it("takes the best of those with a girl", async () => {
                expect(await meetAll([{ ego: GREEN, mojo: 20, ...GIRL }, { ego: GREEN, mojo: 25, ...GIRL }, { ego: GREEN, mojo: 30 }]))
                    .toMatchObject(fights);
            });

            it("spends no kiss on a red one for her girl while another can be beaten", async () => {
                expect(await meetAll([{ ego: GREEN, mojo: 30 }, { ego: RED, mojo: 20, ...GIRL }, { ego: GREEN, mojo: 25 }]))
                    .toEqual({ ...skips, wait: HALF_AN_HOUR });
            });

            it("fights a red one for her girl when all three are red, as without a focus", async () => {
                expect(await meetAll([{ ego: RED, mojo: 30 }, { ego: RED, mojo: 20, ...GIRL }, { ego: RED, mojo: 25 }]))
                    .toMatchObject(fights);
            });

            it("still waits for more mojo when the player wants that", async () => {
                setSetting("autoSeasonSkipLowMojo", "true");
                const { wait, link } = await meetAll([{ ego: GREEN, mojo: 30 }, { ego: GREEN, mojo: 7, ...GIRL }, { ego: GREEN, mojo: 25 }]);
                expect({ wait, link }).toEqual({ wait: HALF_AN_HOUR, link: undefined });
            });
        });

        it.each<[string, string, string, Case, boolean]>([
            ["below it, for anything", "off", "false", { tier: 9 }, true],
            ["at it, for nothing", "off", "false", { girlSlot: GIRL_SLOT }, false],
            ["at it, for a girl with the focus on girls", "girl", "false", { girlSlot: GIRL_SLOT }, true],
            ["at it, not for a skin with the focus on girls", "girl", "false", { girlSlot: GIRL_SLOT, rewards: OWNED }, false],
            ["below it, for anything even with the focus on girls", "girl", "false", { tier: 9 }, true],
            ["at a hard one, for nothing", "girl", "true", { girlSlot: GIRL_SLOT }, false],
            ["below a hard one, only for a girl", "girl", "true", { tier: 9 }, false],
        ])("with tier 10 as the highest: %s", async (_name, focus, isHard, rewards, isFought) => {
            setSetting("autoSeasonMaxTier", "true");
            setSetting("autoSeasonMaxTierNb", "10");
            setSetting("autoSeasonMaxTierHard", isHard);
            setSetting("autoSeasonIgnoreNoGirls", focus);
            const { link, wait } = await meet(rewards);
            expect(link).toBe(isFought ? linkTo(1001) : undefined);
            if (!isFought) expect(wait).toBe(HALF_AN_HOUR);
        });

        it("takes tier 63 as the highest when the field is empty", async () => {
            setSetting("autoSeasonMaxTier", "true");
            setSetting("autoSeasonMaxTierNb", "");
            expect((await meet({ tier: 63 })).link).toBeUndefined();
        });
    });

    describe("the preview", () => {
        beforeEach(() => {
            setSetting("showCalculatePower", "true");
            setSetting("seasonDisplayPowerCalc", "true");
            showArena(ONE_GREEN);
        });

        it("is left out right after a fight of the script", async () => {
            const { showPreview } = loadPage();
            await showPreview("season");
            expect($(".matchRatingNew")).toHaveLength(0);
            await showPreview("none");
            expect($(".matchRatingNew")).toHaveLength(3);
        });

        // The preview once used up the only call of the simulation (#1722).
        it("does not keep the fight after it from choosing", async () => {
            const { showPreview, run } = loadPage();
            await showPreview("none");
            expect(await run()).toEqual(FIGHT);
            expect(readFollowedLink()).toBe(linkTo(1001));
        });
    });

    describe("after the fight", () => {
        it.each(["season-battle", "pvp-arena"])("leads from the page %s back to the arena after 2 s", (page) => {
            MockHelper.mockDomain("www.hentaiheroes.com", `${page}.html`);
            MockHelper.mockPage(page);
            loadPage().leaveBattle();
            expect(readTarget()).toBe("/season-arena.html");
            expect(readLog()).toContain("GotoPage : /season-arena.html in 2000ms");
        });

        it("stays when the season is switched off", () => {
            setSetting("autoSeason", "false");
            MockHelper.mockDomain("www.hentaiheroes.com", "season-battle.html");
            MockHelper.mockPage("season-battle");
            loadPage().leaveBattle();
            expect(readTarget()).toBeUndefined();
        });
    });

    describe("the status row", () => {
        it("shows the kisses and the time to the next look", () => {
            const { readRow, setTimer } = loadPage();
            expect(readRow()).toEqual({ label: "Season 5/10", value: "No timer", hint: undefined });
            setTimer("nextSeasonTime", 90);
            expect(readRow()).toEqual({ label: "Season 5/10", value: "01:30", hint: undefined });
            setSetting("autoSeason", "false");
            expect(readRow()).toBeUndefined();
        });

        it("names thresholds, highest tier and missing booster in this order", () => {
            setSetting("autoSeasonThreshold", "2");
            setSetting("autoSeasonRunThreshold", "8");
            setSetting("autoSeasonMaxTier", "true");
            setSetting("autoSeasonMaxTierNb", "40");
            setSetting("autoSeasonBoostedOnly", "true");
            expect(loadPage().readRow()).toEqual({
                label: "Season 5/10 (2<5<=8) [≤T40] no booster",
                value: "Wait run threshold",
                hint: "no booster",
            });
        });

        it("repeats the highest tier once the time is up", () => {
            setSetting("autoSeasonMaxTier", "true");
            setSetting("autoSeasonMaxTierNb", "40");
            const { readRow, setTimer } = loadPage();
            setTimer("nextSeasonTime", 60);
            expect(readRow()?.value).toBe("01:00");
            jest.setSystemTime(NOW + 61_000);
            expect(readRow()?.value).toBe("Time's up! (Max Tier 40)");
        });
    });
});
