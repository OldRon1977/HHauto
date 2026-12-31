import { MockHelper } from "../testHelpers/MockHelpers";

// What the script takes from the game's answers to the requests of the page:
// the equipped boosters and their uses, and the shards won in a fight.

const PREFIX = "HHAuto_";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const HOUR = 3_600_000;
const TROLL = 4;
const PERFUME = "MB1";

const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`${PREFIX}Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => JSON.parse(sessionStorage.getItem(`${PREFIX}Temp_${name}`) ?? "null");

const makeMythic = (identifier: string, usages_remaining?: number | null) => ({ item: { identifier }, usages_remaining });
/** The uses left of every mythic booster in the stored list. */
const readUses = (): Record<string, number> => Object.fromEntries(readTemp("boosterStatus").mythic
    .map((booster: { item: { identifier: string }; usages_remaining: number }) => [booster.item.identifier, booster.usages_remaining]));

// A page navigation can be scheduled once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { listenToGameAnswers } = require("../../src/mechanics/gameAnswers") as typeof import("../../src/mechanics/gameAnswers");
    const timers = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    listenToGameAnswers();
    return timers;
}

/** The game answers a request of the page. */
function answer(request: string, response: object = {}) {
    $(document).trigger("ajaxComplete", [
        { responseText: JSON.stringify({ success: true, ...response }) }, { data: request },
    ]);
}

const shards = (...drops: object[]) => ({ rewards: { data: { shards: drops } } });
const fightTrolls = (battles: number, ...drops: object[]) =>
    answer(`action=do_battles_trolls&number_of_battles=${battles}`, shards(...drops));

/** The address the script went to; null while it stays. */
async function readTarget(): Promise<string | null> {
    await jest.advanceTimersByTimeAsync(2000);
    return /GotoPage : (\S+) in/.exec(Object.values({ ...sessionStorage }).join("\n"))?.[1] ?? null;
}

describe("The game's answers", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockGameGlobals({ heroLevel: 500 });
        MockHelper.mockDomain("www.hentaiheroes.com", "troll-pre-battle.html", `id_opponent=${TROLL}`);
        MockHelper.mockPage("troll-pre-battle");
        setTemp("autoLoop", "true");
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        $(document).off("ajaxComplete");
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("to an equipped booster", () => {
        const equip = (itemId: number, equipped_booster?: object) =>
            answer(`action=market_equip_booster&type=booster&id_item=${itemId}`, { equipped_booster });

        it("add a normal one with the time it ends", () => {
            loadPage();
            equip(316, { item: { identifier: "B1" }, lifetime: 1_750_000_000 });

            expect(readTemp("boosterStatus")).toEqual({
                normal: [{ item: { identifier: "B1" }, lifetime: 1_750_000_000, endAt: 1_750_000_000 }], mythic: [],
            });
        });

        it("add a mythic one with its uses, next to those already there", () => {
            setTemp("boosterStatus", { normal: [], mythic: [makeMythic("MB2", 5)] });
            loadPage();
            equip(639, makeMythic("MB8", 20));

            expect(readUses()).toEqual({ MB2: 5, MB8: 20 });
            expect(readTemp("sandalwoodMaxUsages")).toBeNull();
        });

        it("tell how many doses a fresh perfume has", () => {
            loadPage();
            equip(632, makeMythic(PERFUME, 11));

            expect(readUses()).toEqual({ [PERFUME]: 11 });
            expect(readTemp("sandalwoodMaxUsages")).toBe(11);
        });

        it("confirm the stored list", () => {
            loadPage();
            equip(316, { item: { identifier: "B1" }, lifetime: 1_750_000_000 });
            expect(readTemp("boosterStatusLastUpdate")).toBe(NOW);
        });

        it("change nothing without the booster in them", () => {
            loadPage();
            equip(316);
            expect(readTemp("boosterStatus")).toBeNull();
            expect(readTemp("boosterStatusLastUpdate")).toBeNull();
        });
    });

    describe("to an action", () => {
        const TEN_EACH = { MB2: 10, MB3: 10, MB4: 10, MB5: 10, MB7: 10, MB8: 10, MB9: 10, MB10: 10 };
        it.each([
            { request: "action=do_battles_leagues&number_of_battles=3", left: { MB2: 7, MB8: 7 } },
            { request: "action=do_battles_seasons&number_of_battles=2", left: { MB2: 8, MB5: 8, MB9: 8 } },
            { request: "action=do_battles_pantheon&number_of_battles=1", left: { MB3: 9 } },
            { request: "action=do_battles_trolls&number_of_battles=4", left: { MB3: 6 } },
            { request: "class=TeamBattle&battles_amount=5", left: { MB4: 5 } },
            { request: "action=start&class=TempPlaceOfPower", left: { MB7: 9 } },
            { request: "action=start&class=Mission", left: {} },
            { request: "action=do_battles_leagues", left: {} },
        ])("$request takes the uses of the mythic boosters it burns", ({ request, left }) => {
            setTemp("boosterStatus", {
                normal: [], mythic: Object.entries(TEN_EACH).map(([identifier, uses]) => makeMythic(identifier, uses)),
            });
            loadPage();
            answer(request);

            expect(readUses()).toEqual({ ...TEN_EACH, ...left });
        });

        it("drops a booster without uses left, and one that does not say", () => {
            setTemp("boosterStatus", {
                normal: [], mythic: [makeMythic("MB8", 3), makeMythic("MB2", 4), makeMythic("MB6"), makeMythic("MB10", null)],
            });
            loadPage();
            answer("action=do_battles_leagues&number_of_battles=3");

            expect(readUses()).toEqual({ MB2: 1 });
        });

        it("does not make the stored list count as confirmed", () => {
            loadPage();
            answer("action=do_battles_leagues&number_of_battles=3");
            expect(readTemp("boosterStatus")).toEqual({ normal: [], mythic: [] });
            expect(readTemp("boosterStatusLastUpdate")).toBeNull();
        });

        it.each([
            { title: "is ignored when the game refused it", request: "action=do_battles_leagues&number_of_battles=3", success: false },
            { title: "is ignored when it is no action", request: "number_of_battles=3", success: true },
        ])("$title", ({ request, success }) => {
            setTemp("boosterStatus", { normal: [], mythic: [makeMythic("MB8", 10)] });
            loadPage();
            answer(request, { success });
            expect(readUses()).toEqual({ MB8: 10 });
        });
    });

    describe("to troll fights with a perfume on", () => {
        const drop = (won: number) => ({ id_girl: 1, previous_value: 20, value: 20 + won });

        // The perfume doubles the shards of a drop and loses one dose for it.
        // So an odd number means that it ran out within the batch.
        it.each([
            { title: "one fight with a drop takes one dose", battles: 1, drops: [drop(3)], left: 7 },
            { title: "one fight without a drop takes none", battles: 1, drops: [], left: 8 },
            { title: "ten fights take half the shards won", battles: 10, drops: [drop(6)], left: 5 },
            { title: "ten fights take the doses of every girl", battles: 10, drops: [drop(6), drop(4)], left: 3 },
        ])("$title", ({ battles, drops, left }) => {
            setTemp("boosterStatus", { normal: [], mythic: [makeMythic(PERFUME, 8)] });
            loadPage();
            fightTrolls(battles, ...drops);
            expect(readUses()).toEqual({ [PERFUME]: left });
        });

        it.each([
            { title: "an odd number of shards", won: 5 },
            { title: "more shards than doses", won: 40 },
        ])("ten fights with $title take every dose", ({ won }) => {
            setTemp("boosterStatus", { normal: [], mythic: [makeMythic(PERFUME, 8)] });
            loadPage();
            fightTrolls(10, drop(won));
            expect(readUses()).toEqual({});
        });

        it("an answer without rewards takes none", () => {
            setTemp("boosterStatus", { normal: [], mythic: [makeMythic(PERFUME, 8)] });
            loadPage();
            answer("action=do_battles_trolls&number_of_battles=1");
            expect(readUses()).toEqual({ [PERFUME]: 8 });
        });

        describe("the script goes to the market for a new one", () => {
            const GIRL = { girl_id: 1, event_id: "event_1", name: "Player_1", shards: 20, is_mythic: false, troll_id: TROLL };
            interface Case { title: string; battles: number; doses: number; settings?: object; target: string | null }
            it.each<Case>([
                { title: "when ten fights used it up", battles: 10, doses: 3, target: "/shop.html" },
                { title: "not while doses are left", battles: 10, doses: 4, target: null },
                { title: "not after a single fight", battles: 1, doses: 1, target: null },
                { title: "not when none is wanted", battles: 10, doses: 3, settings: { plusEventSandalWood: "false" }, target: null },
            ])("$title", async ({ battles, doses, settings, target }) => {
                MockHelper.mockGameGlobals({ settings: { plusEvent: "true", plusEventSandalWood: "true", ...settings } });
                setTemp("eventGirl", GIRL);
                setTemp("boosterStatus", { normal: [], mythic: [makeMythic(PERFUME, doses)] });
                loadPage();
                fightTrolls(battles, drop(6));
                expect(await readTarget()).toBe(target);
            });

            it.each([
                { title: "for the skin of a raid girl the fights have won", plusSkinSandalWood: "true", target: "/shop.html" },
                { title: "not for her skin without the player's wish", plusSkinSandalWood: "false", target: null },
            ])("$title", async ({ plusSkinSandalWood, target }) => {
                MockHelper.mockGameGlobals({ settings: {
                    plusLoveRaid: "true", autoLoveRaidSelectedIndex: `${TROLL}_1`, plusEventLoveRaidSandalWood: "true",
                    plusGirlSkins: "true", plusSkinSandalWood,
                } });
                setTemp("loveRaids", [{
                    id_girl: 1, trollId: TROLL, girl_shards: 94, girl_to_win: true, skin_to_win: true, girlGrade: 3, raid_module_type: "troll",
                }]);
                setTemp("boosterStatus", { normal: [], mythic: [makeMythic(PERFUME, 3)] });
                loadPage();
                fightTrolls(10, { id_girl: 1, previous_value: 94, value: 100 });
                expect(readTemp("loveRaids")[0].girl_shards).toBe(100);
                expect(await readTarget()).toBe(target);
            });

            const EVENT = { plusEvent: "true", plusEventSandalWood: "true" };
            const MYTHIC = { plusEventMythic: "true", plusEventMythicSandalWood: "true" };
            const SKINS = { plusGirlSkins: "true" };
            it.each([
                { title: "for the skin of an event girl the fights have won", slot: "eventGirl", value: 100,
                    settings: { ...EVENT, ...SKINS, plusSkinSandalWood: "true" }, target: "/shop.html" },
                { title: "not for the skin of an event girl without the player's wish", slot: "eventGirl", value: 100,
                    settings: { ...EVENT, ...SKINS, plusSkinSandalWood: "false" }, target: null },
                { title: "not for the skin of a mythic girl without the player's wish", slot: "eventMythicGirl", value: 100,
                    settings: { ...MYTHIC, ...SKINS, plusSkinSandalWood: "false" }, target: null },
                { title: "not when only the player's minimum of shards is missing", slot: "eventGirl", value: 95,
                    settings: { ...EVENT, sandalwoodMinShardsThreshold: "5" }, target: null },
            ])("$title", async ({ slot, value, settings, target }) => {
                MockHelper.mockGameGlobals({ settings });
                setTemp(slot, { ...GIRL, shards: value - 6, is_mythic: slot === "eventMythicGirl" });
                setTemp("boosterStatus", { normal: [], mythic: [makeMythic(PERFUME, 3)] });
                loadPage();
                fightTrolls(10, { id_girl: 1, previous_value: value - 6, value });
                expect(readTemp(slot).shards).toBe(value);
                expect(await readTarget()).toBe(target);
            });
        });
    });

    // The event page alone used to refresh the count, and the script went on
    // fighting for a girl it had already won (#1843).
    describe("to troll fights for an event girl", () => {
        const girl = (girl_id: number, had: number, changes: object = {}) => ({
            girl_id, event_id: "event_1", name: `Player_${girl_id}`, shards: had, is_mythic: false, troll_id: TROLL, ...changes,
        });
        const MYTHIC = { event_id: "mythic_event_1", is_mythic: true };

        beforeEach(() => {
            setTemp("eventsList", { event_1: { id: "event_1", next_refresh: NOW + HOUR } });
        });

        it("store the shards she has now", () => {
            setTemp("eventGirl", girl(1, 90));
            loadPage();
            fightTrolls(1, { previous_value: 90, value: 94 });
            expect(readTemp("eventGirl")).toEqual(girl(1, 94));
        });

        it("find each girl by the shards she had", () => {
            setTemp("eventGirl", girl(1, 90));
            setTemp("eventMythicGirl", girl(2, 30, MYTHIC));
            loadPage();
            fightTrolls(10, { previous_value: 30, value: 36 }, { previous_value: 90, value: 91 });

            expect(readTemp("eventGirl").shards).toBe(91);
            expect(readTemp("eventMythicGirl").shards).toBe(36);
        });

        it.each([
            { title: "won now", had: 98 },
            { title: "won before", had: 100 },
        ])("forget a girl $title", ({ had }) => {
            setTemp("eventGirl", girl(1, had));
            loadPage();
            fightTrolls(1, { previous_value: had, value: 100 });

            expect(readTemp("eventGirl")).toBeNull();
            expect(readTemp("eventsList").event_1.next_refresh).toBe(NOW + HOUR);
        });

        it("keep a girl won and make her event due when skins are wanted", () => {
            MockHelper.mockSetting("plusGirlSkins", "true");
            setTemp("eventGirl", girl(1, 98));
            loadPage();
            fightTrolls(1, { previous_value: 98, value: 100 });

            expect(readTemp("eventGirl").shards).toBe(100);
            expect(readTemp("eventsList").event_1.next_refresh).toBe(0);
        });

        it("change nothing without a drop", () => {
            setTemp("eventGirl", girl(1, 100));
            loadPage();
            fightTrolls(1);
            answer("action=do_battles_trolls&number_of_battles=1", { rewards: { data: {} } });
            expect(readTemp("eventGirl")).toEqual(girl(1, 100));
        });

        it("are the only ones that count", () => {
            setTemp("eventGirl", girl(1, 90));
            loadPage();
            answer("action=do_battles_seasons&number_of_battles=1", shards({ previous_value: 90, value: 94 }));
            expect(readTemp("eventGirl").shards).toBe(90);
        });
    });

    // The raid page is read again only when a raid ends, hours later (#1889).
    describe("to fights for a raid girl", () => {
        const raid = (id_girl: number, girl_shards: number) =>
            ({ id_girl, girl_shards, girl_to_win: girl_shards < 100, trollId: TROLL, raid_module_type: "troll" });

        beforeEach(() => setTemp("loveRaids", [raid(11, 40), raid(22, 98)]));

        it.each(["do_battles_trolls", "do_battles_seasons"])("store the shards she has now: %s", (action) => {
            loadPage();
            answer(`action=${action}&number_of_battles=1`, shards({ id_girl: 11, previous_value: 40, value: 42 }));
            expect(readTemp("loveRaids")).toEqual([raid(11, 42), raid(22, 98)]);
        });

        it.each([
            { title: "another girl", request: "action=do_battles_trolls&number_of_battles=1", id_girl: 99 },
            { title: "other fights", request: "action=do_battles_leagues&number_of_battles=1", id_girl: 11 },
        ])("change nothing for $title", ({ request, id_girl }) => {
            loadPage();
            answer(request, shards({ id_girl, previous_value: 40, value: 42 }));
            expect(readTemp("loveRaids")).toEqual([raid(11, 40), raid(22, 98)]);
        });

        it.each([
            { title: "is due once she is won and skins are wanted", skins: "true", value: 100, isDue: true },
            { title: "is not due while she is not won", skins: "true", value: 99, isDue: false },
            { title: "is not due when no skins are wanted", skins: "false", value: 100, isDue: false },
        ])("the raid page $title", ({ skins, value, isDue }) => {
            MockHelper.mockSetting("plusGirlSkins", skins);
            const { setTimer, checkTimer } = loadPage();
            setTimer("nextLoveRaidTime", 3600);
            fightTrolls(1, { id_girl: 22, previous_value: 98, value });

            expect(readTemp("loveRaids")).toEqual([raid(11, 40), raid(22, value)]);
            expect(checkTimer("nextLoveRaidTime")).toBe(isDue);
        });
    });
});
