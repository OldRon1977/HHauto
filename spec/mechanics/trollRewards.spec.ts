import { MockHelper } from "../testHelpers/MockHelpers";

// What happens after a troll fight for a girl, through its callers: the battle
// page and the x10 fight on the pre-battle page.

const PREFIX = "HHAuto_";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const HOUR = 3_600_000;
const TROLL = 4;

const HOME = "/home.html";
const TROLL_PAGE = `/troll-pre-battle.html?id_opponent=${TROLL}`;
const RAID_PAGE = "/love-raids.html";
const eventPage = (id: string) => `/event.html?tab=${id}`;

const setTemp = (name: string, value: unknown) =>
    sessionStorage.setItem(`${PREFIX}Temp_${name}`, typeof value === "string" ? value : JSON.stringify(value));
const readTemp = (name: string) => JSON.parse(sessionStorage.getItem(`${PREFIX}Temp_${name}`) ?? "null");

const makeGirl = (girl_id: number, changes: object = {}) => ({
    girl_id, event_id: "event_1", name: `Player_${girl_id}`, shards: 74, is_mythic: false, troll_id: TROLL, ...changes,
});
const makeRaid = (id_girl: number, changes: object = {}) => ({
    id_girl, trollId: TROLL, girl_shards: 40, girl_to_win: true, girlGrade: 3, raid_module_type: "troll",
    seconds_until_event_end: 1000, ...changes,
});
const makeEntry = (id: string, isMythic: boolean, nextRefreshMs: number) => ({
    id, type: isMythic ? "mythic" : "event", isMythic, isCompleted: false,
    seconds_before_end: NOW + 24 * HOUR, next_refresh: NOW + nextRefreshMs,
});

const EVENT_GIRL = makeGirl(1);
const MYTHIC_GIRL = makeGirl(2, { event_id: "mythic_event_1", is_mythic: true });

// A page navigation can be scheduled once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { registerEventKinds } = require("../../src/app/eventKinds") as typeof import("../../src/app/eventKinds");
    const { leaveBattlePage } = require("../../src/app/battlePages") as typeof import("../../src/app/battlePages");
    const { troll } = require("../../src/features/troll/feature") as typeof import("../../src/features/troll/feature");
    const { listenToGameAnswers } = require("../../src/mechanics/gameAnswers") as typeof import("../../src/mechanics/gameAnswers");
    const { isPostInFlight } = require("../../src/game/ajaxTracker") as typeof import("../../src/game/ajaxTracker");
    const { takeTrollRewards } = require("../../src/mechanics/trollRewards") as typeof import("../../src/mechanics/trollRewards");
    registerEventKinds();
    return {
        /** What ten fights at once do right after the click. */
        takeRewards: takeTrollRewards,
        leaveBattle: () => leaveBattlePage("troll-battle"),
        fight: troll.takeFightStep,
        listen: listenToGameAnswers,
        isPostInFlight,
    };
}

interface Drop { girlId: number; had: number; text: string }

const SKIP_BUTTON = `<div class="new-battle-buttons-container"><div class="new-battle-buttons-container">
    <button id="new-battle-skip-btn" class="blue_text_button" style="display: none"></button></div></div>`;

const renderPopup = (drops: Drop[], display: string) => `
    <div id="rewards_popup" style="display: ${display}"><div id="reward_holder">
        ${drops.length === 0 ? "" : `<div class="shards_wrapper">${drops.map(({ girlId, had, text }) => `
            <div class="slot_girl_shards"><img src="https://host/pictures/girls/${girlId}/ico.png">
                <div class="shards" shards="${had}">${text}</div></div>`).join("")}</div>`}
    </div></div>`;

/** The battle page; `picture` is the first one on it. */
function showBattle(drops: Drop[], display = "block", picture = "backgrounds/1.jpg") {
    MockHelper.mockDomain("www.hentaiheroes.com", "troll-battle.html", `id_opponent=${TROLL}`);
    MockHelper.mockPage("troll-battle",
        `<div id="contains_all"><div id="new_battle"><img src="https://host/pictures/${picture}">${SKIP_BUTTON}${renderPopup(drops, display)}</div></div>`);
}

/** The address the script went to; null while it stays. */
async function readTarget(afterMs = 2000): Promise<string | null> {
    await jest.advanceTimersByTimeAsync(afterMs);
    return /GotoPage : (\S+) in/.exec(Object.values({ ...sessionStorage }).join("\n"))?.[1] ?? null;
}

describe("After a troll fight", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        setTemp("autoLoop", "true");
        MockHelper.mockGameGlobals({ heroLevel: 500, settings: { plusEvent: "true", plusEventMythic: "true" } });
        unsafeWindow.shared!.Hero!.infos.questing = { id_world: 6, choices_adventure: 0 };
        setTemp("eventsList", {
            event_1: makeEntry("event_1", false, HOUR), mythic_event_1: makeEntry("mythic_event_1", true, HOUR),
        });
        setTemp("eventsGirlz", [MYTHIC_GIRL, EVENT_GIRL]);
        setTemp("eventGirl", EVENT_GIRL);
        setTemp("eventMythicGirl", MYTHIC_GIRL);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        $(document).off("ajaxComplete");
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("the shards won", () => {
        it.each([
            { title: "are added to the event girl", drop: { girlId: 1, had: 74, text: "+3" }, event: 77, mythic: 74 },
            { title: "are added to the mythic girl", drop: { girlId: 2, had: 74, text: "+3" }, event: 74, mythic: 77 },
            { title: "count as one when the number cannot be read", drop: { girlId: 1, had: 74, text: "?" }, event: 75, mythic: 74 },
            { title: "stop at 100", drop: { girlId: 1, had: 98, text: "+3" }, event: 100, mythic: 74 },
            { title: "change nothing for another girl", drop: { girlId: 9, had: 10, text: "+3" }, event: 74, mythic: 74 },
        ])("$title", ({ drop, event, mythic }) => {
            showBattle([drop]);
            loadPage().leaveBattle();

            expect(readTemp("eventGirl").shards).toBe(event);
            expect(readTemp("eventMythicGirl").shards).toBe(mythic);
            expect(readTemp("eventsGirlz").map((girl: { shards: number }) => girl.shards)).toEqual([mythic, event]);
        });

        it("are read in the reward only, not beside it", () => {
            showBattle([{ girlId: 9, had: 10, text: "+3" }], "block", "girls/1/ico.png");
            loadPage().leaveBattle();

            expect(readTemp("eventGirl").shards).toBe(74);
        });

        it("are added for every girl that dropped", () => {
            setTemp("loveRaids", [makeRaid(3), makeRaid(4)]);
            showBattle([{ girlId: 1, had: 74, text: "+3" }, { girlId: 2, had: 74, text: "+5" }, { girlId: 3, had: 40, text: "+7" }]);
            loadPage().leaveBattle();

            expect([readTemp("eventGirl").shards, readTemp("eventMythicGirl").shards]).toEqual([77, 79]);
            expect(readTemp("loveRaids")).toEqual([makeRaid(3, { girl_shards: 47 }), makeRaid(4)]);
        });
    });

    describe("the script goes", () => {
        const WON = { girlId: 1, had: 98, text: "+3" };
        const DROP = { girlId: 1, had: 74, text: "+3" };
        interface Case { title: string; drops: Drop[]; due?: string[]; raids?: object[]; target: string }
        it.each<Case>([
            { title: "back to the troll without a girl in the reward", drops: [], target: TROLL_PAGE },
            { title: "back to the troll while she is not won", drops: [DROP], target: TROLL_PAGE },
            { title: "to the event of the girl once she is won", drops: [WON], target: eventPage("event_1") },
            { title: "to the event of the mythic girl once she is won", drops: [{ ...WON, girlId: 2 }], target: eventPage("mythic_event_1") },
            { title: "to the event of the girl won before one that is due", drops: [WON], due: ["mythic_event_1"], target: eventPage("event_1") },
            { title: "to an event that is due", drops: [DROP], due: ["event_1"], target: eventPage("event_1") },
            { title: "to the mythic event first when both are due", drops: [DROP], due: ["event_1", "mythic_event_1"],
                target: eventPage("mythic_event_1") },
            { title: "to the raids once the raid girl is won", drops: [{ ...WON, girlId: 3 }], raids: [makeRaid(3)], target: RAID_PAGE },
            { title: "back to the troll while the raid girl is not won", drops: [{ girlId: 3, had: 40, text: "+3" }], raids: [makeRaid(3)],
                target: TROLL_PAGE },
        ])("$title", async ({ drops, due = [], raids = [], target }) => {
            setTemp("eventsList", {
                event_1: makeEntry("event_1", false, due.includes("event_1") ? -1 : HOUR),
                mythic_event_1: makeEntry("mythic_event_1", true, due.includes("mythic_event_1") ? -1 : HOUR),
            });
            setTemp("loveRaids", raids);
            showBattle(drops);
            loadPage().leaveBattle();

            expect(await readTarget()).toBe(target);
        });

        it.each([
            { title: "back to the troll while the raid girl is not won", drop: { girlId: 3, had: 40, text: "+3" }, target: TROLL_PAGE },
            { title: "to the raids once the raid girl is won", drop: { ...WON, girlId: 3 }, target: RAID_PAGE },
        ])("$title, without any event girl", async ({ drop, target }) => {
            for (const name of ["eventsGirlz", "eventGirl", "eventMythicGirl"]) sessionStorage.removeItem(`${PREFIX}Temp_${name}`);
            setTemp("loveRaids", [makeRaid(3)]);
            showBattle([drop]);
            loadPage().takeRewards();

            expect(await readTarget()).toBe(target);
        });

        it("home after a minute when there are no event girls to compare with", async () => {
            sessionStorage.removeItem(`${PREFIX}Temp_eventsGirlz`);
            showBattle([DROP]);
            loadPage().leaveBattle();

            expect(await readTarget(59_000)).toBeNull();
            expect(await readTarget(3000)).toBe(HOME);
        });
    });

    describe("while the reward is not shown yet", () => {
        it("the script stays and stops its loop until it is", async () => {
            showBattle([{ girlId: 1, had: 74, text: "+3" }], "none");
            loadPage().leaveBattle();

            expect(await readTarget()).toBeNull();
            expect(readTemp("autoLoop")).toBe(false);
            expect(readTemp("eventGirl").shards).toBe(74);

            $("#rewards_popup").css("display", "block");
            expect(await readTarget()).toBe(TROLL_PAGE);
            expect(readTemp("eventGirl").shards).toBe(77);
        });

        it("goes home after a minute when it never is", async () => {
            showBattle([], "none");
            loadPage().leaveBattle();

            expect(await readTarget(59_000)).toBeNull();
            expect(await readTarget(3000)).toBe(HOME);
        });

        it("the fight is skipped about a second after the button shows", async () => {
            showBattle([], "none");
            const onSkip = jest.fn();
            $("#new-battle-skip-btn").on("click", onSkip);
            loadPage().leaveBattle();
            await jest.advanceTimersByTimeAsync(2000);
            expect(onSkip).not.toHaveBeenCalled();

            $("#new-battle-skip-btn").css("display", "block");
            await jest.advanceTimersByTimeAsync(700);
            expect(onSkip).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(600);
            expect(onSkip).toHaveBeenCalledTimes(1);
        });

        it("the fight is skipped once with two raids at the troll", async () => {
            for (const name of ["eventGirl", "eventMythicGirl"]) sessionStorage.removeItem(`${PREFIX}Temp_${name}`);
            setTemp("loveRaids", [makeRaid(3), makeRaid(4)]);
            showBattle([], "none");
            const onSkip = jest.fn();
            $("#new-battle-skip-btn").on("click", onSkip);
            loadPage().leaveBattle();

            $("#new-battle-skip-btn").css("display", "block");
            await jest.advanceTimersByTimeAsync(1300);
            expect(onSkip).toHaveBeenCalledTimes(1);
        });
    });

    describe("ten at once", () => {
        /** The game's answer to the fight. */
        const answer = () => $(document).trigger("ajaxComplete", [
            { responseText: JSON.stringify({ success: true, rewards: { data: { shards: [] } } }) },
            { data: "action=do_battles_trolls&number_of_battles=10" },
        ]);

        /** On the pre-battle page with enough energy for ten fights; `onFight` runs when the button is clicked. */
        function startTenFights(onFight: () => void) {
            MockHelper.mockGameGlobals({
                heroLevel: 500, energies: { fight: { amount: 20, max: 20 } },
                settings: {
                    spendKobans0: "true", useX10Fights: "true", useX10FightsAllowNormalEvent: "true", minShardsX10: "10",
                    autoTrollThreshold: "0", kobanBank: "0", autoTrollBattle: "true", autoTrollSelectedIndex: String(TROLL),
                },
            });
            Object.assign(unsafeWindow.shared!.Hero!, { currencies: { hard_currency: 0 } });
            Object.assign(unsafeWindow.shared!.Hero!.infos, { hc_confirm: false, questing: { id_world: 6, choices_adventure: 0 } });
            sessionStorage.removeItem(`${PREFIX}Temp_eventMythicGirl`);
            MockHelper.mockDomain("www.hentaiheroes.com", "troll-pre-battle.html", `id_opponent=${TROLL}`);
            MockHelper.mockPage("troll-pre-battle", `<div id="contains_all"><div id="pre-battle">
                <div class="oponnent-panel"><div class="opponent_rewards"><div class="rewards_list">
                    <div class="slot girl_ico" data-rewards='[{"id_girl":1}]'></div></div></div></div>
                <div class="battle-buttons">
                    <button class="autofight" data-battles="10" price="0"></button>
                    <button class="autofight" data-battles="50" price="0"></button></div>
                </div></div>`);
            $('[data-battles="10"]').on("click", onFight);
            const page = loadPage();
            page.listen();
            void page.fight();
            return page;
        }

        it("hold back the next request until the game has answered", async () => {
            const onFight = jest.fn();
            const page = startTenFights(onFight);
            await jest.advanceTimersByTimeAsync(5000);
            expect(onFight).toHaveBeenCalledTimes(1);
            expect(page.isPostInFlight()).toBe(true);

            answer();
            await jest.advanceTimersByTimeAsync(300);
            expect(page.isPostInFlight()).toBe(false);
        });

        it("hold it back no longer when the answer is there at once", async () => {
            const page = startTenFights(answer);
            await jest.advanceTimersByTimeAsync(300);
            expect(page.isPostInFlight()).toBe(false);
        });

        it("hold it back for ten seconds without an answer", async () => {
            const page = startTenFights(() => {});
            await jest.advanceTimersByTimeAsync(9900);
            expect(page.isPostInFlight()).toBe(true);
            await jest.advanceTimersByTimeAsync(500);
            expect(page.isPostInFlight()).toBe(false);
        });

        // The game adds the popup to the page once it has the answer; there is no skip button.
        it("wait for the reward on the page of the troll and store it", async () => {
            startTenFights(() => setTimeout(() => {
                answer();
                $("body").append(renderPopup([{ girlId: 1, had: 74, text: "x3" }], ""));
            }, 3000));

            expect(await readTarget(2900)).toBeNull();
            expect(readTemp("autoLoop")).toBe(false);
            expect(await readTarget()).toBe(TROLL_PAGE);
            expect(readTemp("eventGirl").shards).toBe(77);
        });

        it("go home after a minute without a reward", async () => {
            startTenFights(answer);

            expect(await readTarget(59_000)).toBeNull();
            expect(await readTarget(3000)).toBe(HOME);
        });
    });
});
