import { hideClaimedTiers, showPotionsPathRecap } from "../../src/mechanics/potionsPath";
import { MockHelper } from "../testHelpers/MockHelpers";

const win = unsafeWindow as unknown as Record<string, unknown>;

const slot = (type: string, amount: string) =>
    `<div class="slot slot_${type} size_xs"><span class="${type}_icn"></span><div class="amount">${amount}</div></div>`;

/** A tier as the paths draw it: the free slot on one side, the two pass slots on the other. */
const tier = (id: string, state: { free: string, paid: string, tier?: string, style?: string }, free: string, paid: string) =>
    `<div id="${id}" class="potions-paths-tier ${state.tier ?? ''}" style="${state.style ?? ''}">`
    + `<div class="free-slot ${state.free}">${free}</div><div class="paid-slots ${state.paid}">${paid}</div></div>`;

const showPage = (tiers: string) => {
    document.body.innerHTML = '<div class="potions-paths-first-row"></div>'
        + `<div class="potions-paths-progress-bar-section"><div class="potions-paths-tiers-section">${tiers}</div></div>`;
};

const isHidden = (id: string) => document.getElementById(id)!.style.display === 'none';

describe("potionsPath", () => {
    beforeEach(() => {
        MockHelper.mockDomain('www.hentaiheroes.com', '/path-of-valor.html');
    });

    afterEach(() => {
        document.body.innerHTML = '';
        delete win.owned_passes;
    });

    describe("hideClaimedTiers", () => {
        const TIERS = tier('open', { free: '', paid: 'paid-locked' }, '', '')
            + tier('free-claimed', { free: 'claimed-slot', paid: 'paid-locked' }, '', '')
            + tier('both-claimed', { free: 'claimed-slot', paid: 'claimed-slot' }, '', '');

        it("without the pass, hides a tier once its free half is claimed", () => {
            win.owned_passes = { pass: false, passplus: false };
            showPage(TIERS);
            hideClaimedTiers();
            expect(['open', 'free-claimed', 'both-claimed'].map(isHidden)).toEqual([false, true, true]);
        });

        it("with the pass, hides a tier only once both halves are claimed", () => {
            win.owned_passes = { pass: true, passplus: false };
            showPage(TIERS);
            hideClaimedTiers();
            expect(['open', 'free-claimed', 'both-claimed'].map(isHidden)).toEqual([false, false, true]);
        });

        it("scrolls the tiers back up only when it has hidden one", () => {
            win.owned_passes = { pass: false, passplus: false };
            showPage(TIERS);
            const section = document.querySelector('.potions-paths-progress-bar-section')!;
            section.scrollTop = 300;
            hideClaimedTiers();
            expect(section.scrollTop).toBe(0);
            section.scrollTop = 300;
            hideClaimedTiers();
            expect(section.scrollTop).toBe(300);
        });
    });

    describe("showPotionsPathRecap", () => {
        const TIERS = tier('t1', { free: 'claimed-slot', paid: 'paid-unclaimed', tier: 'unclaimed' }, slot('gems', '7'), slot('ticket', '2'))
            + tier('t2', { free: '', paid: 'paid-unclaimed', tier: 'unclaimed' }, slot('gems', '40'), slot('ticket', '3'))
            + tier('t3', { free: '', paid: 'paid-unclaimed', tier: '' }, slot('gems', '500'), slot('ticket', '500'));
        const amounts = () => [...document.querySelectorAll('#HHPovPogRewards .slot')]
            .map(e => [e.className.match(/slot_\w+/)![0], e.querySelector('.amount')!.textContent]);

        it("without the pass, sums the open free slots", () => {
            win.owned_passes = { pass: false, passplus: false };
            showPage(TIERS);
            showPotionsPathRecap('Rewards to collect');
            // t1's free slot is claimed, t3 is not reached yet.
            expect(amounts()).toEqual([['slot_gems', '40']]);
        });

        it("with the pass+, adds the open pass slots", () => {
            win.owned_passes = { pass: false, passplus: true };
            showPage(TIERS);
            showPotionsPathRecap('Rewards to collect');
            // Tickets: 2 of t1 and 3 of t2.
            expect(amounts()).toEqual([['slot_gems', '40'], ['slot_ticket', '5']]);
        });

        it("is put into the first row, and only once", () => {
            showPage(TIERS);
            showPotionsPathRecap('Rewards to collect');
            showPotionsPathRecap('Rewards to collect');
            expect(document.querySelectorAll('.potions-paths-first-row > #HHPovPogRewards')).toHaveLength(1);
        });

        it("leaves a hidden box when no tier is open", () => {
            showPage(tier('t3', { free: '', paid: '' }, slot('gems', '5'), ''));
            showPotionsPathRecap('Rewards to collect');
            expect(document.getElementById('HHPovPogRewards')!.style.display).toBe('none');
        });
    });
});
