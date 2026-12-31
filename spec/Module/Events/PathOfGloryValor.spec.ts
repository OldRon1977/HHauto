import { pathOfGlory } from "../../../src/features/pathOfGlory/feature";
import { pathOfValor } from "../../../src/features/pathOfValor/feature";
import { ConfigHelper } from "../../../src/game/ConfigHelper";
import { Timers, setTimer } from "../../../src/core/timers/timers";
import "../../../src/app/stateSetup";
import { STATE_KEY_PREFIX } from "../../../src/core/state/stateRegistry";
import { MockHelper } from "../../testHelpers/MockHelpers";
import { _resetPageNavigationServiceForTests } from "../../../src/game/PageNavigationService";
import { fakeGameServer, GameServer } from "../../testHelpers/GameServer";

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
 * The observable for the collect-all sweep is the click on the claim-all
 * button. `selectorClaimAllRewards` carries `:visible`, so the cases give the
 * elements a client rect. The collect-all timer alone does not tell whether
 * the sweep was open: an unknown end re-arms it too.
 */
type PathUnderTest = {
    label: string;
    page: `pagesID${string}`;
    run: () => unknown;
    remainingTimer: string;
    collectAllTimer: string;
    collectSetting: string;
    collectAllSetting: string;
    routineLog: string;
    container: string;
    endKey: string;
    collectList: string;
};

const PATHS: PathUnderTest[] = [
    {
        label: 'Path of Glory',
        page: 'pagesIDPoG',
        run: () => pathOfGlory.block.execute(),
        remainingTimer: 'PoGRemainingTime',
        collectAllTimer: 'nextPoGCollectAllTime',
        collectSetting: 'Setting_autoPoGCollect',
        collectAllSetting: 'Setting_autoPoGCollectAll',
        routineLog: 'Checking Path of Glory for collectable rewards.',
        container: 'pog_tab_container',
        endKey: 'Temp_PoGEndDate',
        collectList: 'Setting_autoPoGCollectablesList',
    },
    {
        label: 'Path of Valor',
        page: 'pagesIDPoV',
        run: () => pathOfValor.block.execute(),
        remainingTimer: 'PoVRemainingTime',
        collectAllTimer: 'nextPoVCollectAllTime',
        collectSetting: 'Setting_autoPoVCollect',
        collectAllSetting: 'Setting_autoPoVCollectAll',
        routineLog: 'Checking Path of Valor for collectable rewards.',
        container: 'pov_tab_container',
        endKey: 'Temp_PoVEndDate',
        collectList: 'Setting_autoPoVCollectablesList',
    },
];

const HOURS_BEFORE_END = 12;

describe.each(PATHS)("$label -- collecting", (path) => {
    const readLog = () => jest.mocked(console.log).mock.calls.join("\n");
    const showPageWith = (body: string) =>
        MockHelper.mockPage(ConfigHelper.getHHScriptVars(path.page), body);

    const tier = (nb: number, state: string, type: string) =>
        `<div class="potions-paths-tier ${state}"><div class="free-slot"><div class="slot slot_${type}"></div></div>`
        + `<button rel="claim" tier="${nb}"></button></div>`;

    const showTiers = (tiers: string) => {
        showPageWith(`<div id="${path.container}">`
            + '<div class="potions-paths-first-row"><div class="potions-paths-timer"><span rel="expires">2h 30m</span></div></div>'
            + '<div class="potions-paths-second-row"><div class="potions-paths-central-section">'
            + tiers
            + '</div></div></div>');
    };

    beforeEach(() => {
        jest.useFakeTimers();
        MockHelper.mockDomain('www.hentaiheroes.com', '/event.html');
        jest.spyOn(console, 'log').mockImplementation(() => {});
        // jsdom reports every navigation as not implemented.
        jest.spyOn(console, 'error').mockImplementation(() => {});
        _resetPageNavigationServiceForTests();
        localStorage.clear();
        sessionStorage.clear();
        for (const name of Object.keys(Timers)) delete Timers[name];
        // getLimitTimeBeforeEnd reads this as hours.
        localStorage.setItem(STATE_KEY_PREFIX + "Setting_collectAllTimer", String(HOURS_BEFORE_END));
        // No timer element on the page, so getRemainingTime() leaves whatever
        // each test set -- that is how the three cases below are controlled.
        showPageWith('');
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        for (const name of Object.keys(Timers)) delete Timers[name];
        document.body.innerHTML = '';
    });

    describe("the claim round under a slow server (#1915)", () => {
        let server: GameServer;
        beforeEach(() => { server = fakeGameServer(); });
        afterEach(() => { server.restore(); });

        it("claims each tier only after the previous claim has been answered", async () => {
            // Measured with the server answering after 3 s: the game ignores a
            // claim click while the previous claim is unanswered, so one
            // request went out for five tiers and the rest stayed open.
            jest.useFakeTimers();
            try {
                localStorage.setItem(STATE_KEY_PREFIX + path.collectSetting, 'true');
                localStorage.setItem(STATE_KEY_PREFIX + path.collectAllSetting, 'false');
                setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);
                let pending = false;
                let accepted = 0;
                let ignored = 0;
                showTiers(tier(1, 'unclaimed', 'gems') + tier(2, 'unclaimed', 'gems') + tier(3, 'unclaimed', 'gems'));
                localStorage.setItem(STATE_KEY_PREFIX + path.collectList, JSON.stringify(['gems']));
                document.querySelectorAll('button[rel="claim"]').forEach((button) => {
                    button.addEventListener('click', () => {
                        if (pending) { ignored++; return; }
                        pending = true;
                        accepted++;
                        server.request(3000, () => { pending = false; });
                    });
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
        const showPage = () => showTiers(
            tier(1, 'claimed', 'gems') + tier(2, 'unclaimed', 'gems') + tier(3, 'unclaimed', 'ticket'));

        it("remembers when the path ends", () => {
            jest.useFakeTimers();
            try {
                jest.setSystemTime(new Date('2025-06-15T12:00:00.000Z'));
                showPage();
                path.run();
                // 12:00 is 1749988800 s; 2 h 30 min are 9000 s.
                expect(localStorage.getItem(STATE_KEY_PREFIX + path.endKey)).toBe('1749997800');
                expect(Timers[path.remainingTimer]).toBe(1749997800000);
            } finally {
                jest.useRealTimers();
            }
        });

        it("claims the open tiers whose reward is on the collect list", async () => {
            jest.useFakeTimers();
            try {
                showPage();
                localStorage.setItem(STATE_KEY_PREFIX + path.collectSetting, 'true');
                localStorage.setItem(STATE_KEY_PREFIX + path.collectList, JSON.stringify(['gems']));
                const clicked: string[] = [];
                document.querySelectorAll('button[rel="claim"]').forEach((button) => {
                    button.addEventListener('click', () => clicked.push(button.getAttribute('tier')!));
                });

                path.run();
                await jest.advanceTimersByTimeAsync(15_000);

                expect(clicked).toEqual(['2']);
            } finally {
                jest.useRealTimers();
            }
        });
    });

    const enableCollectAllOnly = () => {
        localStorage.setItem(STATE_KEY_PREFIX + path.collectSetting, 'false');
        localStorage.setItem(STATE_KEY_PREFIX + path.collectAllSetting, 'true');
    };

    describe("the collect-all sweep", () => {
        const savedRects = HTMLElement.prototype.getClientRects;
        let claimAll: jest.Mock;

        beforeEach(() => {
            // jsdom lays nothing out; jQuery's :visible needs a client rect.
            HTMLElement.prototype.getClientRects = () => [{}] as unknown as DOMRectList;
            showPageWith('<button id="claim-all"></button>');
            claimAll = jest.fn();
            document.getElementById('claim-all')!.addEventListener('click', claimAll);
        });

        afterEach(() => { HTMLElement.prototype.getClientRects = savedRects; });

        const runAndWait = async () => {
            path.run();
            await jest.advanceTimersByTimeAsync(15_000);
        };

        it("stays shut while the remaining time is unknown (#1846)", async () => {
            enableCollectAllOnly();
            // No PoXRemainingTime at all: getSecondsLeft answers 0.
            expect(Timers[path.remainingTimer]).toBeUndefined();

            await runAndWait();

            expect(claimAll).not.toHaveBeenCalled();
        });

        it("is not due again before the next look when the end is unknown", () => {
            const feature = path.run === PATHS[0].run ? pathOfGlory : pathOfValor;
            MockHelper.mockHeroLevel(321);
            enableCollectAllOnly();
            expect(feature.block.isReady()).toBe(true);

            path.run();

            expect(feature.block.isReady()).toBe(false);
            // 6 h of maxCollectionDelay, at most 180 s on top, and one second.
            jest.advanceTimersByTime(21_781_000);
            expect(feature.block.isReady()).toBe(true);
        });

        it("opens inside the final window", async () => {
            enableCollectAllOnly();
            setTimer(path.remainingTimer, (HOURS_BEFORE_END - 1) * 3600);

            await runAndWait();

            expect(claimAll).toHaveBeenCalledTimes(1);
        });

        it("stays shut outside the final window", () => {
            enableCollectAllOnly();
            setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);

            path.run();

            expect(Timers[path.collectAllTimer]).toBeUndefined();
        });

        it("stays shut on an expired event", async () => {
            // getSecondsLeft answers 0 for an expired timer too. Failing
            // closed on 0 covers both readings of it.
            enableCollectAllOnly();
            setTimer(path.remainingTimer, -60);

            await runAndWait();

            expect(claimAll).not.toHaveBeenCalled();
        });
    });

    describe("the routine round", () => {
        it("does not run on 'collect all' alone, outside the final window", () => {
            enableCollectAllOnly();
            setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);

            path.run();

            expect(readLog()).not.toContain(path.routineLog);
        });

        it("runs on the 'collect' switch", () => {
            localStorage.setItem(STATE_KEY_PREFIX + path.collectSetting, 'true');
            localStorage.setItem(STATE_KEY_PREFIX + path.collectAllSetting, 'false');
            setTimer(path.remainingTimer, (HOURS_BEFORE_END + 24) * 3600);

            path.run();

            expect(readLog()).toContain(":" + path.routineLog);
        });

        it("stays out of the way with both switches off", () => {
            localStorage.setItem(STATE_KEY_PREFIX + path.collectSetting, 'false');
            localStorage.setItem(STATE_KEY_PREFIX + path.collectAllSetting, 'false');
            setTimer(path.remainingTimer, 3600);

            path.run();

            expect(readLog()).not.toContain(path.routineLog);
            expect(Timers[path.collectAllTimer]).toBeUndefined();
        });
    });
});
