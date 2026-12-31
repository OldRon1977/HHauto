import { MockHelper } from "../testHelpers/MockHelpers";
import { readNavigation } from "../testHelpers/PipelineBlock";
import { storeSpendingPlan } from "../testHelpers/SpendingPlan";

// Noon of the player's own time zone: the schedule goes by the local hour.
const NOON = new Date(2025, 5, 15, 12).getTime();
const HOME = "/home.html in 300ms";
const PLAN = "paranoiaSpendings";

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setTemp = (name: string, value: string) => sessionStorage.setItem(`HHAuto_Temp_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const readPlan = () => (JSON.parse(readTemp(PLAN) ?? "null") as { value: [string, number][] } | null)?.value;

/** Loads the script anew: a navigation can be scheduled only once per page load. */
function loadPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { isBurstActive } = require("../../src/app/burst") as typeof import("../../src/app/burst");
    const { flipParanoia, forgetRestPlan } = require("../../src/app/paranoia") as typeof import("../../src/app/paranoia");
    const timers = require("../../src/core/timers/timers") as typeof import("../../src/core/timers/timers");
    return {
        /** What the loop does once the timer of the current burst or rest is over. */
        flip: () => flipParanoia(isBurstActive()),
        forgetPlan: forgetRestPlan,
        setTimer: timers.setTimer,
        /** Seconds until the next change; undefined while the timer is not set. */
        readWait: () => {
            const timer = timers.getTimer("paranoiaSwitch") as number;
            return timer === -1 ? undefined : (timer - Date.now()) / 1000;
        },
    };
}

/** 5 of 10 points, one more in 200 s and then every 600 s. */
function setEnergy(name: string, amount = 5) {
    Object.assign(unsafeWindow.shared!.Hero!.energies, {
        [name]: { amount, max_regen_amount: 10, next_refresh_ts: 200, seconds_per_point: 600 },
    });
}

describe("The change between burst and rest", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOON);
        // The lower end of every random time.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "/shop.html");
        MockHelper.mockPage("shop");
        MockHelper.mockGameGlobals({
            heroLevel: 500,
            settings: {
                master: "true",
                paranoia: "true",
                paranoiaSpendsBefore: "false",
                paranoiaSettings: "140-320/Night:1000-2000|Day:5000-6000/6:Night|24:Day",
            },
        });
        Object.assign(unsafeWindow.shared!.Hero!.infos, { questing: { id_world: 5, choices_adventure: 0 } });
        for (const name of ["challenge", "quest", "fight", "kiss", "worship"]) setEnergy(name);
        setTemp("autoLoop", "true");
        setTemp("burst", "true");
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("at the end of a rest", () => {
        beforeEach(() => setTemp("burst", "false"));

        it("starts a burst on the home page, with the loop stopped until that has loaded", () => {
            const { flip, readWait } = loadPage();
            flip();
            expect(readTemp("burst")).toBe("true");
            expect(readTemp("autoLoop")).toBe("false");
            expect(readTemp("pinfo")).toBe("Day burst");
            expect(readWait()).toBe(140);
            expect(readNavigation()).toBe(HOME);
        });

        it("lasts 320 s at most", () => {
            jest.spyOn(Math, "random").mockReturnValue(0.9999);
            const { flip, readWait } = loadPage();
            flip();
            expect(readWait()).toBe(320);
        });
    });

    describe("at the end of a burst", () => {
        it("rests on the home page", () => {
            setTemp("PopToStart", "[1]");
            setTemp("PopUnableToStart", "[\"2\"]");
            const { flip, readWait } = loadPage();
            flip();
            expect(readTemp("burst")).toBe("false");
            expect(readTemp("pinfo")).toBe("Day rest");
            expect(readWait()).toBe(5000);
            // The places of power are looked at anew after the rest.
            expect([readTemp("PopToStart"), readTemp("PopUnableToStart")]).toEqual([null, null]);
            expect(readNavigation()).toBe(HOME);
        });

        it.each([
            { hour: 0, status: "Night rest", seconds: 1000 },
            { hour: 5, status: "Night rest", seconds: 1000 },
            { hour: 6, status: "Day rest", seconds: 5000 },
            { hour: 23, status: "Day rest", seconds: 5000 },
        ])("takes the length for $hour o'clock from the schedule", ({ hour, status, seconds }) => {
            jest.setSystemTime(new Date(2025, 5, 15, hour).getTime());
            const { flip, readWait } = loadPage();
            flip();
            expect([readTemp("pinfo"), readWait()]).toEqual([status, seconds]);
        });
    });

    describe("spending energy before the rest", () => {
        beforeEach(() => setSetting("paranoiaSpendsBefore", "true"));

        it("plans first and remembers when the rest is to end", () => {
            const { flip, readWait } = loadPage();
            flip();
            expect(readPlan()).toEqual([]);
            expect(Number(readTemp("NextSwitch"))).toBe(NOON + 5_000_000);
            expect(readTemp("burst")).toBe("true");
            expect(readWait()).toBeUndefined();
            expect(readNavigation()).toBeNull();
        });

        it("rests until the remembered moment when nothing is planned", () => {
            const { flip, readWait } = loadPage();
            flip();
            jest.setSystemTime(NOON + 60_000);
            flip();
            expect(readTemp("burst")).toBe("false");
            expect(readWait()).toBe(4940);
            expect([readTemp(PLAN), readTemp("NextSwitch")]).toEqual([null, null]);
            expect(readNavigation()).toBe(HOME);
        });

        // 5000 s: the next point after 200 s, then (5000 - 200) / 600 = 8 in all.
        // 5 + 8 = 13 of 10, and one below the cap so that it goes on refilling: 4.
        it.each([
            { energy: "challenge", settings: { autoLeagues: "true" } },
            { energy: "quest", settings: { autoQuest: "true" } },
            { energy: "fight", settings: { autoTrollBattle: "true" } },
            { energy: "kiss", settings: { autoSeason: "true" } },
            { energy: "worship", settings: { autoPantheon: "true" } },
        ])("plans the $energy that would overflow", ({ energy, settings }) => {
            Object.entries(settings).forEach(([name, value]) => setSetting(name, value));
            loadPage().flip();
            expect(readPlan()).toEqual([[energy, 4]]);
        });

        it.each([
            { amount: 2, plan: [["kiss", 1]] },
            { amount: 1, plan: [] },
        ])("with $amount points plans $plan", ({ amount, plan }) => {
            setSetting("autoSeason", "true");
            setEnergy("kiss", amount);
            loadPage().flip();
            expect(readPlan()).toEqual(plan);
        });

        it.each([
            { title: "a blocked league", prepare: () => { setSetting("autoLeagues", "true"); setTemp("paranoiaLeagueBlocked", "true"); } },
            { title: "a blocked quest", prepare: () => { setSetting("autoQuest", "true"); setTemp("paranoiaQuestBlocked", "true"); } },
            { title: "a blocked pantheon", prepare: () => { setSetting("autoPantheon", "true"); setTemp("paranoiaPantheonBlocked", "true"); } },
            { title: "a season that only fights for girls", prepare: () => { setSetting("autoSeason", "true"); setSetting("autoSeasonIgnoreNoGirls", "girl"); } },
            { title: "a season that only fights for girls and skins", prepare: () => { setSetting("autoSeason", "true"); setSetting("autoSeasonIgnoreNoGirls", "girlAndSkin"); } },
            {
                title: "trolls before the first world",
                prepare: () => {
                    setSetting("autoTrollBattle", "true");
                    Object.assign(unsafeWindow.shared!.Hero!.infos, { questing: { id_world: 0, choices_adventure: 0 } });
                },
            },
        ])("plans nothing for $title", ({ prepare }) => {
            prepare();
            loadPage().flip();
            expect(readPlan()).toEqual([]);
        });

        it("waits while there is something left to spend", () => {
            storeSpendingPlan({ fight: 3 });
            const { flip, readWait } = loadPage();
            flip();
            expect(readTemp("burst")).toBe("true");
            expect(readPlan()).toEqual([["fight", 3]]);
            expect(readWait()).toBeUndefined();
            expect(readNavigation()).toBeNull();
        });

        it("rests once the last planned energy is blocked", () => {
            storeSpendingPlan({ challenge: 2 });
            setTemp("paranoiaLeagueBlocked", "true");
            loadPage().flip();
            expect([readTemp("burst"), readTemp(PLAN)]).toEqual(["false", null]);
            expect(readNavigation()).toBe(HOME);
        });

        it("drops a plan that was not spent in ten rounds", () => {
            storeSpendingPlan({ fight: 3 });
            setTemp("NextSwitch", String(NOON + 5_000_000));
            const { flip } = loadPage();
            for (let round = 1; round <= 10; round++) flip();
            expect(readPlan()).toEqual([["fight", 3]]);
            flip();
            expect([readTemp(PLAN), readTemp("NextSwitch")]).toEqual([null, null]);
            expect(readTemp("burst")).toBe("true");
        });

        it("counts the rounds anew once the plan is forgotten", () => {
            const { flip, forgetPlan } = loadPage();
            storeSpendingPlan({ fight: 3 });
            for (let round = 1; round <= 10; round++) flip();
            forgetPlan();
            storeSpendingPlan({ fight: 3 });
            for (let round = 1; round <= 10; round++) flip();
            expect(readPlan()).toEqual([["fight", 3]]);
        });

        it("rests without spending after ten dropped plans", () => {
            const { flip, readWait } = loadPage();
            const dropPlan = () => {
                storeSpendingPlan({ fight: 3 });
                for (let round = 1; round <= 11; round++) flip();
            };
            for (let plan = 1; plan <= 9; plan++) dropPlan();
            expect(readWait()).toBeUndefined();
            dropPlan();
            expect(readWait()).toBe(5000);
            expect([readTemp("burst"), readTemp("pinfo"), readTemp(PLAN)]).toEqual(["false", "Day rest", null]);
            expect(readNavigation()).toBe(HOME);
        });
    });

    describe("with a mythic event", () => {
        const storeMythicGirl = () => setTemp("eventMythicGirl", JSON.stringify({
            girl_id: 11, troll_id: 3, shards: 0, is_mythic: true, event_id: "mythic_event_1", name: "Player_1",
        }));

        beforeEach(() => setSetting("autoTrollMythicByPassParanoia", "true"));

        it.each([
            { title: "rests only until the next wave", bypass: "true", wave: 1200, seconds: 1200 },
            { title: "rests its time when the wave comes later", bypass: "true", wave: 7000, seconds: 5000 },
            { title: "rests its time when it is not to give way", bypass: "false", wave: 1200, seconds: 5000 },
        ])("$title", ({ bypass, wave, seconds }) => {
            setSetting("autoTrollMythicByPassParanoia", bypass);
            const { flip, setTimer, readWait } = loadPage();
            setTimer("eventMythicNextWave", wave);
            flip();
            expect([readTemp("burst"), readWait()]).toEqual(["false", seconds]);
        });

        it("goes on for a minute while there are fights", () => {
            storeMythicGirl();
            setEnergy("fight", 1);
            const { flip, readWait } = loadPage();
            flip();
            expect([readTemp("burst"), readTemp("pinfo"), readWait()]).toEqual(["true", null, 60]);
            expect(readNavigation()).toBeNull();
        });

        // 20 fights at 12 kobans: half an hour each at 0.4 a minute.
        it.each([
            { kobans: 240, title: "goes on for a minute when fights can be bought", expected: ["true", 60] },
            { kobans: 239, title: "rests when they cannot", expected: ["false", 5000] },
        ])("without fights $title", ({ kobans, expected }) => {
            storeMythicGirl();
            setEnergy("fight", 0);
            Object.entries({
                plusEventMythic: "true", buyMythicCombat: "true", buyMythicCombTimer: "16",
                autoBuyMythicTrollNumber: "20", spendKobans0: "true", kobanBank: "0",
            }).forEach(([name, value]) => setSetting(name, value));
            const hero = unsafeWindow.shared!.Hero!;
            Object.assign(hero.energies.fight, { seconds_per_point: 1800 });
            Object.assign(hero, { currencies: { hard_currency: kobans } });
            unsafeWindow.hh_prices = { fight_cost_per_minute: 0.4 };
            const { flip, setTimer, readWait } = loadPage();
            setTimer("eventMythicGoing", 3600);
            flip();
            expect([readTemp("burst"), readWait()]).toEqual(expected);
        });

        it("rests when the mythic event is not to be preferred", () => {
            setSetting("autoTrollMythicByPassParanoia", "false");
            storeMythicGirl();
            const { flip } = loadPage();
            flip();
            expect(readTemp("burst")).toBe("false");
        });
    });

    it("forgets the plan, the blocks and the moment of the change together", () => {
        // A block holds for one plan only: a feature blocked before this rest
        // is asked again before the next, and nothing else takes the block off.
        storeSpendingPlan({ quest: 10 });
        const blocks = ["paranoiaQuestBlocked", "paranoiaLeagueBlocked", "paranoiaPantheonBlocked"];
        for (const name of blocks) setTemp(name, "true");
        setTemp("NextSwitch", String(NOON + 1000));
        loadPage().forgetPlan();
        expect([PLAN, "NextSwitch", ...blocks].map(readTemp)).toEqual([null, null, null, null, null]);
    });
});
