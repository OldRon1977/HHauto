import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

// Reading the raid page through its callers: the block, the page handler and
// the status panel. What is done with the stored raids is in
// spec/mechanics/loveRaids.spec.ts.

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const TIMER = "nextLoveRaidTime";

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        canCollectCompetitionActive: true,
        currentPage: "love_raids",
        ...changes,
    };
}

// The page handler reads the raids once per page load, so each test loads the script anew.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/app/pipeline") as typeof import("../../../src/app/pipeline");
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    const { refreshInfoPanel } = require("../../../src/app/infoPanel") as typeof import("../../../src/app/infoPanel");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleLoveRaid")!;
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        run: async () => {
            const context = makeContext();
            const result = await block.steps[0].fn(context);
            return { isBusy: context.busy, isOk: result.ok };
        },
        runPageHandler: () => handlePageSpecific(makeContext()),
        /** The row of the status panel, null when there is none. */
        renderRow: () => {
            $("#pInfo").remove();
            $("body").append(`<div id="pInfo"></div>`);
            refreshInfoPanel();
            return $("#pInfo li").filter((_i, row) => $(row).text().startsWith("Love Raid"))[0] ?? null;
        },
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const readTemp = (name: string) => sessionStorage.getItem(`HHAuto_Temp_${name}`);
const storedRaids = () => JSON.parse(readTemp("loveRaids") ?? "null");
const readTarget = () => JSON.parse(readTemp("LastPageCalled") ?? "{}").page;

/** A raid as the page declares it: running, at troll 4, ends in 1000 s. */
const makeRaid = (id_girl: number, changes: object = {}) => ({
    id_raid: 100 + id_girl,
    id_girl: String(id_girl),
    status: "ongoing",
    raid_module_type: "troll",
    raid_module_pk: "4",
    event_name: "Raid",
    start_datetime: "2025-06-14 12:00:00",
    end_datetime: "2025-06-16 12:00:00",
    seconds_until_event_start: -500,
    seconds_until_event_end: 1000,
    event_duration_seconds: 1500,
    all_is_owned: false,
    tranche_data: { shards_left: 60 },
    girl_data: { name: `Girl ${id_girl}`, shards: 40, nb_grades: 3, rarity: "rare" },
    ...changes,
});
const makeUpcoming = (id_girl: number, secondsToStart: number) =>
    makeRaid(id_girl, { status: "upcoming", seconds_until_event_start: secondsToStart, seconds_until_event_end: secondsToStart + 1500 });

const CARD = `<div class="raid-card"><div class="shards" shards="40"></div></div>`;
const makeSkinCard = (skinShards: number) =>
    `<div class="raid-card multiple-girl"><div class="shards" shards="100"></div><div class="shards" skins-shard="${skinShards}"></div></div>`;

/** The raid page. It declares the list as a const, which the script can only read from the text. */
function showRaidPage(raids: object[], cards: string[] = raids.map(() => CARD)) {
    MockHelper.mockDomain("www.hentaiheroes.com", "love-raids.html");
    // The type keeps jsdom from running it.
    MockHelper.mockPage("love_raids", `<div class="love-raids-container height-for-ad">${cards.join("")}</div>
        <script type="text/x-not-run">const love_raids = ${JSON.stringify(raids)};</script>`);
}

describe("Love raids", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
        setSetting("plusLoveRaid", "true");
        setSetting("showInfo", "true");
        setSetting("waitforContest", "false");
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(500);
        // On the raid page the game's own module stands here.
        (unsafeWindow as unknown as Record<string, unknown>).love_raids = {};
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        delete (unsafeWindow as unknown as Record<string, unknown>).love_raids;
        restoreLocation();
    });

    describe("the block", () => {
        it.each([
            { title: "ready for the raid the player chose", choice: "true", stars: "off", expected: true },
            { title: "ready for the wanted stars alone", choice: "false", stars: "min3", expected: true },
            { title: "not ready with both off", choice: "false", stars: "off", expected: false },
        ])("is $title", ({ choice, stars, expected }) => {
            setSetting("plusLoveRaid", choice);
            setSetting("autoLoveRaidMythicOnly", stars);
            expect(loadPage().isReady()).toBe(expected);
        });

        it("waits for its timer and for the next contest", () => {
            const { isReady, setTimer } = loadPage();
            expect(isReady({ canCollectCompetitionActive: false })).toBe(false);
            setTimer(TIMER, 60);
            expect(isReady()).toBe(false);
            jest.setSystemTime(NOW + 61000);
            expect(isReady()).toBe(true);
        });

        it("goes to the raid page and reads nothing before", async () => {
            const { run, getTimer } = loadPage();

            expect(await run()).toEqual({ isBusy: true, isOk: true });

            expect(readTarget()).toBe("/love-raids.html");
            expect(storedRaids()).toBeNull();
            expect(getTimer(TIMER)).toBe(-1);
        });

        it("reads the raid page without keeping the loop busy, and loads it again the next time", async () => {
            showRaidPage([makeRaid(1)]);
            const { run } = loadPage();

            expect(await run()).toEqual({ isBusy: false, isOk: true });
            expect(storedRaids()).toHaveLength(1);
            expect(readTarget()).toBeUndefined();

            expect(await run()).toEqual({ isBusy: true, isOk: true });
            expect(readTarget()).toBe("/love-raids.html");
        });
    });

    describe("the next visit", () => {
        // The delay adds 10 s, the lower end of its range.
        it.each([
            { title: "follows the first end", raids: [makeRaid(1), makeRaid(2, { seconds_until_event_end: 700 })], seconds: 710 },
            { title: "follows the first start when that is earlier", raids: [makeRaid(1), makeUpcoming(2, 900), makeUpcoming(3, 400)], seconds: 410 },
            { title: "follows the first end when that is earlier", raids: [makeRaid(1), makeUpcoming(2, 5000)], seconds: 1010 },
            { title: "follows a start when nothing runs", raids: [makeUpcoming(2, 5000)], seconds: 5010 },
            { title: "leaves out raids with nothing to win",
                raids: [makeRaid(1), makeRaid(2, { seconds_until_event_end: 100, all_is_owned: true }), { ...makeUpcoming(3, 50), all_is_owned: true }], seconds: 1010 },
            { title: "is in an hour without raids", raids: [], seconds: 3600 },
            { title: "is in an hour when the end cannot be read", raids: [makeRaid(1, { seconds_until_event_end: undefined })], seconds: 3600 },
        ])("$title", async ({ raids, seconds }) => {
            showRaidPage(raids);
            const { run, getSecondsLeft } = loadPage();

            await run();

            expect(getSecondsLeft(TIMER)).toBe(seconds);
        });
    });

    describe("the stored raids", () => {
        const readRaids = async (raids: object[], cards?: string[]) => {
            showRaidPage(raids, cards);
            await loadPage().run();
            return storedRaids();
        };

        it("hold what the fights need, in the order of the page", async () => {
            const common = {
                girl_shards: 40,
                girl_to_win: true,
                girlGrade: 3,
                girlAwakenings: 0,
                isMythic: false,
                seconds_until_event_start: -500,
                event_duration_seconds: 1500,
                start_datetime: "2025-06-14 12:00:00",
                end_datetime: "2025-06-16 12:00:00",
                shards_left: 60,
            };
            expect(await readRaids([
                makeRaid(1),
                makeRaid(2, { raid_module_type: "champion", raid_module_pk: "6", seconds_until_event_end: 500 }),
                makeRaid(3, { raid_module_type: "season", raid_module_pk: "9" }),
            ])).toEqual([
                { ...common, id_girl: 1, event_name: "Girl 1 3★", raid_module_type: "troll", trollId: 4, seconds_until_event_end: 1000 },
                { ...common, id_girl: 2, event_name: "Girl 2 3★", raid_module_type: "champion", championId: 6, seconds_until_event_end: 500 },
                { ...common, id_girl: 3, event_name: "Girl 3 3★", raid_module_type: "season", seconds_until_event_end: 1000 },
            ]);
        });

        it("leave out what is not running, is won or is of an unknown kind", async () => {
            const raids = await readRaids([
                makeUpcoming(1, 900),
                makeRaid(2, { status: "finished" }),
                makeRaid(3, { all_is_owned: true }),
                makeRaid(4, { all_is_owned: 1 }),
                makeRaid(5, { raid_module_type: "labyrinth" }),
                makeRaid(6),
            ]);
            expect(raids.map((raid: { id_girl: number }) => raid.id_girl)).toEqual([6]);
        });

        it("leave out a raid that cannot be read and keep the others", async () => {
            const raids = await readRaids([makeRaid(1, { tranche_data: undefined }), makeRaid(2), makeRaid(3)], [CARD, CARD]);
            // Girl 3 has no card.
            expect(raids.map((raid: { id_girl: number }) => raid.id_girl)).toEqual([2]);
        });

        it.each([
            { title: "a legendary with 5", girl: { rarity: "legendary", nb_grades: 5 }, girlGrade: 5, isMythic: false, name: "Girl 1 5★" },
            { title: "a mythic with 6", girl: { rarity: "mythic", nb_grades: 6 }, girlGrade: 6, isMythic: true, name: "Girl 1 6★" },
            { title: "6 for a mythic without a number", girl: { rarity: "mythic", nb_grades: undefined }, girlGrade: 6, isMythic: true, name: "Girl 1 0★" },
            { title: "0 for another girl without a number", girl: { nb_grades: undefined }, girlGrade: 0, isMythic: false, name: "Girl 1 0★" },
            { title: "0 even with a number in her name", girl: { name: "Unit 7", nb_grades: undefined }, girlGrade: 0, isMythic: false, name: "Unit 7 0★" },
            { title: "3, and the name of the raid, for a girl without a name", girl: { name: "" }, girlGrade: 3, isMythic: false, name: "Raid 3★" },
        ])("count the stars: $title", async ({ girl, girlGrade, isMythic, name }) => {
            const raid = makeRaid(1);
            const [stored] = await readRaids([{ ...raid, girl_data: { ...raid.girl_data, ...girl } }]);
            expect(stored).toMatchObject({ girlGrade, isMythic, event_name: name });
        });

        it("have no girl to win once she has 100 shards", async () => {
            const [stored] = await readRaids([makeRaid(1, { girl_data: { name: "Girl 1", shards: 100, nb_grades: 3 } })]);
            expect(stored).toMatchObject({ girl_shards: 100, girl_to_win: false });
        });

        it("read the skin from the card of the raid, counting the cards of raids left out", async () => {
            const [open, won, single] = await readRaids(
                [makeUpcoming(1, 900), makeRaid(2), makeRaid(3, { all_is_owned: true }), makeRaid(4), makeRaid(5)],
                [makeSkinCard(1), makeSkinCard(32), makeSkinCard(2), makeSkinCard(33), CARD]);

            expect(open).toMatchObject({ id_girl: 2, skin_to_win: true, girl_skin_shards: 32 });
            expect(won).toMatchObject({ id_girl: 4, skin_to_win: false, girl_skin_shards: 33 });
            expect(single.id_girl).toBe(5);
            expect(single).not.toHaveProperty("skin_to_win");
        });
    });

    it.each([
        { title: "ends the wait for the season while its raid has shards", raid: {}, expected: 0 },
        { title: "not once they are gone", raid: { tranche_data: { shards_left: 0 } }, expected: 600 },
        { title: "not before it starts", raid: { status: "upcoming" }, expected: 600 },
        { title: "not for a raid at a troll", raid: { raid_module_type: "troll" }, expected: 600 },
    ])("$title", async ({ raid, expected }) => {
        showRaidPage([makeRaid(1, { raid_module_type: "season", ...raid })]);
        const { run, setTimer, getSecondsLeft } = loadPage();
        setTimer("nextSeasonTime", 600);

        await run();

        expect(getSecondsLeft("nextSeasonTime")).toBe(expected);
    });

    describe("the page handler", () => {
        it("reads the raids when a visit is due, with raids switched off too", async () => {
            setSetting("plusLoveRaid", "false");
            showRaidPage([makeRaid(1)]);
            const { runPageHandler, getSecondsLeft } = loadPage();

            await runPageHandler();

            expect(storedRaids()).toHaveLength(1);
            expect(getSecondsLeft(TIMER)).toBe(1010);
        });

        it("leaves them while the timer runs", async () => {
            showRaidPage([makeRaid(1)]);
            const { runPageHandler, setTimer } = loadPage();
            setTimer(TIMER, 60);

            await runPageHandler();

            expect(storedRaids()).toBeNull();
        });

        it("reads them once per page load, and the block loads the page again when a visit is due after that", async () => {
            showRaidPage([makeRaid(1)]);
            const { runPageHandler, run, isReady } = loadPage();
            await runPageHandler();
            sessionStorage.removeItem("HHAuto_Temp_loveRaids");
            // The raid has ended, but the page still has it as running for 1000 s.
            jest.setSystemTime(NOW + 1_011_000);

            await runPageHandler();
            expect(isReady()).toBe(true);
            expect(await run()).toEqual({ isBusy: true, isOk: true });

            expect(storedRaids()).toBeNull();
            expect(readTarget()).toBe("/love-raids.html");
        });

        it("does not read them again after the block has: a raid that has ended since would be stored as running", async () => {
            showRaidPage([makeRaid(1)]);
            const { runPageHandler, run } = loadPage();
            await run();
            sessionStorage.removeItem("HHAuto_Temp_loveRaids");
            jest.setSystemTime(NOW + 1_011_000);

            await runPageHandler();

            expect(storedRaids()).toBeNull();
        });

        it("gives the list the room kept for an ad, once per page load", async () => {
            showRaidPage([]);
            const { runPageHandler } = loadPage();
            const list = $(".love-raids-container");

            await runPageHandler();
            expect(list.hasClass("height-for-ad")).toBe(false);

            list.addClass("height-for-ad");
            await runPageHandler();
            expect(list.hasClass("height-for-ad")).toBe(true);
        });
    });

    describe("the row of the status panel", () => {
        it("shows the time to the next visit", () => {
            const { renderRow, setTimer } = loadPage();
            setTimer(TIMER, 3700);
            // 3600 + 60 + 40
            expect(renderRow()?.textContent).toBe("Love Raid01:01:40");
        });

        it("is missing while the choice is off, whatever stars are wanted", () => {
            setSetting("plusLoveRaid", "false");
            setSetting("autoLoveRaidMythicOnly", "min3");
            expect(loadPage().renderRow()).toBeNull();
        });
    });
});
