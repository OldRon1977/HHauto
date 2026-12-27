import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const POPUP = `<div id="blessings_popup"><div class="blessings_wrapper"></div></div>`;
const LINK = "#blessings_popup .blessings_wrapper > a.hhauto-spreadsheet-link";

// The feature is reached the way the script reaches it, through the page handlers.
function loadPage() {
    jest.resetModules();
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    return {
        tick: (currentPage = "home") => handlePageSpecific(
            { currentPage, lastActionPerformed: "none" } as unknown as AutoLoopContext),
    };
}

/** The game's page gets an answer to a request of its own. */
function answer(data: string, response: object = { success: true }): void {
    $(document).trigger("ajaxComplete", [{ responseText: JSON.stringify(response) }, { data }]);
}
const answerBlessings = (response?: object) => answer("action=get_girls_blessings", response);

const findLinks = () => Array.from(document.querySelectorAll<HTMLAnchorElement>(LINK));

describe("blessingSheet", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    let addStyle: jest.SpyInstance;

    const readLinkStyles = () => addStyle.mock.calls
        .map(([css]) => String(css))
        .filter((css) => css.includes("hhauto-spreadsheet-link"));

    beforeEach(() => {
        jest.useFakeTimers();
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockHeroLevel(1);
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home", POPUP);
        addStyle = jest.spyOn(globalThis as unknown as { GM_addStyle: (css: string) => void }, "GM_addStyle");
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        // The listeners of the page loads before.
        $(document).off("ajaxComplete");
        document.body.innerHTML = "";
        restoreLocation();
    });

    it("adds the link 200 ms after the game has loaded the blessings", async () => {
        await loadPage().tick();
        answerBlessings();
        jest.advanceTimersByTime(199);
        expect(findLinks()).toEqual([]);
        jest.advanceTimersByTime(1);

        const [link, ...others] = findLinks();
        expect(others).toEqual([]);
        expect(link.target).toBe("_blank");
        expect(link.href).toMatch(/^https:\/\/docs\.google\.com\/spreadsheets\//);
        expect(link.textContent).toBe("Spreadsheet");
        expect(link.querySelector("span.nav_grid_icn")).not.toBeNull();
    });

    it("adds one link however often the page is handled and the blessings are loaded", async () => {
        const { tick } = loadPage();
        await tick();
        await tick();
        answerBlessings();
        answerBlessings();
        jest.advanceTimersByTime(200);
        expect(findLinks()).toHaveLength(1);
        expect(readLinkStyles()).toHaveLength(2);
    });

    it("adds it again when the game has built the popup anew", async () => {
        await loadPage().tick();
        answerBlessings();
        jest.advanceTimersByTime(200);
        MockHelper.mockPage("home", POPUP);
        answerBlessings();
        jest.advanceTimersByTime(200);
        expect(findLinks()).toHaveLength(1);
    });

    it.each([
        ["another request", () => answer("action=claim")],
        ["a refused request", () => answerBlessings({ success: false })],
    ])("adds nothing after %s", async (_name, sendAnswer) => {
        await loadPage().tick();
        sendAnswer();
        jest.advanceTimersByTime(200);
        expect(findLinks()).toEqual([]);
    });

    it("leaves the popup alone when BDSMPP adds its link while the script waits", async () => {
        await loadPage().tick();
        answerBlessings();
        document.querySelector(".blessings_wrapper")!.innerHTML = `<a class="script-blessing-spreadsheet-link"></a>`;
        jest.advanceTimersByTime(200);
        expect(findLinks()).toEqual([]);
    });

    it("stays out for the whole page load when the link of BDSMPP is there first", async () => {
        MockHelper.mockPage("home", POPUP + `<a class="script-blessing-spreadsheet-link"></a>`);
        const { tick } = loadPage();
        await tick();
        MockHelper.mockPage("home", POPUP);
        await tick();
        answerBlessings();
        jest.advanceTimersByTime(200);
        expect(findLinks()).toEqual([]);
        expect(readLinkStyles()).toEqual([]);
    });

    it("does nothing on another page", async () => {
        MockHelper.mockPage("shop", POPUP);
        await loadPage().tick("shop");
        answerBlessings();
        jest.advanceTimersByTime(200);
        expect(findLinks()).toEqual([]);
    });

    it("does nothing in a game without a sheet", async () => {
        MockHelper.mockDomain("www.mangarpg.com", "home.html");
        await loadPage().tick();
        answerBlessings();
        jest.advanceTimersByTime(200);
        expect(findLinks()).toEqual([]);
        expect(readLinkStyles()).toEqual([]);
    });
});
