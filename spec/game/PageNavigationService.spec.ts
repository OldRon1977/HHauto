import { setStoredValue } from "../../src/core/storage/storage";
import type { NavTarget } from "../../src/game/PageNavigationService";
import {
    addNutakuSession,
    gotoPage,
    safeReload,
    safeNavigateHref,
    _resetPageNavigationServiceForTests,
} from "../../src/game/PageNavigationService";

jest.mock("../../src/game/PageHelper", () => ({
    getPage: jest.fn(() => "/test"),
}));

jest.mock("../../src/core/storage/storage", () => ({
    setStoredValue: jest.fn(),
    getStoredValue: jest.fn(() => null),
    configureStorage: jest.fn(),
}));

jest.mock("../../src/core/timers/timers", () => ({
    setTimer: jest.fn(),
    getTimer: jest.fn(() => 0),
}));

jest.mock("../../src/game/ajaxTracker", () => ({
    waitForAjaxIdle: jest.fn(() => Promise.resolve(true)),
    AJAX_IDLE_TIMEOUT_MS: 5000,
    AJAX_IDLE_SETTLE_MS: 100,
}));

const PAGE_VAR_LOOKUP: Record<string, string | undefined> = {
    pagesIDHome: "home",
    pagesURLHome: "/home.html",
    pagesIDEvent: "event",
    pagesURLEvent: "/event.html",
};

jest.mock("../../src/game/ConfigHelper", () => ({
    ConfigHelper: {
        getHHScriptVars: jest.fn((id: string) => {
            if (id in PAGE_VAR_LOOKUP) {
                return PAGE_VAR_LOOKUP[id];
            }
            return `MOCK_${id}`;
        }),
    },
}));

describe("PageNavigationService", function () {

    // window.location is non-configurable in jsdom; the page moves to another
    // URL through the JSDOM instance spec/jsdom-environment.js exposes.
    const jsdom = (globalThis as unknown as { jsdom: { reconfigure(settings: { url?: string }): void } }).jsdom;
    let originalHref: string;

    beforeAll(() => {
        originalHref = window.location.href;
    });

    beforeEach(() => {
        _resetPageNavigationServiceForTests();
    });

    afterEach(() => {
        unsafeWindow.hh_nutaku = undefined;
        jsdom.reconfigure({ url: originalHref });
    });

    function mockLocation(props: Partial<Pick<Location, "origin" | "pathname" | "search">>): void {
        const current = new URL(window.location.href);
        const origin = props.origin ?? current.origin;
        const pathname = props.pathname ?? current.pathname;
        const search = props.search ?? current.search;
        jsdom.reconfigure({ url: origin + pathname + search });
    }

    describe("addNutakuSession", function () {

        it("should add 'sess' parameter to a URL string if Nutaku session exists", function () {
            const originalUrl = "/some/path";
            const session = "test-session";
            mockLocation({ search: `?sess=${session}` });
            unsafeWindow.hh_nutaku = {};

            const result = addNutakuSession(originalUrl);

            expect(result).toContain(`sess=${session}`);
        });

        it("should not modify the URL string if 'sess' parameter already exists", function () {
            const originalUrl = "/some/path?sess=existing-session";
            const session = "test-session";
            mockLocation({ search: `?sess=${session}` });
            unsafeWindow.hh_nutaku = {};

            const result = addNutakuSession(originalUrl);

            expect(result).toBe(originalUrl);
        });

        it("should add 'sess' parameter to an object if Nutaku session exists", function () {
            const originalObject: Record<string, unknown> = { key: "value" };
            const session = "test-session";
            mockLocation({ search: `?sess=${session}` });
            unsafeWindow.hh_nutaku = {};

            const result = addNutakuSession(originalObject);

            expect(result).toHaveProperty("sess", session);
        });

        it("should not modify the object if 'sess' parameter already exists", function () {
            const originalObject: Record<string, unknown> = { key: "value", sess: "existing-session" };
            const session = "test-session";
            mockLocation({ search: `?sess=${session}` });
            unsafeWindow.hh_nutaku = {};

            const result = addNutakuSession(originalObject);

            expect(result).toEqual(originalObject);
        });

        it("should log an error if Nutaku is detected but no session is found", function () {
            const originalUrl = "/some/path";
            mockLocation({ search: "" });
            unsafeWindow.hh_nutaku = {};

            const logSpy = jest.spyOn(console, "log").mockImplementation();

            addNutakuSession(originalUrl);

            expect(logSpy).toHaveBeenCalledWith(expect.stringContaining("ERROR Nutaku detected and no session found"));

            logSpy.mockRestore();
        });

        it("should return the original input if Nutaku is not detected", function () {
            const originalUrl = "/some/path";

            const result = addNutakuSession(originalUrl);

            expect(result).toBe(originalUrl);
        });
    });

    describe("navigation mutex (I6 / I11)", function () {

        beforeEach(() => {
            mockLocation({ origin: "https://example.com", search: "" });
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it("safeReload returns true on first call and false on subsequent calls within the same tick", function () {
            const first = safeReload(0);
            const second = safeReload(0);

            expect(first).toBe(true);
            expect(second).toBe(false);
        });

        it("safeNavigateHref returns true on first call and false on subsequent calls within the same tick", function () {
            const first = safeNavigateHref("/foo", 0);
            const second = safeNavigateHref("/bar", 0);

            expect(first).toBe(true);
            expect(second).toBe(false);
        });

        it("_resetPageNavigationServiceForTests releases the mutex", function () {
            safeReload(0);

            const blocked = safeReload(0);
            expect(blocked).toBe(false);

            _resetPageNavigationServiceForTests();

            const unblocked = safeReload(0);
            expect(unblocked).toBe(true);
        });
    });

    describe("regex passthrough (I9)", function () {

        beforeEach(() => {
            mockLocation({ origin: "https://example.com", search: "" });
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it("accepts champion battle paths", function () {
            const result = gotoPage("/champions/3");
            expect(result).not.toBe(false);
        });

        it("accepts character detail paths", function () {
            const result = gotoPage("/characters/12345");
            expect(result).not.toBe(false);
        });

        it("accepts girl detail paths", function () {
            const result = gotoPage("/girl/42");
            expect(result).not.toBe(false);
        });

        it("accepts quest paths with query parameters", function () {
            const result = gotoPage("/quest/100?foo=bar");
            expect(result).not.toBe(false);
        });

        it("accepts the side-quests page (issue #1751)", function () {
            // features/quest navigates here; without the
            // passthrough gotoPage rejected it and side quests never ran.
            const result = gotoPage("/side-quests.html");
            expect(result).not.toBe(false);
        });
    });

    describe("default branch and return value (I1 / I2 / N7)", function () {

        beforeEach(() => {
            mockLocation({ origin: "https://example.com", search: "" });
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it("returns false for unknown page-id without scheduling a reload", function () {
            const result = gotoPage("totally-unknown-page");
            expect(result).toBe(false);
            // No reload was scheduled: advancing all timers must not trigger a navigation.
            jest.runAllTimers();
        });

        it("returns true when the resolver maps the page-id to a URL", function () {
            const result = gotoPage("home");
            expect(result).toBe(true);
        });

        it("returns true when a regex passthrough path resolves", function () {
            const result = gotoPage("/champions/3");
            expect(result).toBe(true);
        });

        it("does not resolve the legacy 'quest' page-id (Cluster C: callers resolve quest URLs themselves)", function () {
            // Cluster C of the page-nav refactor moved Quest URL resolution
            // out of the service. The service no longer knows about the
            // Quest module, so a literal 'quest' page-id falls through to
            // the regex-passthrough check, finds no match, and returns false.
            const result = gotoPage("quest");
            expect(result).toBe(false);
        });
    });

    // The next page load compares this with where it landed (#1925).
    describe("records where a navigation went", function () {

        beforeEach(() => {
            mockLocation({ origin: "https://example.com", search: "", pathname: "/home.html" });
            jest.useFakeTimers();
            (setStoredValue as jest.Mock).mockClear();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        async function navTargetWritten(): Promise<NavTarget | undefined> {
            jest.advanceTimersByTime(1000);
            await Promise.resolve(); await Promise.resolve();
            const call = (setStoredValue as jest.Mock).mock.calls.find(c => String(c[0]).endsWith("Temp_lastNavTarget"));
            return call ? JSON.parse(call[1]) : undefined;
        }

        it("an event tab: the event page id and the tab", async function () {
            gotoPage("event", { tab: "sm_event_49" });
            const target = await navTargetWritten();
            expect(target).toMatchObject({ page: "event", tab: "sm_event_49" });
            expect(typeof target!.at).toBe("number");
        });

        it("a raw event href is read the same way", async function () {
            safeNavigateHref("/event.html?tab=boss_bang_event_48", 0);
            expect(await navTargetWritten()).toMatchObject({ page: "event", tab: "boss_bang_event_48" });
        });

        it("any other page: its path and no tab, so an older event target never survives it", async function () {
            gotoPage("home");
            expect(await navTargetWritten()).toMatchObject({ page: "/home.html", tab: null });
        });
    });
});
