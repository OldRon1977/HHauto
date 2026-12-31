import { ConfigHelper } from '../../../src/game/ConfigHelper';
import { _resetPageNavigationServiceForTests } from '../../../src/game/PageNavigationService';
import { MockHelper } from '../../testHelpers/MockHelpers';
import { clearTimer, getSecondsLeft, getTimer, setTimer } from '../../../src/core/timers/timers';
import { fakeGameServer, GameServer } from '../../testHelpers/GameServer';
import '../../../src/app/stateSetup';
import { STATE_KEY_PREFIX } from '../../../src/core/state/stateRegistry';
import { seasonal } from '../../../src/features/seasonal/feature';
import { isPassOwned, readSecondsToRankReset } from '../../../src/features/seasonal/read';
import { countRewards } from '../../../src/features/seasonal/ui';
import { hasUnclaimedRewards, isTwoRowTrack } from '../../../src/game/seasonalPage';

/** The path gotoPage set off to, undefined without a navigation. */
const navigationTarget = (): string | undefined =>
    JSON.parse(sessionStorage.getItem("HHAuto_Temp_LastPageCalled") ?? "null")?.page;
const logLines = () => jest.mocked(console.log).mock.calls.map(c => String(c[0]));
const readLog = () => logLines().join("\n");

const { collect, rankRewards, freeCard } = seasonal.blocks;
const getText = (labelId: string) => labelId;
const COLLECT = STATE_KEY_PREFIX + "Setting_autoSeasonalEventCollect";
const COLLECT_ALL = STATE_KEY_PREFIX + "Setting_autoSeasonalEventCollectAll";
const COLLECT_LIST = STATE_KEY_PREFIX + "Setting_autoSeasonalEventCollectablesList";
const AUTO_LOOP = STATE_KEY_PREFIX + "Temp_autoLoop";
const FREE_CARD = STATE_KEY_PREFIX + "Setting_autoSeasonalBuyFreeCard";

function noEvent() {
    unsafeWindow.seasonal_event_active = false;
    unsafeWindow.seasonal_time_remaining = 0;
    unsafeWindow.mega_event_active = false;
    unsafeWindow.mega_event_time_remaining = 0;
}

// Built after the tier template of the game's seasonal.js: the claim button
// sits in .free-slot whenever the free half is open, or the pass is owned and
// the pass half is open; a claimed free half carries claimed-slot. The
// purchase button exists only while the pass is not owned.
type Tier = { tier: number, free: "unclaimed" | "claimed" | "available", paid: "unclaimed" | "claimed" | "available", freeType?: string, paidType?: string };
function renderTrack(tiers: Tier[], passOwned: boolean) {
    const html = tiers.map(t => {
        const button = (t.free === "unclaimed" || (passOwned && t.paid === "unclaimed"))
            ? `<button rel="claim" class="purple_button_L button_glow mega-claim-reward double-claim" tier="${t.tier}">Claim</button>` : "";
        return `<div id="tier-${t.tier}" class="mega-tier-container double-tier">
            <div class="mega-tier free-slot ${t.free === "claimed" ? "claimed-slot" : ""}">${button}
                <div class="tier-level"><p>0</p></div>
                <div class="slot slot_${t.freeType ?? "gems"} size_small"></div>
            </div>
            <div class="mega-tier pass-slot paid-${t.paid}">
                <div class="paid-slots-inner"><div class="slot slot_${t.paidType ?? "gems"} size_small paid-slot"></div></div>
            </div>
        </div>`;
    }).join("");
    const buy = passOwned ? "" : `<div class="mega-event-pass gsp_btn_holder"><button id="get_mega_pass_kobans_btn"></button></div>`;
    document.body.innerHTML = `<!DOCTYPE html><div id="hh_hentai" page="${ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent")}">
        <div class="girls-reward-container"></div>
        <div id="home_tab_container"><div class="bottom-container"><div class="right-part-container">
        <div class="mega-progress-bar-section"><div class="mega-progress-bar"></div><div class="mega-progress-bar-tiers double-mega-event">${html}</div>${buy}</div>
        </div></div></div></div>`;
    (unsafeWindow as unknown as Record<string, unknown>).hero_has_mega_pass = passOwned ? 1 : 0;
}

describe("Seasonal event", function () {
    beforeEach(() => {
        jest.spyOn(console, "log").mockImplementation(() => {});
        // jsdom reports every navigation as not implemented.
        jest.spyOn(console, "error").mockImplementation(() => {});
        _resetPageNavigationServiceForTests();
        localStorage.clear();
        sessionStorage.clear();
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe("collect without a running event", function () {
        beforeEach(() => {
            MockHelper.mockDomain("www.hentaiheroes.com");
            document.body.innerHTML = `<!DOCTYPE html><div id="hh_hentai" page="${ConfigHelper.getHHScriptVars("pagesIDHome")}"></div>`;
            noEvent();
        });

        it("stays on the page and looks again within about an hour, not a week", function () {
            expect(collect.execute()).toBe(false);
            expect(navigationTarget()).toBeUndefined();
            for (const timer of ['nextSeasonalEventCollectTime', 'nextSeasonalEventCollectAllTime']) {
                expect(getSecondsLeft(timer)).toBeGreaterThanOrEqual(3500);
                expect(getSecondsLeft(timer)).toBeLessThanOrEqual(4200);
            }
        });
    });

    describe("free card", function () {
        const SEASONAL_PAGE = ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent");
        const HOME_PAGE = ConfigHelper.getHHScriptVars("pagesIDHome");

        function renderPage(pageId: string) {
            document.body.innerHTML = `<!DOCTYPE html><div id="hh_hentai" page="${pageId}"></div>`;
        }

        beforeEach(() => {
            MockHelper.mockDomain("www.hentaiheroes.com");
            jest.useFakeTimers();
            unsafeWindow.mega_event_data = undefined;
            noEvent();
        });

        afterEach(() => {
            jest.clearAllTimers();
            jest.useRealTimers();
            document.body.innerHTML = "";
        });

        it("navigates to the SeasonalEvent page without reading mega_event_data, and without logging a spurious 'not found'", async () => {
            // Live-verified: window.mega_event_data does not exist on
            // /home.html at all, only on /seasonal.html. Reading it before
            // checking the page used to trigger getHHVars' "HH var not
            // found" log on every off-page call.
            renderPage(HOME_PAGE);
            unsafeWindow.seasonal_event_active = true;

            const result = await freeCard.execute();

            expect(result).toBe(true);
            expect(navigationTarget()).toBe("/seasonal.html");
            expect(readLog()).not.toContain("HH var not found");
        });

        it("skips collection and reschedules when cards are already collected on the SeasonalEvent page", async () => {
            renderPage(SEASONAL_PAGE);
            unsafeWindow.mega_event_data = { cards: "1" };

            const result = await freeCard.execute();

            expect(result).toBe(false);
            expect(navigationTarget()).toBeUndefined();
            expect(readLog()).toContain("Free cards already collected");
            expect(readLog()).not.toContain("HH var not found");
        });

        it("does not use the 'already collected' shortcut when off the SeasonalEvent page, even if cards were previously seen as collected", async () => {
            // Regression guard for the fix: the decision must only be made
            // where mega_event_data actually exists (on the seasonal page).
            // Off page, mega_event_data is undefined in the live game, so
            // this also documents that we don't fabricate a decision from
            // stale/absent data.
            renderPage(HOME_PAGE);
            unsafeWindow.mega_event_active = true;

            const result = await freeCard.execute();

            expect(result).toBe(true);
            expect(navigationTarget()).toBe("/seasonal.html");
            expect(readLog()).not.toContain("Free cards already collected");
        });

        it("reports no active event and reschedules when off page and no event is active", async () => {
            renderPage(HOME_PAGE);

            const result = await freeCard.execute();

            expect(result).toBe(false);
            expect(navigationTarget()).toBeUndefined();
            expect(logLines()).toContainEqual(expect.stringMatching(/:No SeasonalEvent active\.$/));
        });
    });

    describe("the two-row track of an event with a pass (#1931)", function () {
        const added = () => logLines().filter(l => l.includes(":Adding for collection tier"))
            .map(l => l.slice(l.indexOf("Adding for collection tier")));

        beforeEach(() => {
            MockHelper.mockDomain("www.hentaiheroes.com");
            jest.useFakeTimers();
            clearTimer('nextSeasonalEventCollectTime');
            localStorage.setItem(COLLECT, "true");
            localStorage.setItem(COLLECT_LIST, JSON.stringify(["gems"]));
        });
        afterEach(() => {
            jest.useRealTimers();
            document.body.innerHTML = '';
            localStorage.clear();
            sessionStorage.clear();
            delete (unsafeWindow as unknown as Record<string, unknown>).hero_has_mega_pass;
        });

        it("is read as the two-row track with the pass owned, though the purchase button is gone", function () {
            renderTrack([{ tier: 1, free: "claimed", paid: "unclaimed" }], true);
            expect(isTwoRowTrack()).toBe(true);
            expect(isPassOwned()).toBe(true);
            expect(hasUnclaimedRewards()).toBe(true);
        });

        it("is read as the two-row track without the pass as well", function () {
            renderTrack([{ tier: 1, free: "unclaimed", paid: "unclaimed" }], false);
            expect(isTwoRowTrack()).toBe(true);
            expect(isPassOwned()).toBe(false);
        });

        it("collect all claims the pass half of tiers whose free half was claimed before the purchase", function () {
            renderTrack([
                { tier: 1, free: "claimed", paid: "unclaimed" },
                { tier: 2, free: "claimed", paid: "unclaimed" },
                { tier: 3, free: "unclaimed", paid: "unclaimed" },
                { tier: 4, free: "available", paid: "available" },
            ], true);
            seasonal.showOpenRewards(getText, getText);
            $('#SeasonalCollectAll').trigger('click');
            expect(added()).toEqual([
                "Adding for collection tier (paid) : 1",
                "Adding for collection tier (paid) : 2",
                "Adding for collection tier (free + paid) : 3",
            ]);
        });

        it("counts only the open halves for the rewards recap", function () {
            renderTrack([
                { tier: 1, free: "claimed", paid: "unclaimed", freeType: "orbs", paidType: "gems" },
                { tier: 2, free: "unclaimed", paid: "unclaimed", freeType: "orbs", paidType: "gems" },
            ], true);
            const counts = countRewards();
            expect(counts.all).toBe(2);
            expect(counts.orbs).toBe(1);
            expect(counts.gems).toBe(2);
        });

        it("the collect list decides on the pass half alone once the free half is claimed", function () {
            renderTrack([
                { tier: 1, free: "claimed", paid: "unclaimed", freeType: "orbs", paidType: "gems" },
                { tier: 2, free: "claimed", paid: "unclaimed", freeType: "gems", paidType: "orbs" },
                { tier: 3, free: "unclaimed", paid: "unclaimed", freeType: "orbs", paidType: "gems" },
            ], true);
            collect.execute();
            expect(added()).toEqual(["Adding for collection tier (paid) : 1 (gems)"]);
        });

        it("the collect-all button switches the loop back on after the last claim", async function () {
            renderTrack([{ tier: 1, free: "unclaimed", paid: "available" }], false);
            seasonal.showOpenRewards(getText, getText);
            $('#SeasonalCollectAll').trigger('click');
            expect(sessionStorage.getItem(AUTO_LOOP)).toBe("false");
            // 2 s for a reward popup that does not come, up to 0.5 s to the next step.
            await jest.advanceTimersByTimeAsync(5000);
            expect(sessionStorage.getItem(AUTO_LOOP)).toBe("true");
            expect(navigationTarget()).toBeUndefined();
        });

        it("the collect-all button switches the loop back on with nothing left to claim", function () {
            renderTrack([{ tier: 1, free: "unclaimed", paid: "available" }], false);
            seasonal.showOpenRewards(getText, getText);
            document.querySelector('.mega-progress-bar-tiers')!.innerHTML = '';
            $('#SeasonalCollectAll').trigger('click');
            expect(sessionStorage.getItem(AUTO_LOOP)).toBe("true");
            expect(navigationTarget()).toBeUndefined();
        });

        it("goes on when a tier has no claim button, and does not come back at once", function () {
            renderTrack([{ tier: 1, free: "unclaimed", paid: "available" }], false);
            document.querySelector('.mega-claim-reward')!.removeAttribute("rel");
            localStorage.setItem(COLLECT_ALL, "true");
            clearTimer('nextSeasonalEventCollectAllTime');
            clearTimer('SeasonalEventRemainingTime');
            expect(collect.isReady()).toBe(true);
            expect(collect.execute()).toBe(false);
            expect(sessionStorage.getItem(AUTO_LOOP)).toBe("true");
            expect(collect.isReady()).toBe(false);
        });

        it("collect all claims nothing while the end is unknown, and looks again later", function () {
            renderTrack([{ tier: 1, free: "unclaimed", paid: "available", freeType: "orbs" }], false);
            localStorage.setItem(COLLECT, "false");
            localStorage.setItem(COLLECT_ALL, "true");
            clearTimer('nextSeasonalEventCollectAllTime');
            clearTimer('SeasonalEventRemainingTime');
            expect(collect.isReady()).toBe(true);
            expect(collect.execute()).toBe(false);
            expect(added()).toEqual([]);
            expect(collect.isReady()).toBe(false);
        });

        it("without the pass, the free half alone decides", function () {
            renderTrack([
                { tier: 1, free: "unclaimed", paid: "unclaimed", freeType: "gems", paidType: "orbs" },
                { tier: 2, free: "unclaimed", paid: "unclaimed", freeType: "orbs", paidType: "gems" },
            ], false);
            collect.execute();
            expect(added()).toEqual(["Adding for collection tier (free) : 1 (gems)"]);
        });
    });

    describe("rank rewards under a slow server (#1915)", function () {
        let server: GameServer;
        beforeEach(() => {
            MockHelper.mockDomain("www.hentaiheroes.com");
            jest.useFakeTimers();
            server = fakeGameServer();
        });
        afterEach(() => {
            server.restore();
            jest.useRealTimers();
            jest.restoreAllMocks();
            document.body.innerHTML = '';
            localStorage.clear();
            sessionStorage.clear();
        });

        it("reads the rank timer after the board has loaded", async function () {
            // Measured with the server answering after 3 s: the timer was read
            // before the board arrived, and the next visit came after 7 h
            // instead of the 2 d 23 h left.
            document.body.innerHTML = `<!DOCTYPE html><div id="hh_hentai" page="${ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent")}">
                <div class="mega-tier-container double-tier"></div>
                <div id="mega-event-tabs"><div id="top_ranking_tab"></div></div><div id="top_ranking_tab_container"></div></div>`;
            $('#top_ranking_tab').on('click', () => {
                server.request(3000, () => {
                    $('#top_ranking_tab_container').append('<div class="ranking-timer-reset"><div class="ranking-timer"><span rel="expires">2d 23h</span></div></div>');
                });
            });

            const done = rankRewards.execute();
            await jest.advanceTimersByTimeAsync(10_000);
            await done;

            expect(getSecondsLeft('nextMegaEventRankCollectTime')).toBeGreaterThan(2 * 24 * 3600);
        });
    });

    describe("time to the rank reset", function () {
        const timer = (t: string) => `<div class="ranking-timer-reset"><div class="ranking-timer"><span rel="expires">${t}</span></div></div>`;
        beforeEach(() => { MockHelper.mockDomain("www.hentaiheroes.com"); });
        afterEach(() => { document.body.innerHTML = ''; });

        it("reads the event ranking of a seasonal event that is not a mega event", function () {
            // Measured: no top ranking tab, its container hidden and empty,
            // the timer in the event ranking container.
            document.body.innerHTML = `<div id="top_ranking_tab_container"></div>
                <div id="event_ranking_tab_container"><div class="event_ranking-container">${timer('1d 20h')}</div></div>`;
            expect(readSecondsToRankReset()).toBe(86400 + 20 * 3600);
        });

        it("reads the top ranking", function () {
            document.body.innerHTML = `<div id="top_ranking_tab_container">${timer('2d 23h')}</div>`;
            expect(readSecondsToRankReset()).toBe(2 * 86400 + 23 * 3600);
        });

        it("takes the earlier reset when both rankings carry a timer", function () {
            document.body.innerHTML = `<div id="top_ranking_tab_container">${timer('2d 23h')}</div>
                <div id="event_ranking_tab_container">${timer('1d 20h')}</div>`;
            expect(readSecondsToRankReset()).toBe(86400 + 20 * 3600);
        });

        it("falls back to maxCollectionDelay without any timer", function () {
            document.body.innerHTML = `<div id="top_ranking_tab_container"></div><div id="event_ranking_tab_container"></div>`;
            const max = ConfigHelper.getHHScriptVars("maxCollectionDelay");
            const t = readSecondsToRankReset();
            expect(t).toBeGreaterThanOrEqual(max + 60);
            expect(t).toBeLessThanOrEqual(max + 180);
        });
    });

    describe("on its page and in the panel", function () {
        beforeEach(() => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date("2025-06-15T12:00:00.000Z"));
            MockHelper.mockDomain("www.hentaiheroes.com");
            localStorage.clear();
            sessionStorage.clear();
            for (const timer of ['SeasonalEventRemainingTime', 'nextSeasonalEventCollectTime',
                'nextSeasonalEventCollectAllTime', 'nextMegaEventRankCollectTime', 'nextSeasonalCardCollectTime',
                'contestRemainingTime', 'nextContestTime']) clearTimer(timer);
            localStorage.setItem(STATE_KEY_PREFIX + "Setting_waitforContest", "true");
            localStorage.setItem(STATE_KEY_PREFIX + "Setting_safeSecondsForContest", "120");
            localStorage.setItem(STATE_KEY_PREFIX + "Setting_collectAllTimer", "12");
            noEvent();
        });
        afterEach(() => {
            jest.useRealTimers();
            document.body.innerHTML = '';
            localStorage.clear();
            sessionStorage.clear();
            delete (unsafeWindow as unknown as Record<string, unknown>).hero_has_mega_pass;
        });

        const switches = (collectOn: boolean, collectAllOn: boolean, freeCardOn = false) => {
            localStorage.setItem(COLLECT, String(collectOn));
            localStorage.setItem(COLLECT_ALL, String(collectAllOn));
            localStorage.setItem(FREE_CARD, String(freeCardOn));
        };
        // 60 s left of the contest, inside the 120 s of safety time.
        const waitForContest = () => {
            setTimer("contestRemainingTime", 60);
            setTimer("nextContestTime", 600);
        };

        it("is not ready with every switch off", function () {
            switches(false, false);
            expect([collect.isReady(), rankRewards.isReady(), freeCard.isReady()]).toEqual([false, false, false]);
        });

        it("has each block ready by its switch and its timer", function () {
            switches(true, false, true);
            expect([collect.isReady(), rankRewards.isReady(), freeCard.isReady()]).toEqual([true, true, true]);
            setTimer('nextSeasonalEventCollectTime', 600);
            expect([collect.isReady(), rankRewards.isReady(), freeCard.isReady()]).toEqual([false, true, true]);
            setTimer('nextMegaEventRankCollectTime', 600);
            setTimer('nextSeasonalCardCollectTime', 600);
            expect([rankRewards.isReady(), freeCard.isReady()]).toEqual([false, false]);
        });

        it("leaves the contest of the other two blocks to the scheduler", function () {
            expect("requiresCompetition" in collect).toBe(false);
            expect(rankRewards.requiresCompetition).toBe(true);
            expect(freeCard.requiresCompetition).toBe(true);
        });

        it("makes collecting wait for the next contest, but not collect all", function () {
            switches(true, false);
            waitForContest();
            expect(collect.isReady()).toBe(false);
            switches(true, true);
            expect(collect.isReady()).toBe(true);
        });

        it("opens collect all for an unknown end and inside the final window only", function () {
            switches(false, true);
            expect(collect.isReady()).toBe(true);
            // 36 h, the window is 12 h.
            setTimer('SeasonalEventRemainingTime', 129600);
            expect(collect.isReady()).toBe(false);
            setTimer('SeasonalEventRemainingTime', 3600);
            expect(collect.isReady()).toBe(true);
            setTimer('nextSeasonalEventCollectAllTime', 600);
            expect(collect.isReady()).toBe(false);
        });

        it("hides the claimed tiers and shortens the progress bar", function () {
            renderTrack([
                { tier: 1, free: "claimed", paid: "unclaimed" },
                { tier: 2, free: "unclaimed", paid: "unclaimed" },
                { tier: 3, free: "unclaimed", paid: "unclaimed" },
            ], false);
            $('#tier-1 .free-slot').addClass('claimed');

            seasonal.hideClaimedRewards();

            expect($('#tier-1')[0].style.display).toBe("none");
            expect($('#tier-2')[0].style.display).toBe("");
            // Two free slots are not claimed: 101 + 1 * 152.1, rounded down.
            expect($('.mega-progress-bar')[0].style.width).toBe("253px");
        });

        it("adds the collect-all button, which sweeps on a click and goes away", function () {
            switches(false, false);
            renderTrack([], false);
            document.querySelector('.mega-progress-bar-tiers')!.innerHTML =
                '<div class="mega-tier-container"><div class="free-slot"><button class="mega-claim-reward"></button></div></div>';
            seasonal.showOpenRewards(getText, getText);
            expect($('#home_tab_container .bottom-container #SeasonalCollectAll').length).toBe(1);

            document.querySelector('.mega-progress-bar-tiers')!.innerHTML = '';
            jest.mocked(console.log).mockClear();
            $('#SeasonalCollectAll').trigger('click');

            expect(logLines()).toContainEqual(expect.stringMatching(
                /:Going to collect all SeasonalEvent rewards after collect all button usage\.$/));
            expect($('#SeasonalCollectAll').length).toBe(0);
            expect($('.tooltipHH').length).toBe(0);
        });

        it("adds its page styles once per page load", function () {
            const savedAddStyle = window.GM_addStyle;
            const styles: string[] = [];
            window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
            jest.resetModules();
            require("../../../src/app/stateSetup");
            const feature = require("../../../src/features/seasonal/feature").seasonal as typeof seasonal;

            feature.onPage!();
            feature.onPage!();

            window.GM_addStyle = savedAddStyle;
            expect(styles).toHaveLength(2);
        });

        it("reads the end once per page load, and a collect run does not read it again", function () {
            const showEnd = (timeToEnd: string) => {
                document.body.innerHTML = `<div id="hh_hentai" page="${ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent")}">
                    <div class="mega-event-panel"><div class="mega-event-container"><div class="mega-timer">
                    <span rel="expires">${timeToEnd}</span></div></div></div></div>`;
            };
            // The end is remembered per page load, so load the feature anew.
            jest.resetModules();
            require("../../../src/app/stateSetup");
            const feature = require("../../../src/features/seasonal/feature").seasonal as typeof seasonal;
            const timers = require("../../../src/core/timers/timers") as typeof import("../../../src/core/timers/timers");

            showEnd("2h 30m");
            feature.blocks.collect.execute();
            expect(timers.getSecondsLeft('SeasonalEventRemainingTime')).toBe(9000);
            showEnd("1h");
            feature.blocks.collect.execute();
            expect(timers.getSecondsLeft('SeasonalEventRemainingTime')).toBe(3600);

            showEnd("2h");
            feature.onPage();
            expect(timers.getSecondsLeft('SeasonalEventRemainingTime')).toBe(7200);
            showEnd("1h");
            feature.onPage();
            feature.blocks.collect.execute();
            expect(timers.getSecondsLeft('SeasonalEventRemainingTime')).toBe(7200);
        });

        it("shows its row for collect all with its timer while an event runs", function () {
            switches(false, true);
            unsafeWindow.mega_event_active = true;
            expect(seasonal.timerRow.isShown()).toBe(false);
            setTimer('nextSeasonalEventCollectAllTime', 3600);
            expect(getTimer('nextSeasonalEventCollectAllTime')).not.toBe(-1);
            expect(seasonal.timerRow.isShown()).toBe(true);
            unsafeWindow.mega_event_active = false;
            expect(seasonal.timerRow.isShown()).toBe(false);
            unsafeWindow.mega_event_active = true;
            switches(false, false);
            expect(seasonal.timerRow.isShown()).toBe(false);
        });
    });
});
