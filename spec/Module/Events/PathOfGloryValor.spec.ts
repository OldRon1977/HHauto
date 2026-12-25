import { PathOfGlory } from "../../../src/Module/Events/PathOfGlory";
import { PathOfValue } from "../../../src/Module/Events/PathOfValue";
import { ConfigHelper } from "../../../src/game/ConfigHelper";
import { Timers, setTimer } from "../../../src/core/timers/timers";
import { HHStoredVarPrefixKey } from "../../../src/config/HHStoredVars";
import { SK } from "../../../src/config/StorageKeys";
import { MockHelper } from "../../testHelpers/MockHelpers";
import * as PageHelper from "../../../src/game/PageHelper";
import * as Log from "../../../src/core/log/log";
import * as AjaxTracker from "../../../src/game/ajaxTracker";

jest.mock("../../../src/game/PageNavigationService", () => ({
    gotoPage: jest.fn().mockReturnValue(true),
    safeReload: jest.fn(),
    safeNavigateHref: jest.fn(),
    addNutakuSession: jest.fn((x: unknown) => x),
}));

/**
 * Path of Glory and Path of Valor are the same feature twice: 148 and 150
 * lines that differ in identifiers and, until now, in two decisions.
 *
 * 1. The collect-all gate read `end < limitBeforeEnd` without asking whether
 *    the end was known at all. getSecondsLeft answers 0 both for "no such
 *    timer" and for "already expired", so an unknown remaining time opened
 *    the gate at any distance from the event end -- and collect-all bypasses
 *    the player's own tier filter. This is issue #1846, which Path of
 *    Attraction failed closed on and these two did not.
 *
 * 2. Path of Glory alone let `autoPoGCollectAll` trigger the *routine* round
 *    as well, so two identical switches behaved differently on two identical
 *    features. The tooltip describes the final-window sweep ("collect all
 *    items before end ... configured with Collect all timer"), and both Path
 *    of Valor and Path of Attraction implement that reading.
 *
 * The observable for the collect-all branch is its timer rather than a click:
 * `selectorClaimAllRewards` carries `:visible`, which jsdom cannot evaluate,
 * so the branch takes its else-path and re-arms the timer. Whether the timer
 * moved says exactly whether the branch was entered.
 */
type PathUnderTest = {
    label: string;
    page: string;
    run: () => unknown;
    remainingTimer: string;
    collectAllTimer: string;
    collectSetting: string;
    collectAllSetting: string;
    routineLog: string;
    container: string;
    endKey: string;
    collectList: string;
    pick: () => HTMLElement[];
};

const PATHS: PathUnderTest[] = [
    {
        label: 'Path of Glory',
        page: 'pagesIDPoG',
        run: () => PathOfGlory.goAndCollect(),
        remainingTimer: 'PoGRemainingTime',
        collectAllTimer: 'nextPoGCollectAllTime',
        collectSetting: SK.autoPoGCollect,
        collectAllSetting: SK.autoPoGCollectAll,
        routineLog: 'Checking Path of Glory for collectable rewards.',
        container: 'pog_tab_container',
        endKey: 'Temp_PoGEndDate',
        collectList: SK.autoPoGCollectablesList,
        pick: () => PathOfGlory.getRewardButtonToCollect(),
    },
    {
        label: 'Path of Valor',
        page: 'pagesIDPoV',
        run: () => PathOfValue.goAndCollect(),
        remainingTimer: 'PoVRemainingTime',
        collectAllTimer: 'nextPoVCollectAllTime',
        collectSetting: SK.autoPoVCollect,
        collectAllSetting: SK.autoPoVCollectAll,
        routineLog: 'Checking Path of Valor for collectable rewards.',
        container: 'pov_tab_container',
        endKey: 'Temp_PoVEndDate',
        collectList: SK.autoPoVCollectablesList,
        pick: () => PathOfValue.getRewardButtonToCollect(),
    },
];

const HOURS_BEFORE_END = 12;

describe.each(PATHS)("$label -- collecting", (path) => {
    let logged: string[];

    beforeEach(() => {
        MockHelper.mockDomain('www.hentaiheroes.com', '/event.html');
        jest.spyOn(PageHelper, 'getPage')
            .mockReturnValue(ConfigHelper.getHHScriptVars(path.page));
        logged = [];
        jest.spyOn(Log, 'logHHAuto').mockImplementation((...args: unknown[]) => {
            logged.push(String(args[0]));
        });
        localStorage.clear();
        sessionStorage.clear();
        for (const name of Object.keys(Timers)) delete Timers[name];
        // getLimitTimeBeforeEnd reads this as hours.
        localStorage.setItem(HHStoredVarPrefixKey + "Setting_collectAllTimer", String(HOURS_BEFORE_END));
        // No timer element on the page, so getRemainingTime() leaves whatever
        // each test set -- that is how the three cases below are controlled.
        document.body.innerHTML = '';
    });

    afterEach(() => {
        jest.restoreAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        for (const name of Object.keys(Timers)) delete Timers[name];
        document.body.innerHTML = '';
    });

    describe("the claim round under a slow server (#1915)", () => {
        it("claims each tier only after the previous claim has been answered", async () => {
            // Measured with the server answering after 3 s: the game ignores a
            // claim click while the previous claim is unanswered, so one
            // request went out for five tiers and the rest stayed open.
            jest.useFakeTimers();
            try {
                localStorage.setItem(HHStoredVarPrefixKey + path.collectSetting, 'true');
                localStorage.setItem(HHStoredVarPrefixKey + path.collectAllSetting, 'false');
                setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);
                let pending = false;
                let accepted = 0;
                let ignored = 0;
                const buttons = [1, 2, 3].map((tier) => {
                    const b = document.createElement('button');
                    b.setAttribute('tier', String(tier));
                    b.addEventListener('click', () => {
                        if (pending) { ignored++; return; }
                        pending = true;
                        accepted++;
                        setTimeout(() => { pending = false; }, 3000);
                    });
                    return b;
                });
                const target = path.label === 'Path of Glory' ? PathOfGlory : PathOfValue;
                jest.spyOn(target, 'getRewardButtonToCollect').mockReturnValue(buttons);
                jest.spyOn(AjaxTracker, 'waitForGameAnswer').mockImplementation(async () => {
                    while (pending) await new Promise(r => setTimeout(r, 50));
                    return true;
                });

                path.run();
                await jest.advanceTimersByTimeAsync(15_000);

                expect(ignored).toBe(0);
                expect(accepted).toBe(3);
            } finally {
                jest.useRealTimers();
            }
        });
    });

    describe("reading the page", () => {
        const showPage = () => {
            const tier = (nb: number, state: string, type: string) =>
                `<div class="potions-paths-tier ${state}"><div class="free-slot"><div class="slot slot_${type}"></div></div>`
                + `<button rel="claim" tier="${nb}"></button></div>`;
            document.body.innerHTML = `<div id="${path.container}">`
                + '<div class="potions-paths-first-row"><div class="potions-paths-timer"><span rel="expires">2h 30m</span></div></div>'
                + '<div class="potions-paths-second-row"><div class="potions-paths-central-section">'
                + tier(1, 'claimed', 'gems') + tier(2, 'unclaimed', 'gems') + tier(3, 'unclaimed', 'ticket')
                + '</div></div></div>';
        };

        it("remembers when the path ends", () => {
            jest.useFakeTimers();
            try {
                jest.setSystemTime(new Date('2025-06-15T12:00:00.000Z'));
                showPage();
                path.run();
                // 12:00 is 1749988800 s; 2 h 30 min are 9000 s.
                expect(localStorage.getItem(HHStoredVarPrefixKey + path.endKey)).toBe('1749997800');
                expect(Timers[path.remainingTimer]).toBe(1749997800000);
            } finally {
                jest.useRealTimers();
            }
        });

        it("picks the open tiers whose reward is on the collect list", () => {
            showPage();
            localStorage.setItem(HHStoredVarPrefixKey + path.collectList, JSON.stringify(['gems']));
            expect(path.pick().map(button => button.getAttribute('tier'))).toEqual(['2']);
        });
    });

    const enableCollectAllOnly = () => {
        localStorage.setItem(HHStoredVarPrefixKey + path.collectSetting, 'false');
        localStorage.setItem(HHStoredVarPrefixKey + path.collectAllSetting, 'true');
    };

    describe("the collect-all sweep", () => {
        it("stays shut while the remaining time is unknown (#1846)", () => {
            enableCollectAllOnly();
            // No PoXRemainingTime at all: getSecondsLeft answers 0, which used
            // to satisfy `0 < limitBeforeEnd`.
            expect(Timers[path.remainingTimer]).toBeUndefined();

            path.run();

            expect(Timers[path.collectAllTimer]).toBeUndefined();
        });

        it("opens inside the final window", () => {
            enableCollectAllOnly();
            setTimer(path.remainingTimer, (HOURS_BEFORE_END - 1) * 3600);

            path.run();

            expect(Timers[path.collectAllTimer]).toBeDefined();
        });

        it("stays shut outside the final window", () => {
            enableCollectAllOnly();
            setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);

            path.run();

            expect(Timers[path.collectAllTimer]).toBeUndefined();
        });

        it("stays shut on an expired event, as it did before", () => {
            // getSecondsLeft answers 0 for an expired timer too. Failing
            // closed on 0 covers both readings of it.
            enableCollectAllOnly();
            setTimer(path.remainingTimer, -60);

            path.run();

            expect(Timers[path.collectAllTimer]).toBeUndefined();
        });
    });

    describe("the routine round", () => {
        it("does not run on 'collect all' alone, outside the final window", () => {
            enableCollectAllOnly();
            setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);

            path.run();

            expect(logged).not.toContain(path.routineLog);
        });

        it("runs on the 'collect' switch", () => {
            localStorage.setItem(HHStoredVarPrefixKey + path.collectSetting, 'true');
            localStorage.setItem(HHStoredVarPrefixKey + path.collectAllSetting, 'false');
            setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);

            path.run();

            expect(logged).toContain(path.routineLog);
        });

        it("stays out of the way with both switches off", () => {
            localStorage.setItem(HHStoredVarPrefixKey + path.collectSetting, 'false');
            localStorage.setItem(HHStoredVarPrefixKey + path.collectAllSetting, 'false');
            setTimer(path.remainingTimer, 3600);

            path.run();

            expect(logged).not.toContain(path.routineLog);
            expect(Timers[path.collectAllTimer]).toBeUndefined();
        });
    });
});
