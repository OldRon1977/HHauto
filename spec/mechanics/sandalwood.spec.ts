import { MockHelper } from "../testHelpers/MockHelpers";

// The Sandalwood perfume before a troll fight, through its caller: a fight goes
// to the market first when a perfume is needed, and equips it there.

const PREFIX = "HHAuto_";
const NOW = new Date("2026-12-26T12:00:00Z").getTime();
const TROLL = 4;
const MARKET = "/shop.html";
const TROLL_PAGE = `/troll-pre-battle.html?id_opponent=${TROLL}`;

const setSettings = (settings: Record<string, string>) =>
    Object.entries(settings).forEach(([name, value]) => MockHelper.mockSetting(name, value));
const readSetting = (name: string) => localStorage.getItem(`${PREFIX}Setting_${name}`);
const setTemp = (name: string, value: unknown) => sessionStorage.setItem(`${PREFIX}Temp_${name}`, JSON.stringify(value));
const readTemp = (name: string) => JSON.parse(sessionStorage.getItem(`${PREFIX}Temp_${name}`) ?? "null");

const showEventGirl = (shards: number, troll_id = TROLL) =>
    setTemp("eventGirl", { girl_id: 11, troll_id, shards, is_mythic: false, event_id: "event_1" });
const showMythicGirl = (shards: number, troll_id = TROLL) =>
    setTemp("eventMythicGirl", { girl_id: 22, troll_id, shards, is_mythic: true, event_id: "mythic_event_1" });
const showRaidGirl = (girl_shards: number) => {
    setSettings({ autoLoveRaidSelectedIndex: `${TROLL}_33` });
    setTemp("loveRaids", [{
        id_girl: 33, trollId: TROLL, girl_shards, girl_to_win: girl_shards < 100, skin_to_win: true, girlGrade: 3, raid_module_type: "troll",
    }]);
};

const KINDS = [
    { kind: "an event girl", show: showEventGirl, fightSwitch: "plusEvent", perfumeSwitch: "plusEventSandalWood" },
    { kind: "a mythic girl", show: showMythicGirl, fightSwitch: "plusEventMythic", perfumeSwitch: "plusEventMythicSandalWood" },
    { kind: "a raid girl", show: showRaidGirl, fightSwitch: "plusLoveRaid", perfumeSwitch: "plusEventLoveRaidSandalWood" },
];

const equipped = (usages_remaining?: number) => ({ normal: [], mythic: [{ item: { identifier: "MB1" }, usages_remaining }] });

// A navigation can be scheduled once per page load, so each page loads the script anew.
function loadPage(name: "home" | "shop", body = "") {
    MockHelper.mockDomain("www.hentaiheroes.com", `${name}.html`);
    MockHelper.mockPage(name, body);
    jest.resetModules();
    const { troll } = require("../../src/features/troll/feature") as typeof import("../../src/features/troll/feature");
    const { handlePageSpecific } = require("../../src/app/pageHandlers") as typeof import("../../src/app/pageHandlers");
    const timers = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    timers.setTimers({});
    return {
        startFight: troll.takeFightStep,
        runPageHandler: () => handlePageSpecific({
            busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
            currentPage: name,
        }),
        ...timers,
    };
}

/** The address the script goes to. */
async function readTarget(): Promise<string | undefined> {
    await jest.advanceTimersByTimeAsync(2000);
    return /GotoPage : (\S+) in/.exec(Object.values({ ...sessionStorage }).join("\n"))?.[1];
}

/** The game answers every equip at once; the returned mock has the requests. */
function answerEquips(success: boolean, onRequest = () => {}) {
    const ajax = jest.fn((_params: unknown, onDone: (data: object) => void) => {
        onRequest();
        onDone({ success });
    });
    unsafeWindow.shared!.general = { hh_ajax: ajax } as never;
    return ajax;
}

describe("The Sandalwood perfume before a troll fight", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", true);
        MockHelper.mockGameGlobals({
            heroLevel: 500, energies: { fight: { amount: 15, max: 20 } },
            settings: { autoTrollBattle: "true", autoTrollSelectedIndex: String(TROLL) },
        });
        unsafeWindow.shared!.Hero!.infos.questing = { id_world: 6, choices_adventure: 0 };
        unsafeWindow.server_now_ts = NOW / 1000;
        setTemp("haveBooster", { MB1: 2 });
        setTemp("boosterIdMap", { MB1: { id_item: "700", identifier: "MB1", name: "Sandalwood perfume", rarity: "mythic" } });
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe.each(KINDS)("for $kind", ({ show, fightSwitch, perfumeSwitch }) => {
        beforeEach(() => setSettings({ [fightSwitch]: "true", [perfumeSwitch]: "true" }));

        const SKINS = { plusGirlSkins: "true" };
        interface Case { title: string; shards?: number; settings?: Record<string, string>; temps?: Record<string, unknown>; target: string }
        it.each<Case>([
            { title: "is fetched while she is not won", target: MARKET },
            { title: "is not without the player's wish", settings: { [perfumeSwitch]: "false" }, target: TROLL_PAGE },
            { title: "is not when there is none", temps: { haveBooster: { MB1: 0, MB2: 3 } }, target: TROLL_PAGE },
            { title: "is not while one is on", temps: { boosterStatus: equipped(1) }, target: TROLL_PAGE },
            { title: "is once the one that is on has no doses left", temps: { boosterStatus: equipped(0) }, target: MARKET },
            // What an entry of the inventory looks like once it was taken for an equipped one (#1874).
            { title: "is when the one that is on has no dose count", temps: { boosterStatus: equipped() }, target: MARKET },
            { title: "is when more shards are missing than the player's minimum", settings: { sandalwoodMinShardsThreshold: "49" }, target: MARKET },
            { title: "is not when just the minimum is missing", settings: { sandalwoodMinShardsThreshold: "50" }, target: TROLL_PAGE },
            { title: "is for the last shard when the minimum is empty", shards: 99, settings: { sandalwoodMinShardsThreshold: "" }, target: MARKET },
            { title: "is not for her skins without a wish of its own", shards: 100, settings: SKINS, target: TROLL_PAGE },
            // The minimum counts missing shards, and she misses none (#1894).
            { title: "is for her skins with it, whatever the minimum", shards: 100,
                settings: { ...SKINS, plusSkinSandalWood: "true", sandalwoodMinShardsThreshold: "5" }, target: MARKET },
        ])("$title", async ({ shards = 50, settings = {}, temps = {}, target }) => {
            setSettings(settings);
            Object.entries(temps).forEach(([name, value]) => setTemp(name, value));
            show(shards);
            await loadPage("home").startFight();
            expect(await readTarget()).toBe(target);
        });

        it("is not while she is not fought for", async () => {
            setSettings({ [fightSwitch]: "false" });
            show(50);
            await loadPage("home").startFight();
            expect(await readTarget()).toBe(TROLL_PAGE);
        });

        it.each(["haveBooster", "boosterIdMap"])("goes to the market to find out while %s is unknown", async (name) => {
            sessionStorage.removeItem(`${PREFIX}Temp_${name}`);
            show(50);
            await loadPage("home").startFight();
            expect(await readTarget()).toBe(MARKET);
        });

        it("is equipped on the market, then the fight goes on", async () => {
            setTemp("sandalwoodFailure", 2);
            show(50);
            const ajax = answerEquips(true);
            await loadPage("shop").startFight();

            // 632 is the perfume's id on this game, whatever the inventory says.
            expect(ajax.mock.calls.map(([params]) => params)).toEqual([{ action: "market_equip_booster", id_item: 632, type: "booster" }]);
            expect(await readTarget()).toBe(TROLL_PAGE);
            expect(readTemp("sandalwoodFailure")).toBe(0);
            expect(readSetting(perfumeSwitch)).toBe("true");
        });

        it("is not tried again for five minutes after the game refused it", async () => {
            show(50);
            const ajax = answerEquips(false);
            const page = loadPage("shop");
            await page.startFight();
            expect(readTemp("sandalwoodFailure")).toBe(1);
            expect(page.getSecondsLeft("nextBoosterEquipTime")).toBe(300);

            await page.startFight();
            expect(ajax).toHaveBeenCalledTimes(1);

            jest.setSystemTime(NOW + 301_000);
            await page.startFight();
            expect(ajax).toHaveBeenCalledTimes(2);
            expect(readSetting(perfumeSwitch)).toBe("true");
        });

        it("is given up after the third refusal, for her kind alone", async () => {
            setSettings(Object.fromEntries(KINDS.map((other) => [other.perfumeSwitch, "true"])));
            setTemp("sandalwoodFailure", 2);
            show(50);
            answerEquips(false);
            await loadPage("shop").startFight();

            expect(KINDS.map((other) => other.perfumeSwitch).filter((name) => readSetting(name) === "false")).toEqual([perfumeSwitch]);
        });

        it("has three tries again once the player has switched it back on", async () => {
            setTemp("sandalwoodFailure", 2);
            show(50);
            answerEquips(false);
            const page = loadPage("shop");
            await page.startFight();
            expect(readSetting(perfumeSwitch)).toBe("false");

            setSettings({ [perfumeSwitch]: "true" });
            await page.startFight();
            expect(readSetting(perfumeSwitch)).toBe("true");
        });
    });

    it.each([
        { kind: "an event girl", show: showEventGirl, fightSwitch: "plusEvent", perfumeSwitch: "plusEventSandalWood" },
        { kind: "a mythic girl", show: showMythicGirl, fightSwitch: "plusEventMythic", perfumeSwitch: "plusEventMythicSandalWood" },
    ])("is not fetched for $kind at another troll", async ({ show, fightSwitch, perfumeSwitch }) => {
        setSettings({ [fightSwitch]: "true", [perfumeSwitch]: "true" });
        show(50, 3);
        await loadPage("home").startFight();
        expect(await readTarget()).toBe(TROLL_PAGE);
    });

    it.each([
        { title: "the mythic girl before the others", shown: [showEventGirl, showMythicGirl, showRaidGirl], givenUp: "plusEventMythicSandalWood" },
        { title: "the event girl before the raid girl", shown: [showEventGirl, showRaidGirl], givenUp: "plusEventSandalWood" },
    ])("counts as put on for $title", async ({ shown, givenUp }) => {
        setSettings(Object.fromEntries(KINDS.flatMap((kind) => [[kind.fightSwitch, "true"], [kind.perfumeSwitch, "true"]])));
        setTemp("sandalwoodFailure", 2);
        shown.forEach((show) => show(50));
        answerEquips(false);
        await loadPage("shop").startFight();

        expect(KINDS.map((kind) => kind.perfumeSwitch).filter((name) => readSetting(name) === "false")).toEqual([givenUp]);
    });

    // "Will equip sandalwood before LoveRaid fight", says the menu, whichever
    // of the two settings picks the raid. The troll of the stars goes first.
    describe("for a raid girl with the wanted stars", () => {
        const raid = (id_girl: number, trollId: number, girlGrade: number, girl_shards: number) =>
            ({ id_girl, trollId, girlGrade, girl_shards, girl_to_win: true, skin_to_win: false, raid_module_type: "troll" });
        const STARS = { autoLoveRaidMythicOnly: "exact3", plusEventLoveRaidSandalWood: "true" };
        const CHOICE = { plusLoveRaid: "true", autoLoveRaidSelectedIndex: "3_44" };

        it.each<{ title: string; settings: Record<string, string>; raids: object[]; target: string }>([
            { title: "is fetched without a chosen raid", settings: STARS, raids: [raid(33, TROLL, 3, 50)], target: MARKET },
            { title: "is fetched while another raid is chosen", settings: { ...STARS, ...CHOICE },
                raids: [raid(44, 3, 1, 50), raid(33, TROLL, 3, 50)], target: MARKET },
            { title: "is not when too few shards are missing, for the chosen raid elsewhere either",
                settings: { ...STARS, ...CHOICE, sandalwoodMinShardsThreshold: "10" },
                raids: [raid(44, 3, 1, 50), raid(33, TROLL, 3, 95)], target: TROLL_PAGE },
            { title: "is not without the player's wish", settings: { ...STARS, plusEventLoveRaidSandalWood: "false" },
                raids: [raid(33, TROLL, 3, 50)], target: TROLL_PAGE },
        ])("$title", async ({ settings, raids, target }) => {
            setSettings(settings);
            setTemp("loveRaids", raids);
            await loadPage("home").startFight();
            expect(await readTarget()).toBe(target);
        });
    });

    describe("what the market shows as equipped", () => {
        beforeEach(() => {
            setSettings({ plusEventMythic: "true", plusEventMythicSandalWood: "true" });
            showMythicGirl(50);
        });

        // Both wear the same classes. Measured: only an equipped one names its equip row (#1874).
        const EQUIPPED = { id_member_booster_equipped: 5, id_item: 632, expiration: 75945, usages_remaining: 5, item: { identifier: "MB1" } };
        const IN_INVENTORY = { id_item: 632, price_buy: 900, item: { identifier: "MB1" } };

        function loadMarket(slot?: object) {
            const page = loadPage("shop", `<div id="equiped"><div class="booster">
                <div class="slot ${slot ? "" : "empty"} mythic"></div></div></div>`);
            if (slot) $("#equiped .slot").data("d", slot);
            return page;
        }

        it.each([
            { title: "a perfume that is on is not put on again", slot: EQUIPPED, requests: 0 },
            { title: "one of the inventory does not count", slot: IN_INVENTORY, requests: 1 },
        ])("$title", async ({ slot, requests }) => {
            const ajax = answerEquips(true);
            await loadMarket(slot).startFight();
            expect(ajax).toHaveBeenCalledTimes(requests);
        });

        it("a normal booster is kept with its end, by the time of the server", async () => {
            const page = loadPage("shop", `<div id="equiped"><div class="booster"><div class="slot"></div></div></div>`);
            $("#equiped .slot").data("d", { id_member_booster_equipped: 6, expiration: 60, item: { identifier: "B1" } });
            answerEquips(true);
            await page.startFight();
            expect(readTemp("boosterStatus").normal).toEqual([
                { id_member_booster_equipped: 6, expiration: 60, item: { identifier: "B1" }, endAt: NOW / 1000 + 60 },
            ]);
            expect(readTemp("boosterStatusLastUpdate")).toBe(NOW);
        });

        // The page does not redraw its slots after an equip: read again, they
        // would drop the perfume that has just been put on.
        it("is read once per page after the page handler has asked for it", async () => {
            const page = loadMarket();
            await page.runPageHandler();
            await jest.advanceTimersByTimeAsync(200);
            expect(readTemp("boosterStatus")).toEqual({ normal: [], mythic: [] });

            answerEquips(true, () => setTemp("boosterStatus", equipped(11)));
            await page.startFight();
            expect(readTemp("boosterStatus")).toEqual(equipped(11));
        });

        // On a fresh page the fight comes before the page handler.
        it("is not read any more once a perfume has been put on", async () => {
            const page = loadMarket();
            answerEquips(true, () => setTemp("boosterStatus", equipped(11)));
            await page.startFight();
            expect(readTemp("boosterStatus")).toEqual(equipped(11));

            await page.runPageHandler();
            await jest.advanceTimersByTimeAsync(200);
            expect(readTemp("boosterStatus")).toEqual(equipped(11));
        });
    });
});
