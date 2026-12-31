/**
 * onAjaxResponse, canCallGame, callGame and watchForRefusal, and the two timed calls built
 * on callGame: the answer on success, null on the error callback, on a throw
 * and after their timeout -- 20 s for the girls' equipment, 15 s for the team measurement.
 */
import { callGame, canCallGame, onAjaxResponse, sendGameAction, watchForRefusal } from "../../src/game/ajax";
import { equipGirlArmor } from "../../src/game/girlArmor";
import { requestTeamCaracs } from "../../src/game/teamCaracs";

type Ajax = (params: Record<string, unknown>, ok: (data: unknown) => void, err?: () => void) => void;
const general = (unsafeWindow.shared as unknown as { general: { hh_ajax?: Ajax } }).general;

describe("onAjaxResponse", () => {
    const answer = (data: string, responseText: string): void => {
        $(document).trigger('ajaxComplete', [{ responseText }, { data }]);
    };
    afterEach(() => { $(document).off('ajaxComplete'); });

    it("hands over a successful answer whose request matches, and drops the others", () => {
        const seen: unknown[] = [];
        onAjaxResponse(/action=wanted/, (response) => { seen.push(response); });

        answer('action=other', '{"success":true,"n":1}');
        answer('action=wanted', '{"success":false,"n":2}');
        answer('action=wanted', '');
        answer('action=wanted', '{"success":true,"n":3}');

        expect(seen).toEqual([{ success: true, n: 3 }]);
    });
});

describe("canCallGame", () => {
    const shared = unsafeWindow.shared;
    afterEach(() => {
        unsafeWindow.shared = shared;
        delete general.hh_ajax;
    });

    it("true with the game's hh_ajax", () => {
        general.hh_ajax = () => { /* never called */ };
        expect(canCallGame()).toBe(true);
    });

    it("false without shared", () => {
        delete (unsafeWindow as { shared?: unknown }).shared;
        expect(canCallGame()).toBe(false);
    });
});

describe("callGame", () => {
    afterEach(() => { delete general.hh_ajax; });

    it("shows the error of a throw to onThrow and resolves with null", async () => {
        const boom = new Error('boom');
        general.hh_ajax = () => { throw boom; };
        const onThrow = jest.fn();
        await expect(callGame({ action: 'x' }, 1000, onThrow)).resolves.toBeNull();
        expect(onThrow).toHaveBeenCalledWith(boom);
    });
});

describe("watchForRefusal", () => {
    const showErrorPopup = (): void => document.body.insertAdjacentHTML('beforeend',
        '<div class="popup_wrapper"><div id="simple_text_popup" class="popup"></div></div>');

    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => {
        jest.useRealTimers();
        document.body.innerHTML = '';
    });

    it("reports a new error popup at the next check, once", () => {
        const onRefused = jest.fn();
        watchForRefusal(onRefused);
        jest.advanceTimersByTime(200);
        showErrorPopup();
        jest.advanceTimersByTime(199);
        expect(onRefused).toHaveBeenCalledTimes(0);
        jest.advanceTimersByTime(1);
        expect(onRefused).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(5000);
        expect(onRefused).toHaveBeenCalledTimes(1);
        expect(jest.getTimerCount()).toBe(0);
    });

    it("does not take a popup that was already there for the refusal, but a second one", () => {
        showErrorPopup();
        const onRefused = jest.fn();
        const stop = watchForRefusal(onRefused);
        jest.advanceTimersByTime(5000);
        expect(onRefused).toHaveBeenCalledTimes(0);

        showErrorPopup();
        jest.advanceTimersByTime(200);
        expect(onRefused).toHaveBeenCalledTimes(1);
        stop();
    });

    it("reports nothing after it was stopped", () => {
        const onRefused = jest.fn();
        const stop = watchForRefusal(onRefused);
        stop();
        showErrorPopup();
        jest.advanceTimersByTime(5000);
        expect(onRefused).toHaveBeenCalledTimes(0);
        expect(jest.getTimerCount()).toBe(0);
    });
});

describe("sendGameAction", () => {
    const showErrorPopup = (): void => document.body.insertAdjacentHTML('beforeend', '<div id="simple_text_popup"></div>');
    const onAnswer = jest.fn();
    const onRefused = jest.fn();
    let answer: (data: unknown) => void;

    beforeEach(() => {
        jest.useFakeTimers();
        onAnswer.mockClear();
        onRefused.mockClear();
        general.hh_ajax = (_params: unknown, onSuccess: unknown) => { answer = onSuccess as typeof answer; };
        sendGameAction({ action: 'x' }, onAnswer, onRefused);
    });
    afterEach(() => {
        delete general.hh_ajax;
        document.body.innerHTML = '';
        jest.useRealTimers();
    });

    it("hands on the answer and takes no later popup for a refusal", () => {
        answer({ won: 3 });
        showErrorPopup();
        jest.advanceTimersByTime(60_000);
        expect(onAnswer.mock.calls).toEqual([[{ won: 3 }]]);
        expect(onRefused).not.toHaveBeenCalled();
    });

    it("reports the error popup of the game once", () => {
        showErrorPopup();
        jest.advanceTimersByTime(60_000);
        expect(onRefused).toHaveBeenCalledTimes(1);
    });

    it("gives up after 20 s and drops a later answer", () => {
        jest.advanceTimersByTime(19_999);
        expect(onRefused).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(onRefused).toHaveBeenCalledTimes(1);
        answer({ won: 3 });
        expect(onAnswer).not.toHaveBeenCalled();
    });
});

describe("timed game calls", () => {
    afterEach(() => {
        delete general.hh_ajax;
        jest.useRealTimers();
    });

    describe("equipGirlArmor", () => {
        it("resolves with the new id of the piece that came off", async () => {
            general.hh_ajax = (_p, ok) => ok({ success: true, equipped_armor: {}, unequipped_armor: { id_girl_armor: '9' } });
            await expect(equipGirlArmor(1000, 5)).resolves.toEqual({ releasedId: 9 });
        });
        it("null on the error callback", async () => {
            general.hh_ajax = (_p, _ok, err) => err && err();
            await expect(equipGirlArmor(1000, 5)).resolves.toBeNull();
        });
        it("null when hh_ajax throws", async () => {
            general.hh_ajax = () => { throw new Error('boom'); };
            await expect(equipGirlArmor(1000, 5)).resolves.toBeNull();
        });
        it("null after 20 s without an answer, not before", async () => {
            jest.useFakeTimers();
            general.hh_ajax = () => { /* never answers */ };
            let result: unknown = 'pending';
            equipGirlArmor(1000, 5).then((r) => { result = r; });
            await jest.advanceTimersByTimeAsync(19_999);
            expect(result).toBe('pending');
            await jest.advanceTimersByTimeAsync(1);
            expect(result).toBeNull();
        });
        it("null without hh_ajax", async () => {
            await expect(equipGirlArmor(1000, 5)).resolves.toBeNull();
        });
    });

    describe("requestTeamCaracs", () => {
        it("maps the answer", async () => {
            general.hh_ajax = (_p, ok) => ok({ caracs: { ego: '10', damage: 2, defense: 3, chance: 4 }, total_power: '99' });
            await expect(requestTeamCaracs([1, 2], 'leagues'))
                .resolves.toEqual({ caracs: { ego: 10, damage: 2, defense: 3, chance: 4 }, totalPower: 99 });
        });
        it("null on an answer without caracs", async () => {
            general.hh_ajax = (_p, ok) => ok({ success: true });
            await expect(requestTeamCaracs([1], 'leagues')).resolves.toBeNull();
        });
        it("null when hh_ajax throws", async () => {
            general.hh_ajax = () => { throw new Error('boom'); };
            await expect(requestTeamCaracs([1], 'leagues')).resolves.toBeNull();
        });
        it("null after 15 s without an answer, not before", async () => {
            jest.useFakeTimers();
            general.hh_ajax = () => { /* never answers */ };
            let result: unknown = 'pending';
            requestTeamCaracs([1], 'leagues').then((r) => { result = r; });
            await jest.advanceTimersByTimeAsync(14_999);
            expect(result).toBe('pending');
            await jest.advanceTimersByTimeAsync(1);
            expect(result).toBeNull();
        });
        it("sends the team as strings with the battle type", async () => {
            let sent: Record<string, unknown> = {};
            general.hh_ajax = (p, ok) => { sent = p; ok({ caracs: {} }); };
            await requestTeamCaracs([7, 8], 'trolls');
            expect(sent).toEqual({ action: 'team_calculate_caracs', girls: ['7', '8'], battle_type: 'trolls' });
        });
    });
});
