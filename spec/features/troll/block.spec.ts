import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// When the block of the troll fights starts, and what it leaves behind while it
// does not. Asked through the pipeline. The fight itself is in fight.spec.ts,
// fights to buy as a reason to start in spec/mechanics/fightPurchase.spec.ts.

const PREFIX = "HHAuto_";
const HOUR = 3_600_000;
const TROLL = 3;

/** Later in every test, because the block keeps an idle answer for a while. */
let now = new Date("2026-12-26T12:00:00Z").getTime();

const setSettings = (settings: Record<string, string>) =>
    Object.entries(settings).forEach(([name, value]) => MockHelper.mockSetting(name, value));
const readSetting = (name: string) => localStorage.getItem(`${PREFIX}Setting_${name}`);
const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`${PREFIX}Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => sessionStorage.getItem(`${PREFIX}Temp_${name}`);

function loadBlock() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    const { registerEventKinds } = require("../../../src/app/eventKinds") as typeof import("../../../src/app/eventKinds");
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { setTimers } = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    registerEventKinds();
    return { ...pipeline.find(({ name }) => name === "handleTrollBattle")!, setTimers };
}

/** Turns battles off, so that only the girl is a reason to fight. */
function wantMythicGirl(changes: object = {}) {
    setSettings({ autoTrollBattle: "false", plusEventMythic: "true" });
    setTemp("eventMythicGirl", {
        girl_id: 22, troll_id: TROLL, shards: 0, is_mythic: true, event_id: "mythic_event_1", name: "Player_2", ...changes,
    });
}
function wantEventGirl(changes: object = {}) {
    setSettings({ autoTrollBattle: "false", plusEvent: "true" });
    setTemp("eventGirl", { girl_id: 11, troll_id: TROLL, shards: 0, is_mythic: false, event_id: "event_1", name: "Player_1", ...changes });
}
function storeRaid() {
    setSettings({ autoTrollBattle: "false" });
    setTemp("loveRaids", [{
        id_girl: 33, trollId: TROLL, girl_shards: 0, girl_to_win: true, girlGrade: 3, raid_module_type: "troll", seconds_until_event_end: 1000,
    }]);
}
function wantRaid() {
    storeRaid();
    setSettings({ plusLoveRaid: "true", autoLoveRaidSelectedIndex: "first" });
}
/** The key is older than the choice of stars. */
function wantStarRaid() {
    storeRaid();
    setSettings({ autoLoveRaidMythicOnly: "exact3" });
}

describe("The block of the troll fights", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let block: ReturnType<typeof loadBlock>;

    const makeContext = (energy: number, changes: Partial<AutoLoopContext> = {}): AutoLoopContext => {
        MockHelper.mockEnergiesFight(energy, 20);
        return {
            busy: false, lastActionPerformed: "none", canCollectCompetitionActive: true,
            currentPage: "home", ...changes,
        };
    };
    const runEvents = () => block.setTimers({ eventGoing: now + HOUR, eventMythicGoing: now + HOUR });
    const canStart = (energy: number, changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(energy, changes));

    beforeAll(() => { block = loadBlock(); });

    beforeEach(() => {
        now += 60_000;
        jest.useFakeTimers();
        jest.setSystemTime(now);
        localStorage.clear();
        sessionStorage.clear();
        document.body.innerHTML = "";
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home", `<input type="checkbox" id="autoTrollBattle" checked>`);
        MockHelper.mockGameGlobals({
            heroLevel: 500,
            settings: {
                spendKobans0: "true", kobanBank: "0", autoTrollBattle: "true", autoTrollSelectedIndex: String(TROLL),
                autoTrollThreshold: "10",
            },
        });
        Object.assign(unsafeWindow.shared!.Hero!.infos, { questing: { id_world: 5, choices_adventure: 0 } });
        Object.entries({ autoLoop: "true", battlePowerRequired: "0", questRequirement: "none" })
            .forEach(([name, value]) => setTemp(name, value));
        runEvents();
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("starts for troll battles", () => {
        it.each<{ title: string, energy: number, settings?: Record<string, string>, temps?: Record<string, unknown>, expected: boolean }>([
            { title: "above the energy to keep", energy: 11, expected: true },
            { title: "not at the energy to keep", energy: 10, expected: false },
            { title: "at the energy for a run", energy: 15, settings: { autoTrollRunThreshold: "15" }, expected: true },
            { title: "not below the energy for a run", energy: 14, settings: { autoTrollRunThreshold: "15" }, expected: false },
            { title: "for a run going on", energy: 11, settings: { autoTrollRunThreshold: "15" }, temps: { TrollHumanLikeRun: "true" }, expected: true },
            { title: "not for a run that is down to the energy to keep", energy: 10, settings: { autoTrollRunThreshold: "15" },
                temps: { TrollHumanLikeRun: "true" }, expected: false },
            { title: "not with less than a fight was missing", energy: 4, settings: { autoTrollThreshold: "0" }, temps: { battlePowerRequired: "5" }, expected: false },
            { title: "with as much as a fight was missing", energy: 5, settings: { autoTrollThreshold: "0" }, temps: { battlePowerRequired: "5" }, expected: true },
            { title: "with the last energy when the quest needs a battle", energy: 1, temps: { autoTrollBattleSaveQuest: "true" }, expected: true },
            { title: "not without energy when the quest needs a battle", energy: 0, temps: { autoTrollBattleSaveQuest: "true" }, expected: false },
            { title: "with the last energy when it is to be spent before the rest", energy: 1,
                temps: { battlePowerRequired: "5", paranoiaSpendings: { dataType: "Map", value: [["fight", 1]] } }, expected: true },
            { title: "not while they are off", energy: 20, settings: { autoTrollBattle: "false", plusEvent: "true" }, expected: false },
        ])("$title", ({ energy, settings = {}, temps = {}, expected }) => {
            setSettings(settings);
            Object.entries(temps).forEach(([name, value]) => setTemp(name, value));
            expect(canStart(energy)).toBe(expected);
        });
    });

    describe("starts for a girl while troll battles are off", () => {
        it.each<{ title: string, want: () => void, energy: number, settings?: Record<string, string>, expected: boolean }>([
            { title: "for a mythic one with the last energy", want: wantMythicGirl, energy: 1, expected: true },
            { title: "not for a mythic one while the event is not played", want: wantMythicGirl, energy: 20,
                settings: { plusEventMythic: "false", plusEvent: "true" }, expected: false },
            { title: "for an event girl above the energy to keep", want: wantEventGirl, energy: 11, expected: true },
            { title: "not for an event girl at the energy to keep", want: wantEventGirl, energy: 10, expected: false },
            { title: "not for a mythic one in the place of the event girl", want: () => wantEventGirl({ is_mythic: true }), energy: 20, expected: false },
            { title: "for a raid girl above the energy to keep", want: wantRaid, energy: 11, expected: true },
            { title: "not for a raid girl at the energy to keep", want: wantRaid, energy: 10, expected: false },
            { title: "for a raid girl with the last energy when raids may use it", want: wantRaid, energy: 1,
                settings: { autoTrollLoveRaidByPassThreshold: "true" }, expected: true },
            { title: "for a girl with the wanted stars above the energy to keep", want: wantStarRaid, energy: 11, expected: true },
            { title: "not for a girl with the wanted stars at the energy to keep", want: wantStarRaid, energy: 10, expected: false },
            { title: "for a girl with the wanted stars with the last energy when raids may use it", want: wantStarRaid, energy: 1,
                settings: { autoTrollLoveRaidByPassThreshold: "true" }, expected: true },
        ])("$title", ({ want, energy, settings = {}, expected }) => {
            want();
            setSettings(settings);
            expect(canStart(energy)).toBe(expected);
        });
    });

    describe("leaves the turn to the others and stores nothing", () => {
        it.each<{ title: string, changes?: Partial<AutoLoopContext>, prepare?: () => void }>([
            // Their rewards are read first, else a girl won there stays wanted for ever (#1740).
            ...["league-battle", "troll-battle", "season-battle", "pvp-arena", "penta-drill-battle", "pantheon-battle", "labyrinth-battle"]
                .map((currentPage) => ({ title: `on the page ${currentPage}`, changes: { currentPage } })),
            { title: "while something else is going on", changes: { lastActionPerformed: "league" } },
            { title: "while the script is busy", changes: { busy: true } },
            { title: "while it waits for a contest", changes: { canCollectCompetitionActive: false } },
            { title: "while the loop is held", prepare: () => setTemp("autoLoop", "false") },
            { title: "before the player has a world", prepare: () => {
                Object.assign(unsafeWindow.shared!.Hero!.infos, { questing: { id_world: 0, choices_adventure: 0 } });
            } },
            { title: "with every reason to fight switched off", prepare: () => setSettings({ autoTrollBattle: "false" }) },
        ])("$title", ({ changes, prepare }) => {
            setTemp("TrollHumanLikeRun", "true");
            prepare?.();
            expect(canStart(20, changes)).toBe(false);
            expect(canStart(0, changes)).toBe(false);
            expect([readTemp("trollWaitForEnergy"), readTemp("TrollHumanLikeRun")]).toEqual([null, "true"]);
        });

        it.each(["troll", "quest"])("but goes on after its own step and that of the quest: %s", (lastActionPerformed) => {
            expect(canStart(20, { lastActionPerformed })).toBe(true);
        });
    });

    describe("while there is no fight", () => {
        // The mark keeps the script from going to the event page on every tick (#1700).
        it.each([
            { title: "troll battles", want: () => {} },
            { title: "a mythic girl", want: wantMythicGirl },
            { title: "an event girl", want: wantEventGirl },
            { title: "a raid girl", want: wantRaid },
            // The stars are independent of the switch for the chosen raid.
            { title: "a girl with the wanted stars", want: wantStarRaid },
        ])("marks that only the energy is missing for $title", ({ want }) => {
            want();
            expect(canStart(0)).toBe(false);
            expect(readTemp("trollWaitForEnergy")).toBe("true");
        });

        it.each([
            { title: "the energy is only kept", energy: 5, prepare: () => {} },
            { title: "every reason to fight is switched off", energy: 0, prepare: () => setSettings({ autoTrollBattle: "false" }) },
            { title: "there is no girl", energy: 0, prepare: () => setSettings({ autoTrollBattle: "false", plusEventMythic: "true" }) },
            { title: "the raid is not fought", energy: 0, prepare: () => {
                wantRaid();
                setSettings({ plusLoveRaid: "false", plusEvent: "true" });
            } },
        ])("takes the mark away when $title", ({ energy, prepare }) => {
            setTemp("trollWaitForEnergy", "true");
            prepare();
            expect(canStart(energy)).toBe(false);
            expect(readTemp("trollWaitForEnergy")).toBe("false");
        });

        it("says once why it buys no fights (#1962)", async () => {
            // The log is written by a timer, and the tests before have dropped theirs.
            block = loadBlock();
            runEvents();
            wantMythicGirl();
            setSettings({ buyMythicCombat: "true", buyMythicCombTimer: "16", autoBuyMythicTrollNumber: "20" });
            unsafeWindow.hh_prices = { fight_cost_per_minute: 0.4 };
            const hero = unsafeWindow.shared!.Hero as unknown as Record<string, unknown>;
            hero.currencies = { hard_currency: 0 };
            const context = makeContext(0);
            Object.assign(unsafeWindow.shared!.Hero!.energies.fight, { seconds_per_point: 1800 });

            expect(block.precondition(context)).toBe(false);
            jest.setSystemTime(now + 5000);
            expect(block.precondition(context)).toBe(false);

            await jest.advanceTimersByTimeAsync(1000);
            // 20 fights of half an hour at 0.4 kobans a minute.
            expect(Object.values({ ...sessionStorage }).join("\n").match(/Unable to recharge up to 20 for 240 kobans/g)).toHaveLength(1);
        });

        it("ends a run", () => {
            setTemp("TrollHumanLikeRun", "true");
            expect(canStart(10)).toBe(false);
            expect(readTemp("TrollHumanLikeRun")).toBe("false");
        });

        it("asks again after four seconds", () => {
            expect(canStart(5)).toBe(false);
            jest.setSystemTime(now + 3999);
            expect(canStart(20)).toBe(false);
            jest.setSystemTime(now + 4000);
            expect(canStart(20)).toBe(true);
        });
    });

    describe("takes a step", () => {
        const takeStep = async (energy: number) => {
            const context = makeContext(energy);
            const result = await block.steps[0].fn(context);
            // The script goes to the page of the troll with the loop held.
            return { ok: result.ok, isBusy: context.busy, isGoingToTroll: readTemp("autoLoop") === "false" };
        };
        const readMarks = () => [readTemp("trollWaitForEnergy"), readTemp("battlePowerRequired")];
        const readSwitch = () => [readSetting("autoTrollBattle"), document.querySelector<HTMLInputElement>("#autoTrollBattle")!.checked];

        // A navigation can be scheduled once per page load.
        beforeEach(() => {
            block = loadBlock();
            runEvents();
        });

        it("to the fight and forgets what was missing", async () => {
            setTemp("trollWaitForEnergy", "true");
            setTemp("battlePowerRequired", "1");
            expect(await takeStep(11)).toEqual({ ok: true, isBusy: true, isGoingToTroll: true });
            expect(readMarks()).toEqual(["false", "0"]);
        });

        // The block goes on without asking whether it can start.
        it("to nothing when the energy is gone", async () => {
            expect(await takeStep(0)).toEqual({ ok: true, isBusy: false, isGoingToTroll: false });
            expect(readTemp("trollWaitForEnergy")).toBe("true");
        });

        it("that switches troll battles off while the quest saves energy", async () => {
            setSettings({ autoQuest: "true" });
            setTemp("questRequirement", "P5");
            expect(await takeStep(11)).toEqual({ ok: true, isBusy: false, isGoingToTroll: false });
            expect(readSwitch()).toEqual(["false", false]);
        });

        it("to the fight for a girl even while the quest saves energy", async () => {
            wantMythicGirl();
            setSettings({ autoQuest: "true" });
            setTemp("questRequirement", "P5");
            setTemp("eventsList", { mythic_event_1: {
                id: "mythic_event_1", type: "mythic", isCompleted: false, seconds_before_end: now + HOUR, next_refresh: now + HOUR,
            } });
            expect(await takeStep(11)).toEqual({ ok: true, isBusy: true, isGoingToTroll: true });
        });

        it("to the fight when the quest is not played", async () => {
            setTemp("questRequirement", "P5");
            expect(await takeStep(11)).toEqual({ ok: true, isBusy: true, isGoingToTroll: true });
            expect(readSwitch()).toEqual(["true", true]);
        });
    });
});
