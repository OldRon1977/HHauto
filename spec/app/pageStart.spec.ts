import { MockHelper } from "../testHelpers/MockHelpers";

const NOON = new Date(2025, 5, 15, 12).getTime();
const VERSION = "2.0.0";
const LAST_PAGE_KEY = "HHAuto_Temp_LastPageCalled";
const INTERVAL_KEY = "HHAuto_Temp_autoLoopTimeMili";
const MASTER_KEY = "HHAuto_Setting_master";
const AUTO_LOOP_KEY = "HHAuto_Temp_autoLoop";

const page = window as unknown as Record<string, unknown>;
const gm = GM as unknown as { info?: unknown };

const storeLastPage = (name: string, ageMs: number) =>
    sessionStorage.setItem(LAST_PAGE_KEY, JSON.stringify({ page: name, dateTime: NOON - ageMs }));
const readLastPage = () => JSON.parse(sessionStorage.getItem(LAST_PAGE_KEY) ?? "null") as unknown;
const setWorld = (world: number, choices = 0) => {
    unsafeWindow.shared!.Hero!.infos.questing = { id_world: world, choices_adventure: choices } as never;
};

/** Loads the script anew, as every page load does, with the block scheduler replaced. */
function startPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { getBlockScheduler } = require("../../src/app/schedulerSetup") as typeof import("../../src/app/schedulerSetup");
    const runBlocks = jest.spyOn(getBlockScheduler(), "tick").mockResolvedValue();
    // The entry point starts the script while it loads.
    require("../../src/index");
    return { runBlocks };
}

describe("the start on a page of the game", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const saved = { GM_info: page.GM_info, GM_addStyle: page.GM_addStyle, hh_nutaku: page.hh_nutaku };
    let styles: string[];

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOON);
        jest.spyOn(Math, "random").mockReturnValue(0);
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        localStorage.clear();
        sessionStorage.clear();
        styles = [];
        page.GM_addStyle = (style: string) => { styles.push(style); };
        page.GM_info = { script: { version: VERSION } };
        gm.info = { script: { version: VERSION } };
        localStorage.setItem("HHAuto_Temp_scriptversion", VERSION);
        MockHelper.mockDomain("www.hentaiheroes.com", "/shop.html");
        showPage("shop");
        MockHelper.mockGameGlobals({
            heroLevel: 500,
            settings: { master: "true", paranoia: "false", waitforContest: "false" },
        });
        for (const energy of ["fight", "kiss", "quest", "challenge", "worship", "drill"] as const) {
            unsafeWindow.shared!.Hero!.energies[energy] = { amount: 5, max_regen_amount: 10 } as never;
        }
        setWorld(19);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        Object.assign(page, saved);
        delete gm.info;
        document.body.innerHTML = "";
        restoreLocation();
    });

    function showPage(name: string, content = "") {
        MockHelper.mockPage(name, `<div id="contains_all">${content}</div>`);
    }

    describe("remembers the world", () => {
        it.each([
            { title: "of the main adventure", world: 19, choices: 0, main: "19", side: "0" },
            { title: "of a side adventure with choices", world: 14, choices: 1, main: "0", side: "14" },
            { title: "of a side adventure without choices", world: 25, choices: 0, main: "0", side: "25" },
        ])("$title", ({ world, choices, main, side }) => {
            setWorld(world, choices);
            startPage();
            // The localStorage of the tests keeps a number as a number.
            expect(String(localStorage.getItem("HHAuto_Temp_MainWorld"))).toBe(main);
            expect(String(localStorage.getItem("HHAuto_Temp_SideAdventureWorldID"))).toBe(side);
        });

    });

    // MainAdventureWorldID may hold a side world; nothing reads the others.
    it.each([
        "Temp_MainAdventureWorldID", "Temp_freshStart", "Temp_teamInfoCollapsed", "Setting_autoFreeBundlesCollectablesList",
    ])("drops the retired key %s", (name) => {
        localStorage.setItem("HHAuto_" + name, "15");
        startPage();
        expect(localStorage.getItem("HHAuto_" + name)).toBeNull();
    });

    it("hides the links to other games and the starter offer", () => {
        showPage("shop", `<a class="redirect gay"></a><a class="redirect comix"></a><a class="redirect other"></a>
            <div id="starter_offer"></div><div id="starter_offer_background"></div>`);
        startPage();
        const isHidden = (selector: string) => document.querySelector<HTMLElement>(selector)!.style.display === "none";
        expect([".gay", ".comix", "#starter_offer", "#starter_offer_background", ".other"].map(isHidden))
            .toEqual([true, true, true, true, false]);
    });

    describe("the last page", () => {
        it("becomes the page the script has come to, from now on", () => {
            storeLastPage("/shop.html?tab=armor", 5000);
            startPage();
            expect(readLastPage()).toEqual({ page: "shop", dateTime: NOON });
        });

        it("stays with its time when the page is loaded again", () => {
            storeLastPage("shop", 5000);
            startPage();
            expect(readLastPage()).toEqual({ page: "shop", dateTime: NOON - 5000 });
        });

        it.each(["/home.html", "home"])("is forgotten on the home page: %s", (last) => {
            showPage("home");
            storeLastPage(last, 5000);
            startPage();
            expect(readLastPage()).toBeNull();
        });

        it("is not made up when the player has opened the page", () => {
            startPage();
            expect(readLastPage()).toBeNull();
        });
    });

    describe("the first tick", () => {
        it.each([
            { title: "a second later", prepare: () => undefined, delayMs: 1000 },
            { title: "a second later, a minute after the last page", prepare: () => storeLastPage("shop", 60_000), delayMs: 1000 },
            { title: "four seconds later after a longer time", prepare: () => storeLastPage("shop", 60_001), delayMs: 4000 },
            { title: "a second later when the script has just come here", prepare: () => storeLastPage("/shop.html", 60_001), delayMs: 1000 },
        ])("comes $title", async ({ prepare, delayMs }) => {
            prepare();
            const { runBlocks } = startPage();
            await jest.advanceTimersByTimeAsync(delayMs - 1);
            expect(runBlocks).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            expect(runBlocks).toHaveBeenCalledTimes(1);
        });

        it("does not come without the root of the game: the script switches itself off", async () => {
            document.body.innerHTML = `<div id="contains_all"></div>`;
            const { runBlocks } = startPage();
            await jest.advanceTimersByTimeAsync(5000);
            expect(runBlocks).not.toHaveBeenCalled();
            expect(localStorage.getItem(MASTER_KEY)).toBe("false");
            expect(sessionStorage.getItem(AUTO_LOOP_KEY)).toBe("false");
        });
    });

    describe("the loop", () => {
        beforeEach(() => sessionStorage.setItem(AUTO_LOOP_KEY, "false"));

        it("is switched on again after a navigation", () => {
            startPage();
            expect(sessionStorage.getItem(AUTO_LOOP_KEY)).toBe("true");
        });

        it("stays off during a run of the harem tools", () => {
            sessionStorage.setItem("HHAuto_Temp_haremGirlMode", "list");
            startPage();
            expect(sessionStorage.getItem(AUTO_LOOP_KEY)).toBe("false");
        });
    });

    it.each([
        { title: "no number: everything goes back to its default", interval: "soon", master: "false", stored: "1000" },
        { title: "missing: only the interval does", interval: null, master: "true", stored: "1000" },
        { title: "a number: it stays", interval: "700", master: "true", stored: "700" },
    ])("the stored interval is $title", ({ interval, master, stored }) => {
        if (interval !== null) localStorage.setItem(INTERVAL_KEY, interval);
        startPage();
        expect(localStorage.getItem(INTERVAL_KEY)).toBe(stored);
        expect(localStorage.getItem(MASTER_KEY)).toBe(master);
    });

    describe("the frame of Nutaku", () => {
        const spyOnMessages = () => jest.spyOn(window, "postMessage").mockImplementation(() => undefined);

        it("is told every two seconds that the script lives, while the loop is on", async () => {
            page.hh_nutaku = { id: 2 };
            const messages = spyOnMessages();
            startPage();
            expect(messages.mock.calls).toEqual([[{ ImAlive: true }, "*"]]);
            await jest.advanceTimersByTimeAsync(2000);
            expect(messages).toHaveBeenCalledTimes(2);
            sessionStorage.setItem(AUTO_LOOP_KEY, "false");
            await jest.advanceTimersByTimeAsync(6000);
            expect(messages).toHaveBeenCalledTimes(3);
        });

        it("is told nothing by the other games", async () => {
            page.hh_nutaku = null;
            const messages = spyOnMessages();
            startPage();
            await jest.advanceTimersByTimeAsync(4000);
            expect(messages).not.toHaveBeenCalled();
        });
    });

    describe("the styles", () => {
        const LISTS = ["#missions", "#contests", "#pop", "#daily_goals"];

        // Every page of the activities gets the styles of all four.
        it.each([
            { name: "missions", expected: LISTS },
            { name: "contests", expected: LISTS },
            { name: "powerplacemain", expected: LISTS },
            { name: "daily_goals", expected: LISTS },
            { name: "shop", expected: [] },
        ])("of the compact lists on the page $name: $expected", ({ name, expected }) => {
            for (const list of ["Missions", "EndedContests", "PowerPlace", "DailyGoals"]) {
                MockHelper.mockSetting(`compact${list}`, "true");
            }
            showPage(name);
            startPage();
            expect(LISTS.filter((list) => styles.some((style) => style.startsWith(`${list} `)))).toEqual(expected);
        });

        it("that move the ads are added on every page", () => {
            startPage();
            expect(styles).toContain("#ad_shop { top: 35rem !important; }");
        });
    });
});
