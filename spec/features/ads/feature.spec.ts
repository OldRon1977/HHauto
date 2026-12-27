import type { AutoLoopContext } from "../../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "../../testHelpers/MockHelpers";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const TIMER = "nextAdsTime";
const MINUTE_MS = 60_000;

function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        currentPower: 0,
        canCollectCompetitionActive: false,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage: "home",
        ...changes,
    };
}

// The block is asked the way the scheduler asks it, through the pipeline.
function loadPage() {
    jest.resetModules();
    const { pipeline } = require("../../../src/Service/Pipeline.config") as typeof import("../../../src/Service/Pipeline.config");
    const { handlePageSpecific } = require("../../../src/Service/AutoLoopPageHandlers") as typeof import("../../../src/Service/AutoLoopPageHandlers");
    const { ads } = require("../../../src/features/ads/feature") as typeof import("../../../src/features/ads/feature");
    const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");
    const block = pipeline.find(({ name }) => name === "handleKobanAds")!;
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** One run of the block, with the time it needs. */
        run: async (durationMs = 0) => {
            const context = makeContext();
            const running = block.steps[0].fn(context);
            await jest.advanceTimersByTimeAsync(durationMs);
            const { ok } = await running;
            return { isBusy: context.busy, isOk: ok };
        },
        tick: () => handlePageSpecific(makeContext()),
        addStyles: ads.addStyles,
        ...timers,
    };
}

const setSetting = (name: string, value: string) => localStorage.setItem(`HHAuto_Setting_${name}`, value);
const setAutoLoop = (value: string) => sessionStorage.setItem("HHAuto_Temp_autoLoop", value);
/** A reload switches the loop off, as going to a page does, but names no page. */
const isReloading = () => sessionStorage.getItem("HHAuto_Temp_autoLoop") === "false"
    && sessionStorage.getItem("HHAuto_Temp_LastPageCalled") === null;
/** The log is stored a second after its first line. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

/** An ad in the game's markup: the button calls the game's redirect. */
const ad = (id: number) => `<button id="ad${id}" class="blue_text_button small" `
    + `onclick="shared.hh_crosspromo.redirectToCrosspromo(${id}, 'https://ad.example/${id}', 1, 1)">Try it now</button>`;
/** The button that confirms the reward; the game marks it by an attribute, its text is translated. */
const CONFIRM = `<button id="ok" class="blue_button_L" confirm_blue_button="">OK</button>`;
const hidden = (html: string) => `<div style="display: none">${html}</div>`;

const page = window as unknown as { open: unknown };
const gameData = unsafeWindow as unknown as { shared: { hh_crosspromo?: object } };

describe("ads", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const originalOpen = page.open;
    const originalClientRects = HTMLElement.prototype.getClientRects;
    let clicked: string[];
    let tab: { close: jest.Mock };
    const noteClick = (event: Event) => { clicked.push((event.target as HTMLElement).id); };

    const showHome = (html = "") => MockHelper.mockPage("home", html);
    const addToPage = (html: string) => document.body.insertAdjacentHTML("beforeend", html);

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        setAutoLoop("true");
        setSetting("autoAdsClick", "true");
        setSetting("showAdsBack", "true");
        MockHelper.mockHeroLevel(1);
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        showHome();
        clicked = [];
        document.body.addEventListener("click", noteClick);
        tab = { close: jest.fn() };
        page.open = jest.fn(() => tab);
        gameData.shared.hh_crosspromo = { redirectToCrosspromo: (_id: number, url: string) => window.open(url) };
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        page.open = originalOpen;
        HTMLElement.prototype.getClientRects = originalClientRects;
        delete gameData.shared.hh_crosspromo;
        document.body.removeEventListener("click", noteClick);
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("is ready", () => {
        it("on the home page with an ad, also while a contest is waited for", () => {
            showHome(ad(1));
            const { isReady } = loadPage();
            expect(isReady()).toBe(true);
            expect(isReady({ canCollectCompetitionActive: true })).toBe(true);
        });

        it("not while switched off", () => {
            setSetting("autoAdsClick", "false");
            showHome(ad(1));
            expect(loadPage().isReady()).toBe(false);
        });

        it("not on another page", () => {
            showHome(ad(1));
            expect(loadPage().isReady({ currentPage: "shop" })).toBe(false);
        });

        it("not while the timer runs", () => {
            showHome(ad(1));
            const { isReady, setTimer } = loadPage();
            setTimer(TIMER, 60);
            expect(isReady()).toBe(false);
        });

        it("not while the loop is off, busy or another feature is acting", () => {
            showHome(ad(1));
            const { isReady } = loadPage();
            expect(isReady({ busy: true })).toBe(false);
            expect(isReady({ lastActionPerformed: "season" })).toBe(false);
            expect(isReady({ lastActionPerformed: "ads" })).toBe(true);
            setAutoLoop("false");
            expect(isReady()).toBe(false);
        });

        it.each([
            ["no ad", ""],
            ["an ad in a closed popup only", hidden(ad(1))],
            ["an ad that is not visible", `<div style="visibility: hidden">${ad(1)}</div>`],
            ["a confirm button of something else", CONFIRM],
        ])("not with %s", (_name, html) => {
            showHome(html);
            expect(loadPage().isReady()).toBe(false);
        });
    });

    describe("a run", () => {
        it("opens the ad, closes its tab, confirms the reward and reloads", async () => {
            showHome(ad(1));
            // The game shows the confirm button once the tab is closed.
            tab.close.mockImplementation(() => addToPage(CONFIRM));
            const { run, getSecondsLeft } = loadPage();

            expect(await run(3000)).toEqual({ isBusy: true, isOk: true });

            expect(page.open).toHaveBeenCalledWith("https://ad.example/1");
            expect(tab.close).toHaveBeenCalledTimes(1);
            expect(clicked).toEqual(["ad1", "ok"]);
            expect(getSecondsLeft(TIMER)).toBe(5);
            expect(isReloading()).toBe(true);
        });

        it("takes the first visible ad and leaves the others for the next runs", async () => {
            showHome(hidden(ad(1)) + ad(2) + ad(3));
            tab.close.mockImplementation(() => addToPage(CONFIRM));
            await loadPage().run(3000);
            expect(clicked).toEqual(["ad2", "ok"]);
        });

        it("does not take a hidden confirm button for the reward", async () => {
            showHome(ad(1) + hidden(CONFIRM.replace("ok", "template")));
            tab.close.mockImplementation(() => addToPage(CONFIRM));
            await loadPage().run(3000);
            expect(clicked).toEqual(["ad1", "ok"]);
        });

        it("goes on when the tab cannot be closed", async () => {
            showHome(ad(1));
            tab.close.mockImplementation(() => {
                addToPage(CONFIRM);
                throw new Error("closed already");
            });
            expect(await loadPage().run(3000)).toEqual({ isBusy: true, isOk: true });
            expect(clicked).toEqual(["ad1", "ok"]);
        });

        it("confirms the reward also when it does not see the tab", async () => {
            showHome(ad(1));
            page.open = jest.fn(() => null);
            setTimeout(() => addToPage(CONFIRM), 12_000);

            // 8 s for the tab, then a look every half second.
            expect(await loadPage().run(12_000)).toEqual({ isBusy: true, isOk: true });

            expect(clicked).toEqual(["ad1", "ok"]);
            expect(isReloading()).toBe(true);
        });

        it("rests for 20 minutes when neither a tab nor a reward shows up", async () => {
            showHome(ad(1));
            page.open = jest.fn(() => null);
            const { run, getSecondsLeft } = loadPage();

            expect(await run(68_000)).toEqual({ isBusy: false, isOk: true });

            expect(getSecondsLeft(TIMER)).toBe(20 * 60);
            expect(isReloading()).toBe(false);
        });

        it.each([
            ["its number and its host", ad(1), "id 1 -> ad.example). 0 more waiting."],
            ["its number alone when the address is unreadable", ad(1).replace("https://ad.example/1", "x"), "id 1). 0 more waiting."],
            ["a question mark for an unknown call", ad(1).replace("(1, ", "("), "id ?). 0 more waiting."],
        ])("names the ad in the log: %s", async (_name, html, line) => {
            showHome(html);
            await loadPage().run(68_000);
            expect(readLog()).toContain(line);
        });
    });

    describe("a reward that comes late", () => {
        /** The ad has been clicked, its tab closed, and no confirm button came within a minute. */
        async function clickWithoutReward() {
            showHome(ad(1));
            const script = loadPage();
            expect(await script.run(63_000)).toEqual({ isBusy: true, isOk: true });
            expect(script.getSecondsLeft(TIMER)).toBe(5);
            expect(isReloading()).toBe(false);
            // The game takes a used button away.
            showHome(CONFIRM);
            clicked = [];
            return script;
        }

        it("is confirmed by the next run", async () => {
            const { isReady, run, getSecondsLeft } = await clickWithoutReward();
            expect(isReady()).toBe(false);
            await jest.advanceTimersByTimeAsync(6000);
            expect(isReady()).toBe(true);

            expect(await run()).toEqual({ isBusy: true, isOk: true });

            expect(clicked).toEqual(["ok"]);
            expect(getSecondsLeft(TIMER)).toBe(5);
            expect(isReloading()).toBe(true);
        });

        it("is taken for one until ten minutes after the click", async () => {
            const { isReady } = await clickWithoutReward();
            // 63 s have passed since the click.
            await jest.advanceTimersByTimeAsync(10 * MINUTE_MS - 63_000 - 1);
            expect(isReady()).toBe(true);
            await jest.advanceTimersByTimeAsync(1);
            expect(isReady()).toBe(false);
        });
    });

    describe("the ad of the home page", () => {
        const HOME_AD = `<div id="ad_home"><close id="cross"></close></div>`;

        it("is closed after three seconds", async () => {
            showHome(HOME_AD);
            // jsdom lays nothing out; jQuery's :visible needs a client rect.
            HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;

            await loadPage().tick();
            await jest.advanceTimersByTimeAsync(2999);
            expect(clicked).toEqual([]);
            await jest.advanceTimersByTimeAsync(1);

            expect(clicked).toEqual(["cross"]);
        });

        it("is left alone while it is hidden", async () => {
            showHome(HOME_AD);
            await loadPage().tick();
            await jest.advanceTimersByTimeAsync(5000);
            expect(clicked).toEqual([]);
        });
    });

    describe("the styles", () => {
        /** The selectors of the rules the script adds. */
        function readStyledElements(): string[] {
            const addStyle = jest.spyOn(globalThis as unknown as { GM_addStyle: (css: string) => void }, "GM_addStyle");
            loadPage().addStyles();
            return addStyle.mock.calls.map(([css]) => css.slice(0, css.indexOf("{")).trim());
        }

        it("move the ads of the home page to the back", () => {
            expect(readStyledElements()).toEqual(["#sliding-popups#sliding-popups", "#ad_home", ".ad-revive-container"]);
        });

        it.each(["crosspromo_show_ad", "crosspromo_show_localreward"])("leave the home page alone with the popup %s", (id) => {
            showHome(`<div id="sliding-popups"><div id="${id}"></div></div>`);
            expect(readStyledElements()).toEqual([]);
        });

        it("move the ads of the other pages down", () => {
            MockHelper.mockDomain("www.hentaiheroes.com", "shop.html");
            MockHelper.mockPage("shop");
            expect(readStyledElements()).toEqual([
                "#ad_champions_map", "#ad_god-path", "#ad_battle", "#ad_activities", "#ad_quest", "#ad_labyrinth",
                "#ad_labyrinth-pre-battle", "#ad_shop", "#ad_season", "#ad_love_raids", "#ad_harem",
            ]);
        });

        it("are not added while switched off", () => {
            setSetting("showAdsBack", "false");
            expect(readStyledElements()).toEqual([]);
        });
    });
});
