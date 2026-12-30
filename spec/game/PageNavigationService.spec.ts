import type { NavTarget } from "../../src/game/PageNavigationService";
import {
    addNutakuSession,
    gotoPage,
    safeReload,
    safeNavigateHref,
    _resetPageNavigationServiceForTests,
} from "../../src/game/PageNavigationService";
import { setAutoLoopKick } from "../../src/core/scheduler/autoLoopKick";
import { fakeGameServer, type GameServer } from "../testHelpers/GameServer";
import { MockHelper } from "../testHelpers/MockHelpers";
import "../../src/app/stateSetup";

const ORIGIN = "https://www.hentaiheroes.com";
const LAST_PAGE_KEY = "HHAuto_Temp_LastPageCalled";
const NAV_KEY = "HHAuto_Temp_lastNavTarget";

/** The path gotoPage set off to, undefined without a navigation. */
const navigationTarget = (): string | undefined =>
    JSON.parse(sessionStorage.getItem(LAST_PAGE_KEY) ?? "null")?.page;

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
        localStorage.clear();
        sessionStorage.clear();
        jest.spyOn(console, "log").mockImplementation(() => {});
        // jsdom reports every navigation as not implemented.
        jest.spyOn(console, "error").mockImplementation(() => {});
        jsdom.reconfigure({ url: ORIGIN + "/home.html" });
        MockHelper.mockPage("home");
    });

    afterEach(() => {
        unsafeWindow.hh_nutaku = undefined;
        jsdom.reconfigure({ url: originalHref });
        jest.restoreAllMocks();
        document.body.innerHTML = "";
        localStorage.clear();
        sessionStorage.clear();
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
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it("accepts champion battle paths", function () {
            expect(gotoPage("/champions/3")).toBe(true);
            expect(navigationTarget()).toBe("/champions/3");
        });

        it("accepts character detail paths", function () {
            expect(gotoPage("/characters/12345")).toBe(true);
            expect(navigationTarget()).toBe("/characters/12345");
        });

        it("accepts girl detail paths", function () {
            expect(gotoPage("/girl/42")).toBe(true);
            expect(navigationTarget()).toBe("/girl/42");
        });

        it("accepts quest paths with query parameters", function () {
            expect(gotoPage("/quest/100?foo=bar")).toBe(true);
            expect(navigationTarget()).toBe("/quest/100?foo=bar");
        });

        it("accepts the side-quests page (issue #1751)", function () {
            // features/quest navigates here; without the
            // passthrough gotoPage rejected it and side quests never ran.
            expect(gotoPage("/side-quests.html")).toBe(true);
            expect(navigationTarget()).toBe("/side-quests.html");
        });
    });

    describe("default branch and return value (I1 / I2 / N7)", function () {

        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it("returns false for unknown page-id without scheduling a reload", async function () {
            const result = gotoPage("totally-unknown-page");
            expect(result).toBe(false);
            // No reload was scheduled: advancing all timers must not trigger a navigation.
            await jest.advanceTimersByTimeAsync(10_000);
            expect(sessionStorage.getItem(LAST_PAGE_KEY)).toBeNull();
            expect(sessionStorage.getItem(NAV_KEY)).toBeNull();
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

    describe("a request that is still open after 15 s", function () {
        const loop = jest.fn();
        let server: GameServer;

        beforeEach(() => {
            jest.useFakeTimers();
            server = fakeGameServer();
            loop.mockClear();
            setAutoLoopKick(loop);
        });

        afterEach(() => {
            server.restore();
            setAutoLoopKick(() => {});
            jest.useRealTimers();
        });

        it.each([
            { name: "a reload", navigate: () => safeReload(0) },
            { name: "a page", navigate: () => gotoPage("home", {}, 0) },
            { name: "an address", navigate: () => safeNavigateHref("/foo", 0) },
        ])("drops $name, and the loop whose last tick has ended starts again", async function ({ navigate }) {
            server.request(60_000);
            navigate();
            await jest.advanceTimersByTimeAsync(14_000);
            expect(loop).not.toHaveBeenCalled();

            await jest.advanceTimersByTimeAsync(4_000);
            expect(sessionStorage.getItem(NAV_KEY)).toBeNull();
            expect(sessionStorage.getItem("HHAuto_Temp_autoLoop")).toBe("true");
            expect(loop).toHaveBeenCalledTimes(1);
        });
    });

    // The next page load compares this with where it landed (#1925).
    describe("records where a navigation went", function () {

        beforeEach(() => {
            jest.useFakeTimers();
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        async function navTargetWritten(): Promise<NavTarget | undefined> {
            await jest.advanceTimersByTimeAsync(1000);
            return JSON.parse(sessionStorage.getItem(NAV_KEY) ?? "null") ?? undefined;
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
