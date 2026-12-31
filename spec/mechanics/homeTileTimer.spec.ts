import { getSecondsLeft, getTimer, setTimer, setTimers } from "../../src/core/timers/timers";
import { showTimeLeftOnHomeTile } from "../../src/mechanics/homeTileTimer";

const showOnTile = (endAtSeconds: number | undefined) => showTimeLeftOnHomeTile({
    tile: "path-of-valor",
    badgeId: "HHAutoPoVTimer",
    otherBadgeId: "otherScriptTime",
    timer: "PoVRemainingTime",
    readEndAtSeconds: () => endAtSeconds,
});

const HOME_PAGE = '<div id="homepage"><a rel="path-of-valor"><div class="notif-position"><span>Path</span></div></a></div>';
const badge = () => document.getElementById('HHAutoPoVTimer');

describe("homeTileTimer", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2025-06-15T12:00:00.000Z'));
        setTimers({});
        localStorage.clear();
        sessionStorage.clear();
        document.body.innerHTML = HOME_PAGE;
    });

    afterEach(() => {
        jest.useRealTimers();
        document.body.innerHTML = '';
    });

    it("writes the time left on the tile and keeps one badge up to date", () => {
        setTimer('PoVRemainingTime', 300);
        showOnTile(undefined);
        expect(badge()!.innerText).toBe('05:00');
        expect(badge()!.parentElement!.matches('a[rel="path-of-valor"] .notif-position > span')).toBe(true);
        jest.advanceTimersByTime(100_000);
        showOnTile(undefined);
        expect(badge()!.innerText).toBe('03:20');
        expect(document.querySelectorAll('#HHAutoPoVTimer')).toHaveLength(1);
    });

    it("removes the badge when another script shows the time", () => {
        setTimer('PoVRemainingTime', 300);
        showOnTile(undefined);
        document.body.insertAdjacentHTML('beforeend', '<span id="otherScriptTime"></span>');
        showOnTile(undefined);
        expect(badge()).toBeNull();
        showOnTile(undefined);
        expect(badge()).toBeNull();
    });

    it("does nothing on a home page without the tile", () => {
        document.body.innerHTML = '<div id="homepage"></div>';
        setTimer('PoVRemainingTime', 300);
        expect(() => showOnTile(undefined)).not.toThrow();
        expect(badge()).toBeNull();
    });

    it("without a timer, sets it from the stored end and shows nothing yet", () => {
        // 2025-06-15T12:00:00Z is 1749988800 s; the event ends 500 s later.
        showOnTile(1749989300);
        expect(getSecondsLeft('PoVRemainingTime')).toBe(500);
        expect(badge()).toBeNull();
    });

    it("without a timer and without a stored end, leaves the timer missing", () => {
        showOnTile(undefined);
        expect(getTimer('PoVRemainingTime')).toBe(-1);
        expect(badge()).toBeNull();
    });

    it("adds one style per badge, also while the tile is missing", () => {
        const savedAddStyle = window.GM_addStyle;
        const styles: string[] = [];
        window.GM_addStyle = ((css: string) => { styles.push(css); }) as unknown as typeof GM_addStyle;
        setTimer('PoVRemainingTime', 300);
        const show = (badgeId: string) => showTimeLeftOnHomeTile({
            tile: "no-such-tile", badgeId, otherBadgeId: "otherScriptTime", timer: "PoVRemainingTime",
        });

        show("styledOnceA");
        show("styledOnceA");
        show("styledOnceB");
        show("styledOnceB");

        window.GM_addStyle = savedAddStyle;
        expect(styles.map((css) => css.split("{")[0])).toEqual(["#styledOnceA", "#styledOnceB"]);
    });
});
