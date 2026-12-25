import { getTimer, setTimer, setTimers } from "../../src/core/timers/timers";
import { HHStoredVarPrefixKey } from "../../src/config/HHStoredVars";
import { isEventActive, readRunningEventIds } from "../../src/mechanics/eventRegistry";
import { loadEventScript } from "../testHelpers/EventScript";
import { MockHelper } from "../testHelpers/MockHelpers";

const {
    checkNavigationAnswer, isEventVisitDue, isEventVisitWanted, readEventType, scanForDueEvents,
} = loadEventScript();

describe("the kinds of events", function() {
    const HTML_START = `<!DOCTYPE html><div id="hh_hentai" page="event"><p>Hello world</p></div>`;

    function createEventTab(eventId: string) {
        document.body.innerHTML = HTML_START + `<div id="contains_all"><div id="events"><div class="events-list">
                <a class="event-title ${eventId != '' ? 'active' : ''}" href="/event.html?tab=event_${eventId}">Event Name</a>
                <a class="event-title" href="/event.html?tab=event_0">Event Name</a>
            </div></div></div>`;
    }

    let nextTime: number;
    let pastTime: number;
    beforeAll(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2020-03-01'));
        nextTime = (new Date('2020-03-02')).getTime();
        pastTime = (new Date('2020-02-01')).getTime();
    });

    afterAll(() => {
        jest.useRealTimers();
    });

    beforeEach(() => {
        document.body.innerHTML = HTML_START;
        sessionStorage.removeItem(HHStoredVarPrefixKey + "Temp_eventsList");

        localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'false');
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEventMythic", 'false');
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_bossBangEvent", 'false');
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_sultryMysteriesEventRefreshShop", 'false');
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_autodpEventCollect", 'false');
        MockHelper.mockDomain();
    });
    


    // An event the script only collects on needs one of its collect switches,
    // or a pending manual collect-all; being unlocked is not enough.
    describe("isEventVisitWanted: which collect-only events are worth a visit", function () {
        const setting = (key: string, value: string) => localStorage.setItem(HHStoredVarPrefixKey + key, value);
        afterEach(() => {
            jest.restoreAllMocks();
            for (const key of ["Setting_autodpEventCollectAll","Setting_autoLivelySceneEventCollect",
                "Setting_autoLivelySceneEventCollectAll", "Temp_lseManualCollectAll"]) {
                localStorage.removeItem(HHStoredVarPrefixKey + key);
            }
        });

        it("Double Penetration and Lively Scene need their collect switch", function () {
            expect(isEventVisitWanted('dp_event_7')).toBe(false);
            setting("Setting_autodpEventCollect", 'true');
            expect(isEventVisitWanted('dp_event_7')).toBe(true);
            expect(isEventVisitWanted('lively_scene_event_3')).toBe(false);
            setting("Setting_autoLivelySceneEventCollectAll", 'true');
            expect(isEventVisitWanted('lively_scene_event_3')).toBe(true);
        });
    });

    describe("isEventActive", function () {
        beforeEach(() => {
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", JSON.stringify({}))
        });

        it("default", function () {
            expect(isEventActive('')).toBeFalsy();
            expect(isEventActive('event_666')).toBeFalsy();
            expect(isEventActive('mythic_event_99')).toBeFalsy();
        });

        it("Event date", function () {
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"event_666":{"id":"event_666","type":"event","seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false},"mythic_event_99":{"id":"mythic_event_99","type":"mythic","isMythic":true,"seconds_before_end":${pastTime},"next_refresh":${nextTime},"isCompleted":false}}`);

            expect(isEventActive('')).toBeFalsy();
            expect(isEventActive('event_666')).toBeTruthy();
            expect(isEventActive('mythic_event_99')).toBeFalsy();
        });

        it("Event completed", function () {
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"event_666":{"id":"event_666","type":"event","seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false},"mythic_event_99":{"id":"mythic_event_99","type":"mythic","isMythic":true,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":true}}`)

            expect(isEventActive('')).toBeFalsy();
            expect(isEventActive('event_666')).toBeTruthy();
            expect(isEventActive('mythic_event_99')).toBeFalsy();
        });
    });


    describe("the type of an event by its id", function () {
        it("default", function () {
            expect(readEventType('event_x')).toBe('event');
            expect(readEventType('mythic_event_x')).toBe('mythic');
            expect(readEventType('boss_bang_event_x')).toBe('bossBang');
            expect(readEventType('sm_event_x')).toBe('sultryMysteries');
            expect(readEventType('dp_event_x')).toBe('doublePenetration');
            expect(readEventType('path_event_x')).toBe('poa');
            expect(readEventType('cumback_contest_x')).toBe('cumback');
            expect(readEventType('kinky_event_x')).toBe('kinky');
            expect(readEventType('lively_scene_event_x')).toBe('livelyscene');
            expect(readEventType('legendary_contest_x')).toBeUndefined();
            expect(readEventType('dpg_event_x')).toBeUndefined();
        });
        it("numbers", function () {
            expect(readEventType('event_1')).toBe('event');
            expect(readEventType('event_99999999999999999999999999999999999999999999')).toBe('event');
        });
    });


    describe("isEventVisitDue", function () {

        beforeEach(() => {
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", JSON.stringify({}))
        });

        it("default", function () {
            expect(isEventVisitDue('')).toBeFalsy();
            expect(isEventVisitDue('event_666')).toBeFalsy();
            expect(isEventVisitDue('mythic_event_99')).toBeFalsy();
            expect(isEventVisitDue('IDK_event_555')).toBeFalsy();
        });

        it("plusEvent activated and no event stored", function () {
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
            expect(isEventVisitDue('')).toBeFalsy();
            expect(isEventVisitDue('event_666')).toBeTruthy();
            expect(isEventVisitDue('mythic_event_99')).toBeFalsy();
            expect(isEventVisitDue('IDK_event_555')).toBeFalsy();
        });

        it("mythic activated and no event stored", function () {
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEventMythic", 'true');
            expect(isEventVisitDue('')).toBeFalsy();
            expect(isEventVisitDue('event_666')).toBeFalsy();
            expect(isEventVisitDue('mythic_event_99')).toBeTruthy();
            expect(isEventVisitDue('IDK_event_555')).toBeFalsy();
        });

        it("Event completed", function () {
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEventMythic", 'true');
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"mythic_event_99":{"id":"mythic_event_99","type":"mythic","isMythic":true,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":true}}`)

            expect(isEventVisitDue('')).toBeFalsy();
            expect(isEventVisitDue('event_666')).toBeTruthy();
            expect(isEventVisitDue('mythic_event_99')).toBeFalsy();
        });

        it("Need refresh", function () {
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEventMythic", 'true');
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"event_666":{"id":"event_666","type":"event","seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false},"mythic_event_99":{"id":"mythic_event_99","type":"mythic","isMythic":true,"seconds_before_end":${nextTime},"next_refresh":${pastTime},"isCompleted":false}}`);

            expect(isEventVisitDue('')).toBeFalsy();
            expect(isEventVisitDue('event_666')).toBeFalsy();
            expect(isEventVisitDue('mythic_event_99')).toBeTruthy();
        });

        it("Mythic next wave", function () {
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEventMythic", 'true');
            setTimers({ "eventMythicNextWave": pastTime});
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"mythic_event_99":{"id":"mythic_event_99","type":"mythic","isMythic":true,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false}}`);

            expect(isEventVisitDue('mythic_event_99')).toBeTruthy();
        });
    });


    describe("scanForDueEvents", function () {

        it("default", function () {
            const { eventIDs, bossBangEventIDs } = scanForDueEvents();
            expect(eventIDs).toEqual([]);
            expect(bossBangEventIDs).toEqual([]);
        });

        it("No more event active but some saved", function () {
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"mythic_event_99":{"id":"mythic_event_99","type":"mythic","isMythic":true,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false}}`);

            const { eventIDs, bossBangEventIDs } = scanForDueEvents();
            expect(eventIDs).toEqual([]);
            expect(bossBangEventIDs).toEqual([]);
        });

        it("New event active but not activated in settings", function () {
            createEventTab('666');
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'false');

            const { eventIDs, bossBangEventIDs } = scanForDueEvents();
            expect(eventIDs).toEqual([]);
            expect(bossBangEventIDs).toEqual([]);
        });

        it("New event active but some saved", function () {
            createEventTab('666');
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"event_99":{"id":"event_99","type":"event","isMythic":false,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false}}`);

            const { eventIDs, bossBangEventIDs } = scanForDueEvents();
            expect(eventIDs).toEqual(['event_666', 'event_0']);
            expect(bossBangEventIDs).toEqual([]);
        });

        it("Event active and already saved", function () {
            createEventTab('666');
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"event_666":{"id":"event_666","type":"event","isMythic":false,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false}}`);

            const { eventIDs, bossBangEventIDs } = scanForDueEvents();
            expect(eventIDs).toEqual(['event_0']);
            expect(bossBangEventIDs).toEqual([]);
        });

        it("Event active and to be checked again", function () {
            createEventTab('666');
            localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
            sessionStorage.setItem(HHStoredVarPrefixKey + "Temp_eventsList", `{"event_666":{"id":"event_666","type":"event","isMythic":false,"seconds_before_end":${nextTime},"next_refresh":${pastTime},"isCompleted":false}}`);

            const { eventIDs, bossBangEventIDs } = scanForDueEvents();
            expect(eventIDs).toEqual(['event_666', 'event_0']);
            expect(bossBangEventIDs).toEqual([]);
        });
    });

    // #1925: an SM entry outlived its event; the held Sultry Mysteries run
    // navigated to the dead tab, the game sent it home, for hours.
    describe("events the game no longer has", function () {
        const HOME_START = `<!DOCTYPE html><div id="hh_hentai" page="home"><p>Hello world</p></div>`;
        const LIST = HHStoredVarPrefixKey + "Temp_eventsList";
        const GONE = HHStoredVarPrefixKey + "Temp_eventsGone";
        const NAV = HHStoredVarPrefixKey + "Temp_lastNavTarget";
        const sm = (end: number) => `{"sm_event_49":{"id":"sm_event_49","type":"sultryMysteries","seconds_before_end":${end},"next_refresh":${end},"isCompleted":false}}`;

        // The widget markup as measured on home.html.
        function home(tabs: string[] | null) {
            document.body.innerHTML = HOME_START + `<div id="contains_all"><div id="homepage">`
                + (tabs === null ? `` : `<div class="event-widget special-fullscreen-view" rel="event_widget"><div class="event-thumbnail"><div class="event-timer bar-wrapper">`
                    + tabs.map(t => `<a class="over" rel="${t.replace(/_\d+$/, '')}" href="/event.html?tab=${t}"><p>Name</p>`
                        + `<div class="timer-box" data-type="x" data-ongoing="1" data-time="75996"></div></a>`).join('')
                    + `</div></div></div>`)
                + `</div></div>`;
        }

        beforeEach(() => {
            sessionStorage.removeItem(GONE);
            sessionStorage.removeItem(NAV);
        });

        it("the case from the report: an entry past its end is no Sultry Mysteries event any more", function () {
            sessionStorage.setItem(LIST, sm(pastTime));
            expect(readRunningEventIds('sultryMysteries')).toEqual([]);
        });

        it("an entry the home page no longer shows is dropped there, whatever its stored end says", function () {
            sessionStorage.setItem(LIST, sm(nextTime));
            home(['legendary_contest_78']);
            scanForDueEvents();
            expect(sessionStorage.getItem(LIST)).toBeNull();
            expect(readRunningEventIds('sultryMysteries')).toEqual([]);
        });

        it("an entry the home page shows stays", function () {
            sessionStorage.setItem(LIST, sm(nextTime));
            home(['sm_event_49']);
            scanForDueEvents();
            expect(readRunningEventIds('sultryMysteries')).toEqual(['sm_event_49']);
        });

        it("a home page without the widget area decides nothing", function () {
            sessionStorage.setItem(LIST, sm(nextTime));
            home(null);
            scanForDueEvents();
            expect(readRunningEventIds('sultryMysteries')).toEqual(['sm_event_49']);
        });

        it("an expired entry is dropped on any page, not only on home", function () {
            sessionStorage.setItem(LIST, sm(pastTime));
            createEventTab('666');
            scanForDueEvents();
            expect(sessionStorage.getItem(LIST)).toBeNull();
        });

        describe("the answer to a navigation", function () {
            const LOAD = (new Date('2020-03-01')).getTime();
            const asked = (tab: string) => sessionStorage.setItem(NAV, JSON.stringify({ page: 'event', tab, at: LOAD - 2000 }));

            afterEach(() => localStorage.removeItem(HHStoredVarPrefixKey + "Setting_sultryMysteriesAutoOpen"));

            it("sent back to home: the event is dropped, and the event page's list does not bring it back", function () {
                sessionStorage.setItem(LIST, sm(nextTime));
                asked('sm_event_49');
                home(['legendary_contest_78']);
                checkNavigationAnswer(LOAD);
                expect(sessionStorage.getItem(LIST)).toBeNull();
                expect(sessionStorage.getItem(NAV)).toBeNull();

                localStorage.setItem(HHStoredVarPrefixKey + "Setting_sultryMysteriesAutoOpen", 'true');
                document.body.innerHTML = HTML_START + `<div id="contains_all"><div id="events"><div class="events-list">
                    <a class="event-title active" href="/event.html?tab=event_1">A</a>
                    <a class="event-title" href="/event.html?tab=sm_event_49">B</a></div></div></div>`;
                const { eventIDs } = scanForDueEvents();
                expect(eventIDs).not.toContain('sm_event_49');
            });

            it("a wrong verdict: the home page still shows the event, so it counts again at once", function () {
                sessionStorage.setItem(LIST, `{"event_7":{"id":"event_7","type":"event","isMythic":false,"seconds_before_end":${nextTime},"next_refresh":${nextTime},"isCompleted":false}}`);
                asked('event_7');
                home(['event_7']);
                checkNavigationAnswer(LOAD);
                expect(sessionStorage.getItem(GONE)).not.toBeNull();

                localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
                const { eventIDs } = scanForDueEvents();
                expect(eventIDs).toContain('event_7');
                expect(JSON.parse(sessionStorage.getItem(GONE) || '{}')).toEqual({});
            });

            it("served: nothing changes", function () {
                sessionStorage.setItem(LIST, sm(nextTime));
                asked('sm_event_49');
                createEventTab('666');
                checkNavigationAnswer(LOAD);
                expect(readRunningEventIds('sultryMysteries')).toEqual(['sm_event_49']);
                expect(sessionStorage.getItem(GONE)).toBeNull();
            });

            it("an event page that shows a refused id again lifts the refusal", function () {
                sessionStorage.setItem(GONE, JSON.stringify({ event_666: LOAD }));
                createEventTab('666');
                localStorage.setItem(HHStoredVarPrefixKey + "Setting_plusEvent", 'true');
                const { eventIDs } = scanForDueEvents();
                expect(eventIDs).toContain('event_666');
            });
        });
    });

    describe("boss bang timer cleanup on the home page", function () {
        // The home page is what carries the event widgets; scanForDueEvents
        // only evaluates the widget queries there.
        const HOME_START = `<!DOCTYPE html><div id="hh_hentai" page="home"><p>Hello world</p></div>`;

        function homeWithBossBang(present: boolean) {
            document.body.innerHTML = HOME_START
                + `<div id="contains_all"><div id="homepage"><div class="event-widget">`
                + (present ? `<a rel="boss_bang_event" href="/event.html?tab=boss_bang_event_5"><span>Boss Bang</span></a>` : ``)
                + `</div></div></div>`;
        }

        it("clears nextBossBangTime once the event widget is gone", function () {
            homeWithBossBang(false);
            setTimer('nextBossBangTime', 1);
            setTimer('eventBossBangGoing', 1);

            scanForDueEvents();

            expect(getTimer('nextBossBangTime')).toEqual(-1);
            expect(getTimer('eventBossBangGoing')).toEqual(-1);
        });

        it("leaves the DP, Lively Scene and seasonal collect switches on when their banners are gone", function () {
            homeWithBossBang(false);
            const keys = ['Setting_autodpEventCollect', 'Setting_autoLivelySceneEventCollect',
                'Setting_autoSeasonalEventCollect', 'Setting_autoSeasonalEventCollectAll'];
            keys.forEach(key => localStorage.setItem(HHStoredVarPrefixKey + key, 'true'));

            scanForDueEvents();

            keys.forEach(key => expect(localStorage.getItem(HHStoredVarPrefixKey + key)).toEqual('true'));
        });

        it("keeps the timers while the event is still running", function () {
            homeWithBossBang(true);
            setTimer('nextBossBangTime', 3600);
            setTimer('eventBossBangGoing', 3600);

            scanForDueEvents();

            expect(getTimer('nextBossBangTime')).not.toEqual(-1);
            expect(getTimer('eventBossBangGoing')).not.toEqual(-1);
        });

        it("leaves the PoV/PoG/Seasonal collect-all timers alone -- their own block re-arms them", function () {
            homeWithBossBang(false);
            setTimer('nextPoVCollectAllTime', 1);
            setTimer('nextPoGCollectAllTime', 1);
            setTimer('nextSeasonalEventCollectAllTime', 1);

            scanForDueEvents();

            expect(getTimer('nextPoVCollectAllTime')).not.toEqual(-1);
            expect(getTimer('nextPoGCollectAllTime')).not.toEqual(-1);
            expect(getTimer('nextSeasonalEventCollectAllTime')).not.toEqual(-1);
        });
    });

});