/**
 * closeReloadingRewardPopup -- issue #1908.
 *
 * Path of Attraction switched autoLoop off, clicked Claim and looked for the
 * reward popup twice, at fixed times. Measured on the PoA page with the claim
 * answer held back 3.5 s: the popup came at about 4 s, both looks had missed
 * it, and nothing closed it, reloaded the page or restarted the loop for the
 * 75 s watched. With the answer after 300 ms the popup was closed and the
 * page reloaded.
 */
import { setAutoLoopKick } from "../../src/core/scheduler/autoLoopKick";
import { _resetPageNavigationServiceForTests } from "../../src/game/PageNavigationService";
import { closeReloadingRewardPopup } from "../../src/mechanics/rewardPopup";
import { MockHelper } from "../testHelpers/MockHelpers";
import "../../src/app/stateSetup";

const SWITCH_KEY = "HHAuto_Temp_autoLoop";
const INTERVAL_KEY = "HHAuto_Temp_autoLoopTimeMili";
const NAV_KEY = "HHAuto_Temp_lastNavTarget";

describe("closeReloadingRewardPopup -- #1908", () => {
    // jsdom has no layout, so jQuery's :visible never matches there.
    const pseudos = ($.expr as unknown as { pseudos: Record<string, unknown> }).pseudos;
    const visible = pseudos.visible;
    const loop = jest.fn();
    const closed = jest.fn();
    let restoreLocation: () => void;

    // jsdom cannot reload; the reload shows in the log and in the recorded target.
    const reloads = () => jest.mocked(console.log).mock.calls
        .filter(c => String(c[0]).endsWith(":safeReload: scheduled in 300ms")).length;
    const navTarget = () => JSON.parse(sessionStorage.getItem(NAV_KEY) ?? "null");

    beforeAll(() => { pseudos.visible = () => true; });
    afterAll(() => { pseudos.visible = visible; });

    beforeEach(() => {
        jest.useFakeTimers();
        jest.spyOn(Math, "random").mockReturnValue(0);
        jest.spyOn(console, "log").mockImplementation(() => {});
        // jsdom reports every navigation as not implemented.
        jest.spyOn(console, "error").mockImplementation(() => {});
        restoreLocation = MockHelper.snapshotLocation();
        MockHelper.mockDomain("www.hentaiheroes.com", "/home.html");
        _resetPageNavigationServiceForTests();
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(SWITCH_KEY, "false");
        localStorage.setItem(INTERVAL_KEY, "1000");
        loop.mockClear();
        closed.mockClear();
        setAutoLoopKick(loop);
    });

    afterEach(() => {
        setAutoLoopKick(() => {});
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        restoreLocation();
        document.body.innerHTML = "";
        localStorage.clear();
        sessionStorage.clear();
    });

    function showPopup() {
        document.body.innerHTML = '<div id="rewards_popup"><button class="blue_button_L">OK</button></div>';
        $("#rewards_popup button").on("click", () => {
            closed();
            document.body.innerHTML = "";
        });
    }

    it("closes a popup that is already there", async () => {
        showPopup();

        void closeReloadingRewardPopup();
        await jest.advanceTimersByTimeAsync(0);

        expect(closed).toHaveBeenCalledTimes(1);
    });

    it("still closes a popup that comes 4 s after the claim, as measured", async () => {
        setTimeout(showPopup, 4000);

        void closeReloadingRewardPopup();
        await jest.advanceTimersByTimeAsync(4250);

        expect(closed).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem(SWITCH_KEY)).toBe("false");
    });

    it("reloads the page itself, 10 s after closing the popup did not", async () => {
        showPopup();

        const done = closeReloadingRewardPopup();
        await jest.advanceTimersByTimeAsync(9999);
        expect(reloads()).toBe(0);
        await jest.advanceTimersByTimeAsync(1);
        await done;

        expect(reloads()).toBe(1);
        // 300 ms delay and 250 ms AJAX settle.
        await jest.advanceTimersByTimeAsync(550);
        expect(navTarget()).toMatchObject({ page: "/home.html" });
        await jest.advanceTimersByTimeAsync(19_450);
        expect(reloads()).toBe(1);
        expect(loop).not.toHaveBeenCalled();
    });

    it("restarts the loop when no popup appears within 15 s, without reloading", async () => {
        const done = closeReloadingRewardPopup();
        await jest.advanceTimersByTimeAsync(14_999);
        expect(sessionStorage.getItem(SWITCH_KEY)).toBe("false");
        await jest.advanceTimersByTimeAsync(1);
        await done;
        expect(sessionStorage.getItem(SWITCH_KEY)).toBe("true");

        await jest.advanceTimersByTimeAsync(20_000);
        expect(loop).toHaveBeenCalledTimes(1);
        expect(jest.mocked(console.log).mock.calls.join("\n")).not.toContain("safeReload");
        expect(navTarget()).toBeNull();
    });
});
