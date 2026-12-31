import { claimInTurn, pickTier } from "../../src/mechanics/rewardTrack";
import { fakeGameServer, GameServer } from "../testHelpers/GameServer";

beforeEach(() => { jest.spyOn(console, "log").mockImplementation(() => {}); });
afterEach(() => { jest.restoreAllMocks(); });

/**
 * #1931: the Seasonal event and Penta Drill looked for the reward popup at a
 * fixed 300-500 ms after each claim. On a slow server the popup came later,
 * the look found nothing, and the popup of the last claim stayed over the
 * page. claimInTurn waits for the claim's answer, then for the popup, and
 * closes it before the next claim.
 */
describe("claimInTurn", () => {
    // jsdom has no layout, so jQuery's :visible never matches there.
    const pseudos = ($.expr as unknown as { pseudos: Record<string, unknown> }).pseudos;
    const visible = pseudos.visible;
    beforeAll(() => { pseudos.visible = () => true; });
    afterAll(() => { pseudos.visible = visible; });
    let server: GameServer;
    beforeEach(() => { server = fakeGameServer(); });
    afterEach(() => {
        server.restore();
        document.body.innerHTML = '';
        jest.restoreAllMocks();
        jest.useRealTimers();
    });

    /** A tier button whose claim the server answers after answerMs, with a popup 40 ms later. */
    function slowTiers(count: number, answerMs: number) {
        const log: string[] = [];
        let pending = false;
        const buttons = Array.from({ length: count }, (_v, i) => {
            const b = document.createElement('button');
            b.setAttribute('tier', String(i + 1));
            b.addEventListener('click', () => {
                if (pending || document.getElementById('rewards_popup')) { log.push(`ignored ${i + 1}`); return; }
                pending = true;
                log.push(`claim ${i + 1}`);
                server.request(answerMs, () => {
                    pending = false;
                    setTimeout(() => {
                        const popup = document.createElement('div');
                        popup.id = 'rewards_popup';
                        popup.innerHTML = '<button class="blue_button_L">OK</button>';
                        popup.querySelector('button')!.addEventListener('click', () => {
                            log.push(`close ${i + 1}`);
                            popup.remove();
                        });
                        document.body.appendChild(popup);
                    }, 40);
                });
            });
            return b;
        });
        return { buttons, log };
    }

    it("closes each popup before the next claim, the last one included", async () => {
        jest.useFakeTimers();
        const { buttons, log } = slowTiers(3, 3000);
        const done = jest.fn();

        claimInTurn(buttons, done);
        await jest.advanceTimersByTimeAsync(20_000);

        expect(log).toEqual(['claim 1', 'close 1', 'claim 2', 'close 2', 'claim 3', 'close 3']);
        expect(document.getElementById('rewards_popup')).toBeNull();
        expect(done).toHaveBeenCalledTimes(1);
    });

    it("goes on after a claim that brings no popup", async () => {
        jest.useFakeTimers();
        const buttons = [1, 2].map((tier) => {
            const b = document.createElement('button');
            b.setAttribute('tier', String(tier));
            return b;
        });
        const clicks: string[] = [];
        buttons.forEach(b => b.addEventListener('click', () => clicks.push(b.getAttribute('tier')!)));
        const done = jest.fn();

        claimInTurn(buttons, done);
        await jest.advanceTimersByTimeAsync(10_000);

        expect(clicks).toEqual(['1', '2']);
        expect(done).toHaveBeenCalledTimes(1);
    });

    // The callers hold the auto-loop until onDone has run.
    it("goes on when a click handler of the game fails on closing the popup", async () => {
        jest.useFakeTimers();
        const clicks: string[] = [];
        const buttons = [1, 2].map((tier) => {
            const b = document.createElement('button');
            b.setAttribute('tier', String(tier));
            b.addEventListener('click', () => {
                clicks.push(`claim ${tier}`);
                $('body').append('<div id="rewards_popup"><button class="blue_button_L">OK</button></div>');
                $('#rewards_popup button').on('click', () => {
                    $('#rewards_popup').remove();
                    throw new Error('game');
                });
            });
            return b;
        });
        const done = jest.fn();

        claimInTurn(buttons, done).catch(() => undefined);
        await jest.advanceTimersByTimeAsync(10_000);

        expect(clicks).toEqual(['claim 1', 'claim 2']);
        expect(done).toHaveBeenCalledTimes(1);
    });
});

describe("pickTier", () => {
    const halves = { free: ".free.open .slot", paid: ".paid.open .slot" };
    function tier(free: string, paid: string[]): HTMLElement {
        const el = document.createElement('div');
        el.innerHTML = `<div class="free ${free ? "open" : ""}"><div class="slot slot_${free || "gems"}"></div></div>`
            + `<div class="paid open">${paid.map(t => `<div class="slot slot_${t}"></div>`).join("")}</div>`;
        return el;
    }

    it("takes a tier when every slot of every open half is on the list", () => {
        expect(pickTier(tier("gems", ["orbs"]), halves, true, ["gems", "orbs"], false, "1")).toBe(true);
    });

    it("leaves it when one slot of an open half is not on the list", () => {
        expect(pickTier(tier("gems", ["orbs"]), halves, true, ["gems"], false, "1")).toBe(false);
        expect(pickTier(tier("gems", ["orbs", "scrolls_rare"]), halves, true, ["gems", "orbs"], false, "1")).toBe(false);
    });

    it("ignores the pass half without the pass", () => {
        expect(pickTier(tier("gems", ["orbs"]), halves, false, ["gems"], false, "1")).toBe(true);
    });

    it("decides on the pass half alone once the free half is claimed", () => {
        expect(pickTier(tier("", ["orbs"]), halves, true, ["orbs"], false, "1")).toBe(true);
        expect(pickTier(tier("", ["orbs"]), halves, true, ["gems"], false, "1")).toBe(false);
    });

    it("leaves a tier with no open half it can read", () => {
        expect(pickTier(tier("", ["orbs"]), halves, false, ["gems", "orbs"], false, "1")).toBe(false);
    });

    it("takes every tier when collecting all", () => {
        expect(pickTier(tier("gems", ["orbs"]), halves, true, [], true, "1")).toBe(true);
    });
});
