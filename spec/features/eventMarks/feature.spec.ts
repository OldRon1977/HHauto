import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { loadEventScript } from "../../testHelpers/EventScript";
import { MockHelper } from "../../testHelpers/MockHelpers";

// What the script draws on the event page and on the event widgets of the home
// page, through the page handler that calls it.

const PREFIX = "HHAuto_";
const EVENT_ID = "event_307";
const EVENTS = PREFIX + "Temp_eventsList";
const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();

// The home page is marked once per page load, so each test loads the script anew.
function loadScript() {
    jest.resetModules();
    require("../../../src/app/stateSetup");
    loadEventScript();
    const { handlePageSpecific } = require("../../../src/app/pageHandlers") as typeof import("../../../src/app/pageHandlers");
    return {
        handlePage: (page: string) =>
            handlePageSpecific({ currentPage: page, lastActionPerformed: "none" } as unknown as AutoLoopContext),
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`${PREFIX}Setting_${name}`, value);

describe("Marks for the events", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockHeroLevel(500);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        unsafeWindow.event_data = undefined;
        restoreLocation();
    });

    describe("on the event page", () => {
        interface Tile { id: number; isOwned?: boolean; isGirl?: boolean }

        /** The ids of the tiles clicked, in order. */
        let clicked: string[];

        function showEventTab(tiles: Tile[]) {
            MockHelper.mockDomain("www.hentaiheroes.com", "event.html", `tab=${EVENT_ID}`);
            MockHelper.mockPage("event", `<div id="contains_all"><div id="events">
                <div class="events-list"><a class="event-title active" href="/event.html?tab=${EVENT_ID}">Event Name</a></div>
                <div class="nc-panel"><div class="timer"><span rel="expires">2h 30m</span></div></div>
                <div class="scroll-area">${tiles.map(({ id, isOwned = false, isGirl = true }) => `<div class="nc-event-list-reward-container">
                    <div class="nc-event-list-reward ${isGirl ? "girl_ico" : ""} ${isOwned ? "already-owned" : ""}" data-select-girl-id="${id}"><i></i></div>
                </div>`).join("")}</div>
            </div></div>`);
            clicked = [];
            $(".nc-event-list-reward").on("click", function () { clicked.push(this.dataset.selectGirlId!); });
        }

        const atTroll = (id: number) => ({ name: "event_troll", anchor_source: { url: `/troll-pre-battle.html?id_opponent=${id}`, disabled: false } });
        const atChampion = (id: number) => ({ name: "event_champion_girl", anchor_source: { url: `/champions/${id}`, disabled: false } });
        const setGirls = (...girls: { id_girl: number; shards?: number; source?: object }[]) => {
            unsafeWindow.event_data = {
                girls: girls.map((girl) => ({ name: `Girl ${girl.id_girl}`, shards: 74, ...girl })),
            } as unknown as typeof unsafeWindow.event_data;
        };

        /** Tiles as shown: the id, with the mark in front of it. */
        const readTiles = () => $(".nc-event-list-reward").toArray().map((tile) => {
            const mark = tile.querySelector(".HHEventPriority");
            return `${mark ? mark.textContent + ":" : ""}${tile.dataset.selectGirlId}`;
        });

        beforeEach(() => {
            setSetting("plusEvent", "true");
            setSetting("eventTrollOrder", "5;4");
        });

        it("numbers the girls at trolls in the order of the fights and puts them first", async () => {
            showEventTab([{ id: 1 }, { id: 2 }, { id: 3 }]);
            setGirls({ id_girl: 2, source: atTroll(4) }, { id_girl: 3, source: atTroll(5) });

            await loadScript().handlePage("event");

            expect(readTiles()).toEqual(["1:3", "2:2", "1"]);
        });

        it("opens the girl fought for first by clicking her last", async () => {
            showEventTab([{ id: 1 }, { id: 2 }, { id: 3 }]);
            setGirls({ id_girl: 2, source: atTroll(4) }, { id_girl: 3, source: atTroll(5) });

            await loadScript().handlePage("event");

            expect(clicked).toEqual(["2", "3"]);
        });

        it("names the champion of a girl, behind the girls at trolls, without a click", async () => {
            showEventTab([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]);
            setGirls({ id_girl: 2, source: atChampion(6) }, { id_girl: 3, source: atChampion(2) }, { id_girl: 4, source: atTroll(4) });

            await loadScript().handlePage("event");

            expect(readTiles()).toEqual(["1:4", "C6:2", "C2:3", "1"]);
            expect(clicked).toEqual(["4"]);
        });

        it("marks the girls of the daily missions behind the others, with an explanation", async () => {
            showEventTab([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]);
            setGirls({ id_girl: 2, source: { name: "event_dm" } }, { id_girl: 3, source: { name: "event_dm" } }, { id_girl: 4, source: atChampion(6) });

            await loadScript().handlePage("event");

            // Each daily mission girl goes to the front, so the later one stands first.
            expect(readTiles()).toEqual(["C6:4", "DM:3", "DM:2", "1"]);
            expect($(".HHEventPriority[title]").toArray().map((mark) => mark.title)).toEqual([
                "Complete the Daily Missions of to get me!",
                "Complete the Daily Missions of to get me!",
            ]);
            expect(clicked).toEqual([]);
        });

        it("leaves won and other girls unmarked", async () => {
            showEventTab([{ id: 1 }, { id: 2 }, { id: 3 }]);
            setGirls({ id_girl: 1, shards: 100, source: { name: "event_dm" } }, { id_girl: 2, source: { name: "pachinko_event" } }, { id_girl: 3 });

            await loadScript().handlePage("event");

            expect(readTiles()).toEqual(["1", "2", "3"]);
        });

        it("keeps the number of a girl whose more important one has no tile", async () => {
            showEventTab([{ id: 1 }, { id: 2 }]);
            setGirls({ id_girl: 9, source: atTroll(5) }, { id_girl: 2, source: atTroll(4) });

            await loadScript().handlePage("event");

            expect(readTiles()).toEqual(["2:2", "1"]);
        });

        it("puts the mark in front of the picture, in a corner of the tile", async () => {
            showEventTab([{ id: 2 }]);
            setGirls({ id_girl: 2, source: atTroll(4) });

            await loadScript().handlePage("event");

            const tile = $(".nc-event-list-reward")[0];
            expect(tile.firstElementChild?.className).toBe("HHEventPriority");
            expect(tile.style.position).toBe("relative");
        });

        it("does not mark or click a second time", async () => {
            showEventTab([{ id: 1 }, { id: 2 }]);
            setGirls({ id_girl: 1, source: { name: "event_dm" } }, { id_girl: 2, source: atTroll(4) });
            const { handlePage } = loadScript();

            await handlePage("event");
            await handlePage("event");

            expect(readTiles()).toEqual(["1:2", "DM:1"]);
            expect($(".HHEventPriority")).toHaveLength(2);
            expect(clicked).toEqual(["2"]);
        });

        /** The first tiles are owned, the first ones are girls. */
        const makeTiles = (count: number, owned: number, girls: number): Tile[] =>
            Array.from({ length: count }, (_, i) => ({ id: 100 + i, isOwned: i < owned, isGirl: i < girls }));
        const countHidden = () => $(".nc-event-list-reward-container").toArray().filter((tile) => tile.style.display === "none").length;

        it.each([
            { title: "hides them", owned: 11, girls: 31, setting: "true", hidden: 11 },
            { title: "keeps ten", owned: 10, girls: 31, setting: "true", hidden: 0 },
            { title: "keeps them among thirty girls", owned: 11, girls: 30, setting: "true", hidden: 0 },
            { title: "keeps them with the switch off", owned: 11, girls: 31, setting: "false", hidden: 0 },
        ])("owned girls: $title", async ({ owned, girls, setting, hidden }) => {
            setSetting("hideOwnedGirls", setting);
            showEventTab(makeTiles(40, owned, girls));
            setGirls({ id_girl: 1 });

            await loadScript().handlePage("event");

            expect(countHidden()).toBe(hidden);
        });

        it("hides a girl won while the page is open", async () => {
            setSetting("hideOwnedGirls", "true");
            showEventTab(makeTiles(40, 11, 31));
            setGirls({ id_girl: 1 });
            const { handlePage } = loadScript();
            await handlePage("event");
            $(".nc-event-list-reward").last().addClass("already-owned");

            await handlePage("event");

            expect(countHidden()).toBe(12);
        });

        it.each([
            { plusEvent: "false", plusEventMythic: "false", mark: "", hidden: 0 },
            // The mythic switch alone: the regular event is not read, a daily mission girl is marked all the same.
            { plusEvent: "false", plusEventMythic: "true", mark: "DM", hidden: 11 },
        ])("needs one of the event switches: regular=$plusEvent, mythic=$plusEventMythic", async ({ plusEvent, plusEventMythic, mark, hidden }) => {
            setSetting("plusEvent", plusEvent);
            setSetting("plusEventMythic", plusEventMythic);
            setSetting("hideOwnedGirls", "true");
            showEventTab(makeTiles(40, 11, 31));
            setGirls({ id_girl: 139, source: { name: "event_dm" } });

            await loadScript().handlePage("event");

            expect($(".HHEventPriority").text()).toBe(mark);
            expect(countHidden()).toBe(hidden);
        });
    });

    describe("on the home page", () => {
        const makeWidget = (id: string) => `<a rel="event" href="/event.html?tab=${id}"><span>Name</span><div class="timer"><p>2h</p></div></a>`;

        function showHome(ids: string[]) {
            MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
            MockHelper.mockPage("home", `<div id="contains_all"><div id="homepage">
                <div class="event-widget">${ids.map(makeWidget).join("")}</div>
            </div></div>`);
        }

        const storeEvents = (completed: Record<string, boolean>) => sessionStorage.setItem(EVENTS, JSON.stringify(
            Object.fromEntries(Object.entries(completed).map(([id, isCompleted]) => [id, {
                id, type: "event", seconds_before_end: NOW + 86400000, next_refresh: NOW + 3600000, isCompleted,
            }]))));

        /** The events whose countdown carries the mark. */
        const readMarked = () => $(".event-widget a").toArray()
            .filter((widget) => widget.querySelector(".timer p img.eventCompleted")).map((widget) => widget.getAttribute("href"));

        async function runHome(handlePage: (page: string) => Promise<void>) {
            await handlePage("home");
            jest.advanceTimersByTime(500);
        }

        it("marks the completed events after half a second", async () => {
            showHome(["event_307", "event_308", "event_309"]);
            storeEvents({ event_307: true, event_308: false, event_310: true });
            const { handlePage } = loadScript();

            await handlePage("home");
            jest.advanceTimersByTime(499);
            expect(readMarked()).toEqual([]);

            jest.advanceTimersByTime(1);
            expect(readMarked()).toEqual(["/event.html?tab=event_307"]);
        });

        it("leaves an event alone whose id only contains the id of a completed one", async () => {
            showHome(["event_307", "event_30", "mythic_event_30"]);
            storeEvents({ event_30: true });

            await runHome(loadScript().handlePage);

            expect(readMarked()).toEqual(["/event.html?tab=event_30"]);
        });

        it("explains the mark", async () => {
            showHome(["event_307"]);
            storeEvents({ event_307: true });

            await runHome(loadScript().handlePage);

            expect($(".timer p .tooltipHH .tooltipHHtext").text()).toBe("Event completed");
            expect($(".timer p img.eventCompleted").attr("title")).toBe("Event completed");
        });

        it("does not mark an event a second time", async () => {
            showHome(["event_307"]);
            storeEvents({ event_307: true });
            const { handlePage } = loadScript();

            await runHome(handlePage);
            await runHome(handlePage);

            expect($("img.eventCompleted")).toHaveLength(1);
        });

        it("looks once per page load", async () => {
            showHome(["event_307"]);
            storeEvents({ event_307: false });
            const { handlePage } = loadScript();
            await runHome(handlePage);
            storeEvents({ event_307: true });

            await runHome(handlePage);

            expect(readMarked()).toEqual([]);
        });
    });
});
