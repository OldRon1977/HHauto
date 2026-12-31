// The page is loaded at START: the module takes the time when it is loaded.
const START = 1_000_000;
const ENABLED = "HHAuto_Setting_mousePause";
const TIMEOUT = "HHAuto_Setting_mousePauseTimeout";
const LAST_ACTIVITY = "HHAuto_Temp_mouseLastActivity";

function loadPage() {
    jest.resetModules();
    return require("../../../src/core/scheduler/mousePause") as typeof import("../../../src/core/scheduler/mousePause");
}

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.useFakeTimers();
    jest.setSystemTime(START);
    localStorage.setItem(ENABLED, "true");
});

afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    document.onmousemove = null;
    document.onscroll = null;
    document.onmouseup = null;
});

describe("isUserPauseActive", () => {
    it.each([["switched off", "false"], ["never stored", null]])("is false right after the load while %s", (_case, stored) => {
        if (stored === null) localStorage.removeItem(ENABLED);
        else localStorage.setItem(ENABLED, stored);
        expect(loadPage().isUserPauseActive()).toBe(false);
    });

    it("is true for the first two seconds of a page", () => {
        const page = loadPage();
        expect(page.isUserPauseActive()).toBe(true);
        jest.setSystemTime(START + 1999);
        expect(page.isUserPauseActive()).toBe(true);
        jest.setSystemTime(START + 2000);
        expect(page.isUserPauseActive()).toBe(false);
    });

    // The last activity was at START, before the page was loaded again.
    it.each([
        ["10000", 9_999, true],
        ["10000", 10_000, false],
        // Not a whole number: 5 seconds.
        ["6000.5", 4_999, true],
        ["6000.5", 5_000, false],
        ["abc", 4_999, true],
        // An emptied field: activity before the reload does not count.
        ["", 2_000, false],
    ])("with a timeout of \"%s\", %i ms after activity before the reload: %s", (timeout, elapsedMs, expected) => {
        localStorage.setItem(TIMEOUT, timeout);
        sessionStorage.setItem(LAST_ACTIVITY, String(START));
        const page = loadPage();
        jest.setSystemTime(START + elapsedMs);
        expect(page.isUserPauseActive()).toBe(expected);
    });

    it("takes 5 seconds when no timeout is stored", () => {
        sessionStorage.setItem(LAST_ACTIVITY, String(START));
        const page = loadPage();
        jest.setSystemTime(START + 4_999);
        expect(page.isUserPauseActive()).toBe(true);
        jest.setSystemTime(START + 5_000);
        expect(page.isUserPauseActive()).toBe(false);
    });

    it("ignores a stored activity that is no time", () => {
        sessionStorage.setItem(LAST_ACTIVITY, "abc");
        const page = loadPage();
        jest.setSystemTime(START + 3_000);
        expect(page.isUserPauseActive()).toBe(false);
    });
});

describe("bindMouseEvents", () => {
    it.each(["mousemove", "scroll", "mouseup"])("pauses for the timeout after a %s", (type) => {
        localStorage.setItem(TIMEOUT, "3000");
        const page = loadPage();
        page.bindMouseEvents();
        jest.advanceTimersByTime(60_000);
        expect(page.isUserPauseActive()).toBe(false);

        document.dispatchEvent(new Event(type));
        expect(page.isUserPauseActive()).toBe(true);
        expect(sessionStorage.getItem(LAST_ACTIVITY)).toBe("1060000");
        jest.advanceTimersByTime(2_999);
        expect(page.isUserPauseActive()).toBe(true);
        jest.advanceTimersByTime(1);
        expect(page.isUserPauseActive()).toBe(false);
    });

    it("starts the timeout again with every event", () => {
        localStorage.setItem(TIMEOUT, "3000");
        const page = loadPage();
        page.bindMouseEvents();
        jest.advanceTimersByTime(60_000);
        document.dispatchEvent(new Event("mousemove"));
        jest.advanceTimersByTime(2_000);
        document.dispatchEvent(new Event("mousemove"));
        jest.advanceTimersByTime(2_000);
        expect(page.isUserPauseActive()).toBe(true);
    });

    it("stores the activity at most every 500 ms", () => {
        const page = loadPage();
        page.bindMouseEvents();
        document.dispatchEvent(new Event("mousemove"));
        jest.advanceTimersByTime(499);
        document.dispatchEvent(new Event("mousemove"));
        expect(sessionStorage.getItem(LAST_ACTIVITY)).toBe("1000000");
        jest.advanceTimersByTime(1);
        document.dispatchEvent(new Event("mousemove"));
        expect(sessionStorage.getItem(LAST_ACTIVITY)).toBe("1000500");
    });
});
