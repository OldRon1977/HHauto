import { MockHelper } from "../testHelpers/MockHelpers";

const NOON = new Date(2025, 5, 15, 12).getTime();
const RELOADS_KEY = "HHAuto_Temp_heroGiveupReloads";
const FORBIDDEN_COUNT_KEY = "HHAuto_Temp_forbiddenCount";
const FORBIDDEN_AT_KEY = "HHAuto_Temp_forbiddenLastAt";
const NAV_TARGET_KEY = "HHAuto_Temp_lastNavTarget";
/** 15 retries, one every 5 seconds. */
const ALL_RETRIES_MS = 75_000;
/** More than the pause before a reload (300 to 500 ms) and the 250 ms after the last request. */
const RELOAD_MS = 1000;

/** Loads the script anew, as every page load does. */
function loadPage() {
    jest.resetModules();
    require("../../src/app/stateSetup");
    const { bootScript, haltScript } = require("../../src/app/boot") as typeof import("../../src/app/boot");
    const saveDebugLog = jest.fn();
    const onHeroLoaded = jest.fn();
    return { boot: () => bootScript({ saveDebugLog, onHeroLoaded }), haltScript, saveDebugLog, onHeroLoaded };
}

/** A reload leaves the address of the page behind; it is forgotten once asked for. */
const hasReloaded = () => {
    const target = sessionStorage.getItem(NAV_TARGET_KEY);
    sessionStorage.removeItem(NAV_TARGET_KEY);
    return target !== null;
};

/** Answers every request at once with the given status. */
function fakeRequests(status: number): void {
    class FakeRequest extends EventTarget {
        status = status;
        open(): void { /* nothing to open */ }
        send(): void { this.dispatchEvent(new Event("loadend")); }
    }
    window.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
}

describe("the start of the script", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const page = window as unknown as Record<string, unknown>;
    const saved = { jQuery: page.jQuery, shared: page.shared, XMLHttpRequest: page.XMLHttpRequest, GM_registerMenuCommand: page.GM_registerMenuCommand };

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOON);
        jest.spyOn(Math, "random").mockReturnValue(0.5);
        jest.spyOn(console, "log").mockImplementation(() => undefined);
        // jsdom reports every navigation as not implemented.
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "/shop.html");
        MockHelper.mockPage("shop");
        page.shared = {};
        fakeRequests(200);
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        Object.assign(page, saved);
        delete (document.body as unknown as Record<string, unknown>).innerText;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("on a page with hero data", () => {
        beforeEach(() => MockHelper.mockHeroLevel(500));

        it("sets the script up at once, and once only", async () => {
            const { boot, onHeroLoaded } = loadPage();
            boot();
            expect(onHeroLoaded).toHaveBeenCalledTimes(1);
            await jest.advanceTimersByTimeAsync(ALL_RETRIES_MS + RELOAD_MS);
            expect(onHeroLoaded).toHaveBeenCalledTimes(1);
            expect(hasReloaded()).toBe(false);
        });

        it("forgets the reloads that were needed before", () => {
            sessionStorage.setItem(RELOADS_KEY, "2");
            loadPage().boot();
            expect(sessionStorage.getItem(RELOADS_KEY)).toBeNull();
        });

        it("does nothing while the player is not logged in", () => {
            document.body.innerHTML += `<a rel="phoenix_member_login">Login</a>`;
            const { boot, onHeroLoaded } = loadPage();
            boot();
            expect(onHeroLoaded).not.toHaveBeenCalled();
        });

        it("does nothing in the frame around the game", () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "/");
            const { boot, onHeroLoaded } = loadPage();
            boot();
            expect(onHeroLoaded).not.toHaveBeenCalled();
        });
    });

    describe("on a page without hero data", () => {
        it("sets the script up as soon as the data is there", async () => {
            const { boot, onHeroLoaded } = loadPage();
            boot();
            await jest.advanceTimersByTimeAsync(9999);
            MockHelper.mockHeroLevel(500);
            expect(onHeroLoaded).not.toHaveBeenCalled();
            await jest.advanceTimersByTimeAsync(1);
            expect(onHeroLoaded).toHaveBeenCalledTimes(1);
        });

        it("offers the debug log once, however often it looks for the data", async () => {
            const commands: unknown[][] = [];
            page.GM_registerMenuCommand = (...command: unknown[]) => { commands.push(command); };
            const { boot, saveDebugLog } = loadPage();
            boot();
            await jest.advanceTimersByTimeAsync(ALL_RETRIES_MS - 1);
            expect(commands).toEqual([["Save Debug", saveDebugLog]]);
        });

        it("reloads after 15 retries, and counts the reload", async () => {
            loadPage().boot();
            await jest.advanceTimersByTimeAsync(ALL_RETRIES_MS - 1);
            expect(sessionStorage.getItem(RELOADS_KEY)).toBeNull();
            await jest.advanceTimersByTimeAsync(1 + RELOAD_MS);
            expect(sessionStorage.getItem(RELOADS_KEY)).toBe("1");
            expect(hasReloaded()).toBe(true);
        });

        it("gives up after three reloads", async () => {
            const reloads: boolean[] = [];
            for (let load = 0; load < 5; load++) {
                loadPage().boot();
                await jest.advanceTimersByTimeAsync(ALL_RETRIES_MS + RELOAD_MS);
                reloads.push(hasReloaded());
            }
            expect(reloads).toEqual([true, true, true, false, false]);
            expect(sessionStorage.getItem(RELOADS_KEY)).toBe("3");
        });

        it("waits for nothing in the frame around the game", async () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "/");
            loadPage().boot();
            await jest.advanceTimersByTimeAsync(ALL_RETRIES_MS + RELOAD_MS);
            expect(hasReloaded()).toBe(false);
        });
    });

    describe("on a page without the game", () => {
        const showText = (text: string) =>
            Object.defineProperty(document.body, "innerText", { configurable: true, value: text });

        beforeEach(() => {
            // Even with hero data: without jQuery the script does not start.
            MockHelper.mockHeroLevel(500);
            page.jQuery = undefined;
        });

        it("does nothing", async () => {
            showText("");
            const { boot, onHeroLoaded } = loadPage();
            boot();
            await jest.advanceTimersByTimeAsync(ALL_RETRIES_MS + RELOAD_MS);
            expect(onHeroLoaded).not.toHaveBeenCalled();
            expect(hasReloaded()).toBe(false);
            expect(sessionStorage.getItem(FORBIDDEN_COUNT_KEY)).toBeNull();
        });

        // 60 s doubled per Forbidden in a row; the mocked random number leaves out the spread.
        it.each([
            { title: "a minute after the first Forbidden", count: null, minutesAgo: null, delayS: 60, newCount: "1" },
            { title: "later after the third in a row", count: "2", minutesAgo: 4, delayS: 240, newCount: "3" },
            { title: "a minute after one that follows a long time without", count: "2", minutesAgo: 6, delayS: 60, newCount: "1" },
            { title: "a minute after one with a broken count", count: "x", minutesAgo: 4, delayS: 60, newCount: "1" },
        ])("reloads $title", async ({ count, minutesAgo, delayS, newCount }) => {
            if (count !== null) sessionStorage.setItem(FORBIDDEN_COUNT_KEY, count);
            if (minutesAgo !== null) localStorage.setItem(FORBIDDEN_AT_KEY, String(NOON - minutesAgo * 60_000));
            showText("Forbidden");
            loadPage().boot();
            expect(sessionStorage.getItem(FORBIDDEN_COUNT_KEY)).toBe(newCount);
            expect(localStorage.getItem(FORBIDDEN_AT_KEY)).toBe(String(NOON));
            await jest.advanceTimersByTimeAsync(delayS * 1000 - 1);
            expect(hasReloaded()).toBe(false);
            await jest.advanceTimersByTimeAsync(1 + RELOAD_MS);
            expect(hasReloaded()).toBe(true);
        });
    });

    it.each([
        { status: 403, count: "1" },
        { status: 200, count: null },
    ])("counts a refused request of the game as Forbidden: $status", ({ status, count }) => {
        fakeRequests(status);
        loadPage().boot();
        const request = new XMLHttpRequest();
        request.open("POST", "/ajax.php");
        request.send();
        expect(sessionStorage.getItem(FORBIDDEN_COUNT_KEY)).toBe(count);
    });

    it("offers the debug log in the menu of the script manager, on every page", () => {
        const commands: unknown[][] = [];
        page.GM_registerMenuCommand = (...command: unknown[]) => { commands.push(command); };
        page.jQuery = undefined;
        const { boot, saveDebugLog } = loadPage();
        boot();
        expect(commands).toEqual([["Save Debug", saveDebugLog]]);
    });
});

it("haltScript switches the script and its loop off", () => {
    localStorage.setItem("HHAuto_Setting_master", "true");
    sessionStorage.setItem("HHAuto_Temp_autoLoop", "true");
    loadPage().haltScript("a test");
    expect(localStorage.getItem("HHAuto_Setting_master")).toBe("false");
    expect(sessionStorage.getItem("HHAuto_Temp_autoLoop")).toBe("false");
});
