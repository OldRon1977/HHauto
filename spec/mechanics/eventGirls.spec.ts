import { MockHelper } from "../testHelpers/MockHelpers";

// The stored event girls through their callers: the event parser, the cleanup
// of the event list, the reward popup after a troll fight.

const PREFIX = "HHAuto_";
const EVENTS = PREFIX + "Temp_eventsList";
const GIRLS = PREFIX + "Temp_eventsGirlz";
const GIRL = PREFIX + "Temp_eventGirl";
const MYTHIC_GIRL = PREFIX + "Temp_eventMythicGirl";
const CHAMPION_GIRLS = PREFIX + "Temp_autoChampsEventGirls";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

const store = (key: string, value: unknown) => sessionStorage.setItem(key, JSON.stringify(value));
const stored = (key: string) => JSON.parse(sessionStorage.getItem(key) ?? "null");
const storedIds = (key: string) => stored(key)?.map((girl: { girl_id: number }) => girl.girl_id) ?? null;

const makeEntry = (id: string, isMythic = false) => ({
    id, type: isMythic ? "mythic" : "event", isMythic, isCompleted: false,
    seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000,
});
const makeGirl = (girl_id: number, event_id: string, changes: object = {}) => ({
    girl_id, event_id, name: `Girl ${girl_id}`, shards: 74, is_mythic: false, troll_id: 4, ...changes,
});

function loadScript() {
    jest.resetModules();
    require("../../src/config/HHStoredVars");
    const { EventModule } = require("../../src/Module/Events/EventModule") as typeof import("../../src/Module/Events/EventModule");
    const { RewardHelper } = require("../../src/Helper/RewardHelper") as typeof import("../../src/Helper/RewardHelper");
    return { EventModule, RewardHelper };
}

describe("Stored event girls", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem(PREFIX + "Setting_plusEvent", "true");
        localStorage.setItem(PREFIX + "Setting_plusEventMythic", "true");
        unsafeWindow.current_event = undefined;
        MockHelper.mockDomain("www.hentaiheroes.com", "event.html", "tab=event_1");
        MockHelper.mockHeroLevel(500);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        unsafeWindow.event_data = undefined;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("when an event is cleared", () => {
        beforeEach(() => {
            store(GIRLS, [makeGirl(1, "event_1"), makeGirl(2, "event_2"), makeGirl(3, "event_3")]);
            store(CHAMPION_GIRLS, [makeGirl(4, "event_1"), makeGirl(5, "event_2"), makeGirl(6, "event_3")]);
        });

        it("drops its girls and those of events no longer in the list, and keeps the others", () => {
            store(EVENTS, { event_1: makeEntry("event_1"), event_2: makeEntry("event_2") });
            store(GIRL, makeGirl(1, "event_1"));
            store(MYTHIC_GIRL, makeGirl(7, "event_2", { is_mythic: true }));

            loadScript().EventModule.clearEventData("event_1");

            expect(storedIds(GIRLS)).toEqual([2]);
            expect(storedIds(CHAMPION_GIRLS)).toEqual([5]);
            expect(sessionStorage.getItem(GIRL)).toBeNull();
            expect(stored(MYTHIC_GIRL)).toMatchObject({ girl_id: 7 });
        });

        it("keeps the girl to fight for of another event and drops the mythic one of an unlisted event", () => {
            store(EVENTS, { event_2: makeEntry("event_2") });
            store(GIRL, makeGirl(2, "event_2"));
            store(MYTHIC_GIRL, makeGirl(7, "event_3", { is_mythic: true }));

            loadScript().EventModule.clearEventData("event_1");

            expect(stored(GIRL)).toMatchObject({ girl_id: 2 });
            expect(sessionStorage.getItem(MYTHIC_GIRL)).toBeNull();
        });

        it("removes a list that is left without a girl", () => {
            store(EVENTS, { event_4: makeEntry("event_4") });

            loadScript().EventModule.clearEventData("event_1");

            expect(sessionStorage.getItem(GIRLS)).toBeNull();
            expect(sessionStorage.getItem(CHAMPION_GIRLS)).toBeNull();
        });

        it("removes everything once no event is left", () => {
            store(GIRL, makeGirl(1, "event_1"));
            store(MYTHIC_GIRL, makeGirl(7, "event_3", { is_mythic: true }));

            loadScript().EventModule.clearEventData("event_9");

            for (const key of [GIRLS, GIRL, MYTHIC_GIRL, CHAMPION_GIRLS]) {
                expect(sessionStorage.getItem(key)).toBeNull();
            }
        });
    });

    describe("when the event page is read", () => {
        const atTroll = (id: number) => ({ name: "event_troll", anchor_source: { url: `/troll-pre-battle.html?id_opponent=${id}`, disabled: false } });
        const atChampion = (id: number) => ({ name: "event_champion_girl", anchor_source: { url: `/champions/${id}`, disabled: false } });
        const setGirls = (...girls: object[]) => {
            unsafeWindow.event_data = { girls } as unknown as typeof unsafeWindow.event_data;
        };

        beforeEach(() => {
            localStorage.setItem(PREFIX + "Setting_eventTrollOrder", "5;2");
            MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
                <div class="events-list"><a class="event-title active" href="/event.html?tab=event_1">Event Name</a></div>
                <div class="nc-panel"><div class="timer"><span rel="expires">2h 30m</span></div></div>
            </div></div>`);
        });

        it("lists the girls in the order of their trolls and picks the first one to fight for", async () => {
            setGirls(
                { id_girl: 1, name: "Girl 1", shards: 10, source: atTroll(2) },
                { id_girl: 2, name: "Girl 2", shards: 20, source: atTroll(5) },
                { id_girl: 3, name: "Girl 3", shards: 30, source: atTroll(7) },
                { id_girl: 4, name: "Girl 4", shards: 40, source: atChampion(3) },
            );

            await loadScript().EventModule.parseEventPage();

            // Troll 5 comes before troll 2, troll 7 is not in the player's order.
            expect(storedIds(GIRLS)).toEqual([2, 1]);
            expect(stored(GIRL)).toMatchObject({ girl_id: 2, troll_id: 5, shards: 20, event_id: "event_1" });
            expect(stored(CHAMPION_GIRLS)).toMatchObject([{ girl_id: 4, champ_id: 3 }]);
            expect(sessionStorage.getItem(MYTHIC_GIRL)).toBeNull();
        });

        it("puts the mythic girl of another event first", async () => {
            store(EVENTS, { mythic_event_2: makeEntry("mythic_event_2", true) });
            store(GIRLS, [makeGirl(7, "mythic_event_2", { is_mythic: true, troll_id: 2 })]);
            setGirls({ id_girl: 2, name: "Girl 2", shards: 20, source: atTroll(5) });

            await loadScript().EventModule.parseEventPage();

            expect(storedIds(GIRLS)).toEqual([7, 2]);
            expect(stored(MYTHIC_GIRL)).toMatchObject({ girl_id: 7 });
            expect(sessionStorage.getItem(GIRL)).toBeNull();
        });

        it("forgets the girls of the event when none is left to win", async () => {
            store(EVENTS, { event_1: makeEntry("event_1") });
            store(GIRLS, [makeGirl(1, "event_1")]);
            store(GIRL, makeGirl(1, "event_1"));
            setGirls({ id_girl: 1, name: "Girl 1", shards: 100, source: atTroll(2) });

            await loadScript().EventModule.parseEventPage();

            expect(sessionStorage.getItem(GIRLS)).toBeNull();
            expect(sessionStorage.getItem(GIRL)).toBeNull();
        });
    });

    describe("when a troll fight drops shards", () => {
        const showRewards = (girlId: number, shards: number, won: number) => {
            MockHelper.mockDomain("www.hentaiheroes.com", "troll-battle.html", "id_opponent=4");
            MockHelper.mockPage("troll-battle", `<div id="contains_all">
                <div class="new-battle-buttons-container"><button id="new-battle-skip-btn" class="blue_text_button"></button></div>
                <div id="rewards_popup" style="display: block"><div id="reward_holder"><div class="shards_wrapper">
                    <div class="slot_girl_shards"><img src="https://host/pictures/girls/${girlId}/ico.png">
                        <div class="shards" shards="${shards}">+${won}</div></div>
                </div></div></div>
            </div>`);
        };

        it.each([
            { title: "the event girl", key: GIRL, isMythic: false },
            { title: "the mythic girl", key: MYTHIC_GIRL, isMythic: true },
        ])("adds them to $title and to her entry in the list", ({ key, isMythic }) => {
            const girl = makeGirl(1, "event_1", { is_mythic: isMythic });
            store(EVENTS, { event_1: makeEntry("event_1", isMythic) });
            store(GIRLS, [girl, makeGirl(2, "event_1")]);
            store(key, girl);
            showRewards(1, 74, 3);

            loadScript().RewardHelper.ObserveAndGetGirlRewards();

            // 74 + 3
            expect(stored(key).shards).toBe(77);
            expect(stored(GIRLS).map((entry: { shards: number }) => entry.shards)).toEqual([77, 74]);
        });
    });
});
