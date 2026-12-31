import { MockHelper } from "../../testHelpers/MockHelpers";
import { openTrollPages } from "../../testHelpers/TrollPages";
import type { TrollPages } from "../../testHelpers/TrollPages";

// The way to the troll and the fight on its page. Which troll is chosen is in
// target.spec.ts, buying fights in spec/mechanics/fightPurchase.spec.ts, the
// perfume in sandalwood.spec.ts and the rewards in trollRewards.spec.ts there.

const PREFIX = "HHAuto_";
const NOW = new Date("2026-12-26T12:00:00Z").getTime();
const HOUR = 3_600_000;
const TROLL = 3;
/** The last open one in world 5. */
const LAST_TROLL = 4;

const HOME = "/home.html";
const trollPage = (id: number) => `/troll-pre-battle.html?id_opponent=${id}`;
const eventPage = (id: string) => `/event.html?tab=${id}`;

const setSettings = (settings: Record<string, string>) =>
    Object.entries(settings).forEach(([name, value]) => MockHelper.mockSetting(name, value));
const readSetting = (name: string) => localStorage.getItem(`${PREFIX}Setting_${name}`);
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`${PREFIX}Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => sessionStorage.getItem(`${PREFIX}Temp_${name}`);
const hero = () => unsafeWindow.shared!.Hero as unknown as Record<string, Record<string, unknown>>;

// A navigation can be scheduled once per page load, so each page loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { registerEventKinds } = require("../../../src/app/eventKinds") as typeof import("../../../src/app/eventKinds");
    const { troll } = require("../../../src/features/troll/feature") as typeof import("../../../src/features/troll/feature");
    const { acquirePostMutex, isPostInFlight } = require("../../../src/game/ajaxTracker") as typeof import("../../../src/game/ajaxTracker");
    const { setTimers, getTimer } = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    registerEventKinds();
    setTimers({ eventGoing: NOW + HOUR, eventMythicGoing: NOW + HOUR, nextLoveRaidTime: NOW + HOUR });
    return { fight: troll.takeFightStep,acquirePostMutex, isPostInFlight, getTimer };
}

function showEventGirl(changes: object = {}) {
    setSettings({ plusEvent: "true" });
    setTemp("eventGirl", { girl_id: 11, troll_id: TROLL, shards: 0, is_mythic: false, event_id: "event_1", name: "Player_1", ...changes });
}
function showMythicGirl(changes: object = {}) {
    setSettings({ plusEventMythic: "true" });
    setTemp("eventMythicGirl", {
        girl_id: 22, troll_id: TROLL, shards: 0, is_mythic: true, event_id: "mythic_event_1", name: "Player_2", ...changes,
    });
}
function showRaid(changes: object = {}) {
    setSettings({ plusLoveRaid: "true", autoLoveRaidSelectedIndex: "first" });
    setTemp("loveRaids", [{
        id_girl: 33, trollId: TROLL, girl_shards: 0, girl_to_win: true, girlGrade: 3, raid_module_type: "troll",
        seconds_until_event_end: 1000, ...changes,
    }]);
}

/** The game's own listener on each button writes what was clicked, and whether the game would have asked to confirm. */
let clicks: [string, boolean][];

interface TrollPageContent {
    trollId?: number;
    /** The girls the troll gives. */
    girls?: number[];
    buttons?: string;
}

const SINGLE = `<a class="green_button_L battle-action-button single-battle-button" href="#"></a>`;
const several = (price: number) => `
    <button class="autofight" data-battles="10" price="${price}"></button>
    <button class="autofight" data-battles="50" price="${price}"></button>`;

function showTrollPage({ trollId = TROLL, girls = [], buttons = SINGLE }: TrollPageContent = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "troll-pre-battle.html", `id_opponent=${trollId}`);
    const reward = girls.length === 0 ? "" :
        `<div class="slot girl_ico" data-rewards='${JSON.stringify(girls.map((id_girl) => ({ id_girl })))}'></div>`;
    MockHelper.mockPage("troll-pre-battle", `<div id="contains_all">
        <div id="new_battle"></div>
        <div class="new-battle-buttons-container"><button id="new-battle-skip-btn" class="blue_text_button"></button></div>
        <div id="pre-battle">
            <div class="oponnent-panel"><div class="opponent_rewards"><div class="rewards_list">${reward}</div></div></div>
            <div class="battle-buttons">${buttons}</div>
        </div></div>`);
    // Not bound with jQuery: its trigger() does not follow a link, a real click does.
    document.querySelectorAll<HTMLElement>(".battle-buttons > *").forEach((button) => button.addEventListener("click", () => {
        clicks.push([button.dataset.battles ?? "1", !hero().infos.hc_confirm]);
    }));
}

function showHome() {
    MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    MockHelper.mockPage("home");
}

/** The address the script went to; undefined while it stays. */
async function readTarget(): Promise<string | undefined> {
    await jest.advanceTimersByTimeAsync(2000);
    return /GotoPage : (\S+) in/.exec(Object.values({ ...sessionStorage }).join("\n"))?.[1];
}

const readLog = async () => {
    await jest.advanceTimersByTimeAsync(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

describe("The troll fight", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let trollPages: TrollPages;

    beforeAll(() => { loadPage(); });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        clicks = [];
        MockHelper.mockGameGlobals({
            heroLevel: 500, energies: { fight: { amount: 15, max: 20 } },
            settings: { spendKobans0: "true", kobanBank: "1000", autoTrollBattle: "true", autoTrollSelectedIndex: String(TROLL), autoTrollThreshold: "0" },
        });
        Object.assign(hero().infos, { hc_confirm: false, questing: { id_world: 5, choices_adventure: 0 } });
        hero().currencies = { hard_currency: 10_000 };
        setTemp("autoLoop", "true");
        setTemp("eventsList", Object.fromEntries(["event_1", "mythic_event_1"].map((id) => [id, {
            id, type: id === "event_1" ? "event" : "mythic", isCompleted: false, seconds_before_end: NOW + HOUR, next_refresh: NOW + HOUR,
        }])));
        trollPages = openTrollPages();
    });

    afterEach(async () => {
        jest.clearAllTimers();
        jest.useRealTimers();
        await trollPages.close();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("on the way to the troll", () => {
        it.each([
            { title: "from home", show: showHome },
            { title: "from the page of another troll", show: () => showTrollPage({ trollId: 2 }) },
        ])("goes to its page $title", async ({ show }) => {
            show();
            await expect(loadPage().fight()).resolves.toBe(true);
            expect(await readTarget()).toBe(trollPage(TROLL));
            expect(readTemp("autoLoop")).toBe("false");
            expect(clicks).toEqual([]);
        });

        it("goes to troll 1 from the page of troll 12", async () => {
            setSettings({ autoTrollSelectedIndex: "1" });
            showTrollPage({ trollId: 12 });
            await expect(loadPage().fight()).resolves.toBe(true);
            expect(await readTarget()).toBe(trollPage(1));
            expect(clicks).toEqual([]);
        });

        it("stays without energy and without fights to buy", async () => {
            MockHelper.mockEnergiesFight(0, 20);
            showHome();
            await expect(loadPage().fight()).resolves.toBe(false);
            expect(await readTarget()).toBeUndefined();
        });

        it("stays when no troll is to be fought", async () => {
            setSettings({ autoTrollBattle: "false" });
            showHome();
            await expect(loadPage().fight()).resolves.toBe(false);
            expect(await readTarget()).toBeUndefined();
        });

        it.each([
            { threshold: "15", run: "true" },
            { threshold: "14", run: null },
            { threshold: "0", run: null },
        ])("begins a run at the energy for it: 15 with a threshold of $threshold", async ({ threshold, run }) => {
            setSettings({ autoTrollRunThreshold: threshold });
            showHome();
            await loadPage().fight();
            expect(readTemp("TrollHumanLikeRun")).toBe(run);
        });

        it("stays for a girl whose troll is not known", async () => {
            showMythicGirl({ troll_id: undefined });
            showHome();
            await expect(loadPage().fight()).resolves.toBe(false);
            expect(await readTarget()).toBeUndefined();
        });

        // A troll that is no number is stored as null.
        it("goes to the last troll for a girl with an unreadable one", async () => {
            showMythicGirl({ troll_id: NaN });
            showHome();
            await expect(loadPage().fight()).resolves.toBe(true);
            expect(await readTarget()).toBe(trollPage(LAST_TROLL));
        });
    });

    describe("when a girl is no longer to be won there, goes", () => {
        it("to the event of a mythic girl", async () => {
            showMythicGirl();
            showTrollPage({ girls: [11] });
            await loadPage().fight();
            expect(await readTarget()).toBe(eventPage("mythic_event_1"));
            expect(clicks).toEqual([]);
        });

        it("to the event of girl 22 when only girl 221 is there", async () => {
            showMythicGirl();
            showTrollPage({ girls: [221] });
            await loadPage().fight();
            expect(await readTarget()).toBe(eventPage("mythic_event_1"));
            expect(clicks).toEqual([]);
        });

        it("to the event of an event girl, also when the mythic one is there", async () => {
            showMythicGirl();
            showEventGirl();
            showTrollPage({ girls: [22] });
            await loadPage().fight();
            expect(await readTarget()).toBe(eventPage("event_1"));
        });

        it("to the raids for a raid girl, which are read again", async () => {
            showRaid();
            setSettings({ autoTrollBattle: "false" });
            showTrollPage();
            const page = loadPage();
            await page.fight();
            expect(await readTarget()).toBe("/love-raids.html");
            expect(page.getTimer("nextLoveRaidTime")).toBe(-1);
        });

        it.each([
            { title: "to the next troll with girls", girlsLeft: [0, 0, 1, 2], target: trollPage(4), stored: [0, 0, 0, 2] },
            { title: "home without another one", girlsLeft: [0, 0, 1, 0], target: HOME, stored: [0, 0, 0, 0] },
        ])("$title", async ({ girlsLeft, target, stored }) => {
            setSettings({ autoTrollSelectedIndex: "98" });
            setTemp("trollWithGirls", girlsLeft);
            showTrollPage();
            await loadPage().fight();
            expect(await readTarget()).toBe(target);
            expect(JSON.parse(readTemp("trollWithGirls")!)).toEqual(stored);
            expect(clicks).toEqual([]);
        });
    });

    describe("one at a time", () => {
        it("clicks the button and holds back the next request until the server is done", async () => {
            showTrollPage();
            const page = loadPage();
            const fought = page.fight();
            await jest.advanceTimersByTimeAsync(200);
            expect(clicks).toEqual([["1", true]]);
            expect(page.isPostInFlight()).toBe(true);

            await jest.advanceTimersByTimeAsync(100);
            expect(page.isPostInFlight()).toBe(false);
            // Then the pause for the server: two seconds at least.
            await jest.advanceTimersByTimeAsync(2000);
            await expect(fought).resolves.toBe(true);
            expect(Number(readTemp("trollPoints"))).toBe(15);
        });

        it("waits for its turn while another request is open", async () => {
            showTrollPage();
            const page = loadPage();
            page.acquirePostMutex("other");
            await page.fight();
            expect(clicks).toEqual([]);
        });

        it.each([
            { title: "stops the loop when the energy is the same as before the last fight", before: "15", loop: "false" },
            { title: "goes on when the last fight took energy", before: "16", loop: "true" },
            { title: "goes on for the first fight", before: undefined, loop: "true" },
        ])("$title", async ({ before, loop }) => {
            if (before) setTemp("trollPoints", before);
            showTrollPage();
            void loadPage().fight();
            await jest.advanceTimersByTimeAsync(300);
            expect(readTemp("autoLoop")).toBe(loop);
            expect(clicks).toHaveLength(1);
        });

        it("goes home when the button is disabled", async () => {
            showTrollPage({ buttons: SINGLE.replace("href", "disabled href") });
            await loadPage().fight();
            expect(await readTarget()).toBe(HOME);
            expect(clicks).toEqual([]);
        });

        describe("without a button", () => {
            const showSwitches = () => $("body").append(
                `<input type="checkbox" id="autoTrollBattle" checked><input type="checkbox" id="autoQuest" checked>`);
            const readSwitches = () => ["autoTrollBattle", "autoQuest"].map((id) =>
                [$(`#${id}`).prop("checked"), readSetting(id)]);

            it("switches the troll battles off", async () => {
                setSettings({ autoQuest: "true" });
                showTrollPage({ buttons: "" });
                showSwitches();
                await loadPage().fight();
                expect(readSwitches()).toEqual([[false, "false"], [true, "true"]]);
            });

            it("switches the quest off as well when it waits for a battle", async () => {
                setSettings({ autoQuest: "true" });
                setTemp("questRequirement", "battle");
                showTrollPage({ buttons: "" });
                showSwitches();
                await loadPage().fight();
                expect(readSwitches()).toEqual([[false, "false"], [false, "false"]]);
            });
        });

        // The fights that can be bought are for a girl at another troll.
        it("goes home without energy and tells the quest what it needs", async () => {
            showEventGirl({ troll_id: TROLL });
            setSettings({ buyCombat: "true", buyCombTimer: "0", autoBuyTrollNumber: "20", autoLoveRaidMythicOnly: "min3" });
            setTemp("loveRaids", [{ id_girl: 33, trollId: LAST_TROLL, girl_shards: 0, girl_to_win: true, girlGrade: 3, seconds_until_event_end: 1000 }]);
            setTemp("questRequirement", "battle");
            MockHelper.mockEnergiesFight(0, 20);
            Object.assign(hero().energies.fight as object, { seconds_per_point: 1800 });
            unsafeWindow.hh_prices = { fight_cost_per_minute: 0.4 };
            showTrollPage({ trollId: LAST_TROLL, girls: [33] });

            await loadPage().fight();
            expect(await readTarget()).toBe(HOME);
            expect([Number(readTemp("battlePowerRequired")), readTemp("questRequirement")]).toEqual([1, "P1"]);
            expect(clicks).toEqual([]);
        });
    });

    describe("several at once", () => {
        interface Case {
            title: string;
            show?: () => void;
            girls?: number[];
            energy?: number;
            price?: number;
            settings?: Record<string, string>;
            temps?: Record<string, unknown>;
            buttons?: string;
            expected: string;
        }
        const X10 = { useX10Fights: "true", minShardsX10: "10" };
        const X50 = { useX50Fights: "true", minShardsX50: "50" };
        const REGULAR = { useX10FightsAllowNormalEvent: "true", useX50FightsAllowNormalEvent: "true" };
        const EVENT = { show: showEventGirl, girls: [11], settings: { ...X10, ...X50, ...REGULAR } };
        const MYTHIC = { show: showMythicGirl, girls: [22], settings: { ...X10, ...X50 } };
        const RAID = { show: showRaid, girls: [33], settings: { ...X10, ...X50, ...REGULAR, autoTrollBattle: "false" } };

        it.each<Case>([
            { title: "50 with the energy for it", ...MYTHIC, energy: 50, expected: "50" },
            { title: "10 with less energy", ...MYTHIC, energy: 49, expected: "10" },
            { title: "one with less than 10", ...MYTHIC, energy: 9, expected: "1" },
            { title: "one while both are switched off", ...MYTHIC, settings: {}, energy: 100, expected: "1" },
            { title: "10 while only these are on", ...MYTHIC, settings: X10, energy: 100, expected: "10" },
            { title: "one without a girl", settings: { ...X10, ...X50, ...REGULAR }, energy: 100, expected: "1" },
            { title: "one while the quest wants a battle", ...MYTHIC, energy: 100, temps: { autoTrollBattleSaveQuest: "true" },
                settings: { ...MYTHIC.settings, autoTrollSelectedIndex: "0" }, expected: "1" },

            { title: "50 when just enough shards are missing", ...MYTHIC, show: () => showMythicGirl({ shards: 50 }), energy: 50, expected: "50" },
            { title: "10 when too few are missing for 50", ...MYTHIC, show: () => showMythicGirl({ shards: 51 }), energy: 50, expected: "10" },
            { title: "10 when just enough shards are missing", ...MYTHIC, show: () => showMythicGirl({ shards: 90 }), energy: 50, expected: "10" },
            { title: "one when too few are missing for 10", ...MYTHIC, show: () => showMythicGirl({ shards: 91 }), energy: 50, expected: "1" },
            { title: "not 50 without a number of shards for it", ...MYTHIC, energy: 50, settings: { ...MYTHIC.settings, minShardsX50: "" }, expected: "10" },
            { title: "not 10 without a number of shards for it", ...MYTHIC, energy: 49, settings: { ...MYTHIC.settings, minShardsX10: "" }, expected: "1" },
            { title: "50 for any shard with a minimum of 0", ...MYTHIC, show: () => showMythicGirl({ shards: 99 }), energy: 50,
                settings: { ...MYTHIC.settings, minShardsX50: "0" }, expected: "50" },
            { title: "one for a mythic girl whose shards are not known", ...MYTHIC, show: () => showMythicGirl({ shards: undefined }), energy: 50, expected: "1" },

            { title: "50 down to exactly the reserve of kobans", ...MYTHIC, energy: 50, price: 9000, expected: "50" },
            { title: "one below the reserve", ...MYTHIC, energy: 50, price: 9001, expected: "1" },
            { title: "50 for free with fewer kobans than the reserve", ...MYTHIC, energy: 50, price: 0,
                settings: { ...MYTHIC.settings, kobanBank: "20000" }, expected: "50" },
            { title: "one while no kobans may be spent", ...MYTHIC, energy: 50, settings: { ...MYTHIC.settings, spendKobans0: "false" }, expected: "1" },

            { title: "50 for a mythic girl whatever energy is to be kept", ...MYTHIC, energy: 50,
                settings: { ...MYTHIC.settings, autoTrollThreshold: "20" }, expected: "50" },
            { title: "50 for an event girl above the energy to keep", ...EVENT, energy: 70,
                settings: { ...EVENT.settings, autoTrollThreshold: "20" }, expected: "50" },
            { title: "10 for an event girl below that", ...EVENT, energy: 69,
                settings: { ...EVENT.settings, autoTrollThreshold: "20" }, expected: "10" },
            { title: "one for an event girl below that for 10", ...EVENT, energy: 29,
                settings: { ...EVENT.settings, autoTrollThreshold: "20" }, expected: "1" },
            { title: "one for an event girl while they are for mythic ones", ...EVENT, energy: 50, settings: { ...X10, ...X50 }, expected: "1" },
            { title: "10 for an event girl while only 50 are for mythic ones", ...EVENT, energy: 50,
                settings: { ...EVENT.settings, useX50FightsAllowNormalEvent: "false" }, expected: "10" },

            { title: "50 for a raid girl", ...RAID, energy: 50, expected: "50" },
            { title: "10 for a raid girl below the energy to keep", ...RAID, energy: 69,
                settings: { ...RAID.settings, autoTrollThreshold: "20" }, expected: "10" },
            { title: "50 for a raid girl when raids may use that energy", ...RAID, energy: 50,
                settings: { ...RAID.settings, autoTrollThreshold: "20", autoTrollLoveRaidByPassThreshold: "true" }, expected: "50" },
            { title: "one for a raid with only a skin to win", ...RAID,
                show: () => showRaid({ girl_to_win: false, girl_shards: 0 }), energy: 50, expected: "1" },
            { title: "50 when the event girl and the raid girl together miss enough shards", girls: [11, 33], energy: 50,
                show: () => { showEventGirl({ shards: 70 }); showRaid({ girl_shards: 80 }); }, settings: EVENT.settings, expected: "50" },

            { title: "one when the page offers only 10", ...MYTHIC, energy: 50, buttons: `${SINGLE}<button class="autofight" data-battles="10" price="0"></button>`,
                expected: "1" },
        ])("fights $title", async ({ show, girls, energy = 100, price = 100, settings = {}, temps = {}, buttons, expected }) => {
            MockHelper.mockEnergiesFight(energy, 200);
            show?.();
            setSettings(settings);
            Object.entries(temps).forEach(([name, value]) => setTemp(name, value));
            // The quest wants the last troll.
            const trollId = temps.autoTrollBattleSaveQuest ? LAST_TROLL : TROLL;
            showTrollPage({ trollId, girls, buttons: buttons ?? SINGLE + several(price) });
            void loadPage().fight();
            await jest.advanceTimersByTimeAsync(300);
            // Several cost kobans: the game is kept from asking.
            expect(clicks).toEqual([[expected, expected === "1"]]);
            expect(hero().infos.hc_confirm).toBe(false);
        });

        it("ends the wait of the quest for a battle", async () => {
            MockHelper.mockEnergiesFight(50, 200);
            showMythicGirl();
            setSettings(X50);
            setTemp("questRequirement", "battle");
            showTrollPage({ girls: [22], buttons: SINGLE + several(0) });
            void loadPage().fight();
            await jest.advanceTimersByTimeAsync(300);
            expect(readTemp("questRequirement")).toBe("none");
        });

        it("fights not even one while another request is open", async () => {
            MockHelper.mockEnergiesFight(50, 200);
            showMythicGirl();
            setSettings(X50);
            showTrollPage({ girls: [22], buttons: SINGLE + several(0) });
            const page = loadPage();
            page.acquirePostMutex("other");
            await page.fight();
            expect(clicks).toEqual([]);
        });

        it("says why there are not 50, but nothing about 10 while these are off", async () => {
            MockHelper.mockEnergiesFight(49, 200);
            showMythicGirl({ shards: 40 });
            setSettings(X50);
            showTrollPage({ girls: [22], buttons: SINGLE + several(100) });
            void loadPage().fight();
            const log = await readLog();
            expect(log).toContain("Unable to use x50 for 100 kobans,fights : 49/50, remaining shards : 60/50, kobans : 10000/1000");
            expect(log).not.toContain("Unable to use x10");
        });
    });
});
