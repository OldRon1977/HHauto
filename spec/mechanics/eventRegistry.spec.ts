import {
    absentFromHome,
    chooseEventToVisit,
    createEventEntry,
    EVENTS_GONE_MAX,
    expiredIds,
    forgetEventGone,
    isEventGone,
    markEventGone,
    markEventStale,
    NAV_ANSWER_WINDOW_MS,
    readEventList,
    readStaleEventIds,
    removeEventEntry,
    startEventEndTimer,
    storeEventList,
    wasSentAway,
} from "../../src/mechanics/eventRegistry";
import "../../src/app/stateSetup";
import { STATE_KEY_PREFIX } from "../../src/core/state/stateRegistry";
import { getSecondsLeft, setTimers } from "../../src/core/timers/timers";

const LIST_KEY = STATE_KEY_PREFIX + "Temp_eventsList";

describe("eventRegistry: the entries", function () {
    const NOW = Date.UTC(2026, 0, 5, 12);

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        sessionStorage.removeItem(LIST_KEY);
        setTimers({});
        document.body.innerHTML = "";
    });
    afterEach(() => jest.useRealTimers());

    const showCountdown = (text: string) => {
        document.body.innerHTML = `<div id="contains_all"><div id="events"><div class="nc-panel">
            <div class="timer"><span rel="expires">${text}</span></div></div></div></div>`;
    };

    it("an entry carries both times in ms, under the stored names", function () {
        expect(createEventEntry({ eventId: "event_7", eventType: "event" }, 90, 3600, false)).toEqual({
            id: "event_7",
            type: "event",
            seconds_before_end: NOW + 90_000,
            next_refresh: NOW + 3_600_000,
            isCompleted: false,
        });
    });

    describe("the events due for a visit", function () {
        const MYTHIC_ENABLED = STATE_KEY_PREFIX + "Setting_plusEventMythic";
        const HOUR = 3_600_000;

        const store = (list: object) => sessionStorage.setItem(LIST_KEY, JSON.stringify(list));
        const readStored = () => {
            const text = sessionStorage.getItem(LIST_KEY);
            return text === null ? null : JSON.parse(text);
        };

        afterEach(() => localStorage.removeItem(MYTHIC_ENABLED));

        it("none without a list", function () {
            expect(readStaleEventIds()).toEqual([]);
        });

        it("those whose next_refresh has passed, in the order of the list (#1673)", function () {
            store({
                event_251: { id: "event_251", next_refresh: NOW + 1 },
                path_event_76: { id: "path_event_76", next_refresh: NOW },
                event_252: { id: "event_252", next_refresh: NOW - HOUR },
            });
            expect(readStaleEventIds()).toEqual(["path_event_76", "event_252"]);
        });

        it("those without a readable next_refresh", function () {
            store({ none: { id: "none" }, text: { id: "text", next_refresh: "oops" } });
            expect(readStaleEventIds()).toEqual(["none", "text"]);
        });

        it("no completed one", function () {
            store({ event_7: { id: "event_7", isCompleted: true, next_refresh: NOW - HOUR } });
            expect(readStaleEventIds()).toEqual([]);
        });

        it("a made-up id for a list that cannot be read, so that the page is visited", function () {
            sessionStorage.setItem(LIST_KEY, "not-json");
            expect(readStaleEventIds()).toEqual(["__parse_error__"]);
        });

        describe("mythic wave due (#1962)", function () {
            const storeMythic = (changes: object = {}) => store({
                event_306: { id: "event_306", next_refresh: NOW + HOUR },
                mythic_event_307: { id: "mythic_event_307", isMythic: true, next_refresh: NOW + HOUR, ...changes },
            });
            const WAVE_DUE = { eventMythicNextWave: NOW - 1000 };

            beforeEach(() => {
                localStorage.setItem(MYTHIC_ENABLED, "true");
                setTimers({ ...WAVE_DUE });
            });

            it("the mythic event although its next_refresh is ahead, and no other", function () {
                storeMythic();
                expect(readStaleEventIds()).toEqual(["mythic_event_307"]);
            });

            it("not while the wave timer runs, nor without one", function () {
                storeMythic();
                setTimers({ eventMythicNextWave: NOW + 1000 });
                expect(readStaleEventIds()).toEqual([]);
                setTimers({});
                expect(readStaleEventIds()).toEqual([]);
            });

            it("not a completed one, nor with +Mythic switched off", function () {
                storeMythic({ isCompleted: true });
                expect(readStaleEventIds()).toEqual([]);
                storeMythic();
                localStorage.setItem(MYTHIC_ENABLED, "false");
                expect(readStaleEventIds()).toEqual([]);
            });
        });

        // An expired entry can never be refreshed: due forever, it kept the
        // event page reloading (#1738).
        it("expired events are dropped from the storage instead of being due", function () {
            const running = { id: "event_8", seconds_before_end: NOW + 1, next_refresh: NOW - HOUR };
            store({
                lively_scene_event_12: { id: "lively_scene_event_12", seconds_before_end: NOW, next_refresh: NOW - HOUR },
                event_8: running,
            });
            expect(readStaleEventIds()).toEqual(["event_8"]);
            expect(readStored()).toEqual({ event_8: running });
        });

        it("the key goes with the last expired event", function () {
            store({ a: { id: "a", seconds_before_end: NOW - 2 }, b: { id: "b", seconds_before_end: NOW - 1 } });
            expect(readStaleEventIds()).toEqual([]);
            expect(readStored()).toBeNull();
        });

        it("an entry without a readable end stays", function () {
            const list = {
                partial: { id: "partial", next_refresh: NOW + HOUR },
                text: { id: "text", seconds_before_end: "not-a-number", next_refresh: NOW + HOUR },
            };
            store(list);
            readStaleEventIds();
            expect(readStored()).toEqual(list);
        });

        it("the visit goes to a due event before one seen for the first time", function () {
            store({ event_7: { id: "event_7", next_refresh: NOW - 1 } });
            expect(chooseEventToVisit(["mythic_event_42"])).toBe("event_7");
        });

        it("else to the first one seen that the list does not know", function () {
            store({ event_7: { id: "event_7", next_refresh: NOW + HOUR } });
            expect(chooseEventToVisit(["event_7", "mythic_event_42", "event_9"])).toBe("mythic_event_42");
            expect(chooseEventToVisit(["event_7"])).toBeUndefined();
            expect(chooseEventToVisit([])).toBeUndefined();
        });
    });

    it("the end timer follows the countdown of the page", function () {
        showCountdown("2h 30m");
        expect(startEventEndTimer("eventGoing", 3600)).toBe(9000); // 2 * 3600 + 30 * 60
        expect(getSecondsLeft("eventGoing")).toBe(9000);
    });

    it("without a countdown the timer runs until the next visit and the end counts as 15 to 17 minutes away", function () {
        const secondsLeft = startEventEndTimer("eventGoing", 3600);
        expect(getSecondsLeft("eventGoing")).toBe(3600);
        expect(secondsLeft).toBeGreaterThanOrEqual(900);
        expect(secondsLeft).toBeLessThanOrEqual(1020);
    });

    it("markEventStale makes a known event due and leaves an unknown one out", function () {
        sessionStorage.setItem(LIST_KEY, JSON.stringify({ a: { id: "a", type: "event", next_refresh: NOW + 1 } }));
        markEventStale("a");
        markEventStale("b");
        expect(JSON.parse(sessionStorage.getItem(LIST_KEY) || "")).toEqual({ a: { id: "a", type: "event", next_refresh: 0 } });
    });

    it("an unreadable list reads as empty, an empty one is not kept", function () {
        for (const broken of ["null", "[]", "{", "5"]) {
            sessionStorage.setItem(LIST_KEY, broken);
            expect(readEventList()).toEqual({});
        }
        storeEventList({});
        expect(sessionStorage.getItem(LIST_KEY)).toBeNull();
    });
});

// Is the event still there (#1925)? The game sends a tab that no longer exists
// back to home.html, and shows a widget on home for every running event --
// both measured on the test account.
describe("eventRegistry: is the event still there", function () {
    const LOAD = 1_000_000;

    describe("wasSentAway", function () {
        const target = (over: Partial<{ page: string; tab: string | null; at: number }> = {}) =>
            ({ page: 'event', tab: 'sm_event_49', at: LOAD - 3000, ...over });

        it("the load right after asking for an event tab lands on home: the tab is gone", function () {
            expect(wasSentAway(target(), LOAD, 'home', 'event', 'home')).toBe('sm_event_49');
        });

        it("the event page was served: nothing is gone", function () {
            expect(wasSentAway(target(), LOAD, 'event', 'event', 'home')).toBeNull();
        });

        it("landing anywhere but home says nothing -- the logged-out intro, a maintenance page", function () {
            expect(wasSentAway(target(), LOAD, '', 'event', 'home')).toBeNull();
            expect(wasSentAway(target(), LOAD, 'shop', 'event', 'home')).toBeNull();
        });

        it("a clock rounded by the browser does not hide the answer", function () {
            // Firefox with resistFingerprinting rounds both clocks
            expect(wasSentAway(target({ at: LOAD + 50 }), LOAD, 'home', 'event', 'home')).toBe('sm_event_49');
        });

        it("only the load that answers the navigation counts", function () {
            expect(wasSentAway(target({ at: LOAD + 5000 }), LOAD, 'home', 'event', 'home')).toBeNull();
            // a load long after it
            expect(wasSentAway(target({ at: LOAD - NAV_ANSWER_WINDOW_MS - 1 }), LOAD, 'home', 'event', 'home')).toBeNull();
        });

        it("a navigation without a tab, or to another page, decides nothing", function () {
            expect(wasSentAway(null, LOAD, 'home', 'event', 'home')).toBeNull();
            expect(wasSentAway(target({ tab: null }), LOAD, 'home', 'event', 'home')).toBeNull();
            expect(wasSentAway(target({ page: '/shop.html', tab: null }), LOAD, 'home', 'event', 'home')).toBeNull();
        });
    });

    it("absentFromHome: the registry ids without a widget", function () {
        expect(absentFromHome(['sm_event_49', 'event_7'], ['event_7', 'legendary_contest_78'])).toEqual(['sm_event_49']);
        expect(absentFromHome(['sm_event_49'], [])).toEqual(['sm_event_49']);
    });

    it("expiredIds: past ends only; an entry without a usable end stays", function () {
        const list = {
            a: { seconds_before_end: LOAD - 1 },
            b: { seconds_before_end: LOAD + 1 },
            c: { seconds_before_end: 'x' },
            d: {},
        };
        expect(expiredIds(list, LOAD)).toEqual(['a']);
    });

    describe("gone ids", function () {
        beforeEach(() => sessionStorage.removeItem(STATE_KEY_PREFIX + "Temp_eventsGone"));

        it("hold without a time limit, until the game shows the event again", function () {
            markEventGone('sm_event_49', LOAD);
            expect(isEventGone('sm_event_49')).toBe(true);
            expect(isEventGone('event_7')).toBe(false);
            forgetEventGone('sm_event_49');
            expect(isEventGone('sm_event_49')).toBe(false);
        });

        it("keep only the newest ones", function () {
            for (let i = 0; i <= EVENTS_GONE_MAX; i++) markEventGone('event_' + i, LOAD + i);
            const stored = JSON.parse(sessionStorage.getItem(STATE_KEY_PREFIX + "Temp_eventsGone") || '{}');
            expect(Object.keys(stored).length).toBe(EVENTS_GONE_MAX);
            expect(isEventGone('event_0')).toBe(false);
            expect(isEventGone('event_' + EVENTS_GONE_MAX)).toBe(true);
        });
    });

    it("removeEventEntry drops one id and the whole key with the last one", function () {
        const key = STATE_KEY_PREFIX + "Temp_eventsList";
        sessionStorage.setItem(key, JSON.stringify({ a: { id: 'a' }, b: { id: 'b' } }));
        expect(removeEventEntry('a')).toBe(true);
        expect(JSON.parse(sessionStorage.getItem(key) || '{}')).toEqual({ b: { id: 'b' } });
        expect(removeEventEntry('a')).toBe(false);
        expect(removeEventEntry('b')).toBe(true);
        expect(sessionStorage.getItem(key)).toBeNull();
    });
});
