import { HHStoredVarPrefixKey as PREFIX } from "../../src/config/HHStoredVars";
import { setTimers } from "../../src/core/timers/timers";
import { troll } from "../../src/features/troll/feature";
import { _resetTrollIdleCacheForTests, pipeline } from "../../src/Service/Pipeline.config";
import { MockHelper } from "../testHelpers/MockHelpers";

// Buying fights for kobans, through its callers: the fight on the pre-battle
// page buys them, the pipeline asks beforehand whether it could.

const TROLL = 3;
const NOW = new Date("2026-12-26T12:00:00Z").getTime();
const HOUR = 3600;

const EVENT_GIRL = { girl_id: 11, troll_id: TROLL, shards: 0, is_mythic: false, event_id: "event_1", name: "Player_1" };
const MYTHIC_GIRL = { ...EVENT_GIRL, girl_id: 22, is_mythic: true, event_id: "mythic_event_1" };
const RAID = {
    id_girl: 33, trollId: TROLL, girl_shards: 0, girl_to_win: true, girlGrade: 3,
    raid_module_type: "troll", seconds_until_event_end: 1000,
};

const EVENT_SETTINGS = { plusEvent: "true", buyCombat: "true", buyCombTimer: "16", autoBuyTrollNumber: "20" };
const MYTHIC_SETTINGS = { plusEventMythic: "true", buyMythicCombat: "true", buyMythicCombTimer: "16", autoBuyMythicTrollNumber: "20" };
const RAID_SETTINGS = { plusLoveRaid: "true", buyLoveRaidCombat: "true", autoBuyLoveRaidTrollNumber: "20" };
const X50 = { useX50Fights: "true", minShardsX50: "50" };

interface Situation {
    settings?: Record<string, string>;
    /** Changes to the girl or raid. */
    target?: object;
    energy?: number;
    kobans?: number;
    /** Seconds until the event ends. */
    secondsLeft?: number;
}

const hero = () => unsafeWindow.shared!.Hero as unknown as Record<string, Record<string, unknown>> & { recharge: unknown };

/** On the pre-battle page of the troll with this girl to win. A fight costs 12 kobans: half an hour at 0.4 a minute. */
function showTroll(girlId: number, { settings = {}, energy = 0, kobans = 100_000 }: Situation) {
    MockHelper.mockDomain("www.hentaiheroes.com", "troll-pre-battle.html", `id_opponent=${TROLL}`);
    MockHelper.mockPage("troll-pre-battle", `<div id="pre-battle">
        <div class="oponnent-panel"><div class="opponent_rewards"><div class="rewards_list">
            <div class="slot girl_ico" data-rewards='[{"id_girl":${girlId}}]'></div>
        </div></div></div>
        <div class="battle-buttons"><button class="green_button_L battle-action-button"></button></div>
    </div>`);
    MockHelper.mockGameGlobals({
        heroLevel: 500,
        energies: { fight: { amount: energy, max: 20 } },
        // "first": the raid the player chose. No event looks at it.
        settings: { spendKobans0: "true", kobanBank: "0", autoLoveRaidSelectedIndex: "first", ...settings },
    });
    sessionStorage.setItem(PREFIX + "Temp_eventsList", JSON.stringify(Object.fromEntries(
        [EVENT_GIRL, MYTHIC_GIRL].map(({ event_id: id }) => [id, { id, isCompleted: false, seconds_before_end: NOW + 200 * HOUR * 1000 }]))));
    Object.assign(hero().energies.fight as object, { seconds_per_point: 1800 });
    hero().currencies = { hard_currency: kobans };
    Object.assign(hero().infos, { hc_confirm: false, questing: { id_world: 5, choices_adventure: 0 } });
    unsafeWindow.hh_prices = { fight_cost_per_minute: 0.4 };
}

function showEventGirl({ secondsLeft = HOUR, target, ...rest }: Situation) {
    sessionStorage.setItem(PREFIX + "Temp_eventGirl", JSON.stringify({ ...EVENT_GIRL, ...target }));
    setTimers({ eventGoing: NOW + secondsLeft * 1000 });
    showTroll(EVENT_GIRL.girl_id, { ...rest, settings: { ...EVENT_SETTINGS, ...rest.settings } });
}

function showMythicGirl({ secondsLeft = HOUR, target, ...rest }: Situation) {
    sessionStorage.setItem(PREFIX + "Temp_eventMythicGirl", JSON.stringify({ ...MYTHIC_GIRL, ...target }));
    setTimers({ eventMythicGoing: NOW + secondsLeft * 1000 });
    showTroll(MYTHIC_GIRL.girl_id, { ...rest, settings: { ...MYTHIC_SETTINGS, ...rest.settings } });
}

function showRaid({ target, ...rest }: Situation) {
    sessionStorage.setItem(PREFIX + "Temp_loveRaids", JSON.stringify([{ ...RAID, ...target }]));
    showTroll(RAID.id_girl, { ...rest, settings: { ...RAID_SETTINGS, ...rest.settings } });
}

/** What the fight buys: energy, amount, price, and whether the game was kept from asking. */
function fight(): unknown[] {
    const recharges: unknown[] = [];
    hero().recharge = (_button: unknown, ...args: unknown[]) => recharges.push([...args, hero().infos.hc_confirm]);
    // Without a purchase it may go on to a fight that waits for the server.
    void troll.takeFightStep();
    return recharges;
}

const bought = (amount: number, price: number) => [["fight", amount, price, true]];

describe("Buying fights", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        setTimers({});
        sessionStorage.setItem(PREFIX + "Temp_autoLoop", "true");
        _resetTrollIdleCacheForTests();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("leaves the game's own confirmation as it was", () => {
        showEventGirl({});
        expect(fight()).toHaveLength(1);
        expect(hero().infos.hc_confirm).toBe(false);
    });

    describe.each([
        { kind: "an event girl", show: showEventGirl, amountSetting: "autoBuyTrollNumber", buySwitch: "buyCombat", eventSwitch: "plusEvent",
            x50: { ...X50, useX50FightsAllowNormalEvent: "true" }, shards: "shards" },
        { kind: "a mythic girl", show: showMythicGirl, amountSetting: "autoBuyMythicTrollNumber", buySwitch: "buyMythicCombat",
            eventSwitch: "plusEventMythic", x50: X50, shards: "shards" },
        { kind: "a raid girl", show: showRaid, amountSetting: "autoBuyLoveRaidTrollNumber", buySwitch: "buyLoveRaidCombat",
            eventSwitch: "plusLoveRaid", x50: X50, shards: "girl_shards" },
    ])("for $kind", ({ show, amountSetting, buySwitch, eventSwitch, x50, shards }) => {
        it.each<{ title: string, situation: Situation, expected: unknown[] }>([
            { title: "buys 20", situation: {}, expected: bought(20, 240) },
            { title: "buys as many as the player set", situation: { settings: { [amountSetting]: "30" } }, expected: bought(30, 360) },
            { title: "buys 20 when the amount is empty", situation: { settings: { [amountSetting]: "" } }, expected: bought(20, 240) },
            { title: "buys 200 at most", situation: { settings: { [amountSetting]: "500" } }, expected: bought(200, 2400) },
            { title: "buys 50 for x50 fights", situation: { settings: x50 }, expected: bought(50, 600) },
            { title: "buys more than 50 for x50 fights when the player set more", situation: { settings: { ...x50, [amountSetting]: "60" } },
                expected: bought(60, 720) },
            { title: "buys 50 when just enough shards are missing", situation: { settings: x50, target: { [shards]: 50 } }, expected: bought(50, 600) },
            { title: "buys 20 when too few shards are missing for x50", situation: { settings: x50, target: { [shards]: 51 } },
                expected: bought(20, 240) },
            { title: "buys 50 whatever is missing when that number is empty",
                situation: { settings: { ...x50, minShardsX50: "" }, target: { [shards]: 99 } }, expected: bought(50, 600) },
            { title: "buys 20 when the kobans are too few for 50", situation: { settings: x50, kobans: 599 }, expected: bought(20, 240) },
            { title: "goes down to exactly the reserve", situation: { settings: { kobanBank: "1000" }, kobans: 1240 }, expected: bought(20, 240) },
            { title: "keeps the reserve", situation: { settings: { kobanBank: "1000" }, kobans: 1239 }, expected: [] },
            { title: "buys nothing while there is energy", situation: { energy: 1 }, expected: [] },
            { title: "buys nothing for a girl already won", situation: { target: { [shards]: 100 } }, expected: [] },
            { title: "buys nothing while buying is off", situation: { settings: { [buySwitch]: "false" } }, expected: [] },
            { title: "buys nothing while she is not fought for", situation: { settings: { [eventSwitch]: "false" } }, expected: [] },
            { title: "buys nothing while no kobans may be spent", situation: { settings: { spendKobans0: "false" } }, expected: [] },
        ])("$title", ({ situation, expected }) => {
            show(situation);
            expect(fight()).toEqual(expected);
        });

        it("is a reason to start the fight without energy", () => {
            const canStart = () => {
                _resetTrollIdleCacheForTests();
                return pipeline.find((block) => block.name === "handleTrollBattle")!.precondition({
                    busy: false, lastActionPerformed: "none", currentPower: 0, canCollectCompetitionActive: true,
                    eventIDs: [], bossBangEventIDs: [], currentPage: "home",
                });
            };
            show({});
            expect(canStart()).toBe(true);

            hero().currencies = { hard_currency: 239 };
            expect(canStart()).toBe(false);
        });
    });

    describe.each([
        { kind: "an event girl", show: showEventGirl, hoursSetting: "buyCombTimer" },
        { kind: "a mythic girl", show: showMythicGirl, hoursSetting: "buyMythicCombTimer" },
    ])("only in the last hours of the event of $kind", ({ show, hoursSetting }) => {
        it.each([
            { title: "buys when exactly that much is left", hours: "2", secondsLeft: 2 * HOUR, expected: bought(20, 240) },
            { title: "waits before that", hours: "2", secondsLeft: 2 * HOUR + 1, expected: [] },
            { title: "buys at any time for 0", hours: "0", secondsLeft: 100 * HOUR, expected: bought(20, 240) },
            { title: "buys at any time when the hours are empty", hours: "", secondsLeft: 100 * HOUR, expected: bought(20, 240) },
            { title: "buys nothing once it is over", hours: "0", secondsLeft: 0, expected: [] },
        ])("$title", ({ hours, secondsLeft, expected }) => {
            show({ settings: { [hoursSetting]: hours }, secondsLeft });
            expect(fight()).toEqual(expected);
        });
    });

    it("buys 20 for a girl of a regular event while x50 is only for mythic ones", () => {
        showEventGirl({ settings: { ...X50, useX50FightsAllowNormalEvent: "false" } });
        expect(fight()).toEqual(bought(20, 240));
    });

    it("buys nothing for a raid that is over", () => {
        showRaid({ target: { seconds_until_event_end: 0 } });
        expect(fight()).toEqual([]);
    });
});
