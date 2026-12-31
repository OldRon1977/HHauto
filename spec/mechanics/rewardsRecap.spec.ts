import { countOpenRewards, renderRewards, showRewardsRecap } from "../../src/mechanics/rewardsRecap";

const slot = (type: string, amount: string) =>
    `<div class="slot slot_${type}"><div class="amount">${amount}</div></div>`;

const TIERS = [
    `<div class="tier"><div class="free">${slot('gems', '40')}${slot('ticket', '9')}</div><div class="pass">${slot('xp', '1.5K')}</div></div>`,
    `<div class="tier"><div class="free">${slot('xp', '500')}</div><div class="pass"></div></div>`,
];

describe("rewardsRecap", () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    describe("countOpenRewards", () => {
        beforeEach(() => {
            document.body.innerHTML = TIERS.join('');
        });

        const tiers = () => $('.tier');

        it("sums each type over the tiers, the first slot of each half", () => {
            // xp: 500 of the second tier and 1500 of the first. The ticket is a second slot.
            expect(countOpenRewards(tiers(), '.free .slot', '.pass .slot')).toEqual({ all: 2, xp: 2000, gems: 40 });
        });

        it("leaves out a half without a selector", () => {
            expect(countOpenRewards(tiers(), '.free .slot', '')).toEqual({ all: 2, xp: 500, gems: 40 });
        });

        it("counts nothing without tiers", () => {
            expect(countOpenRewards([], '.free .slot', '.pass .slot')).toEqual({ all: 0 });
        });
    });

    describe("renderRewards", () => {
        it("renders every type with a count, and skips the tier total and undetected slots", () => {
            const holder = document.createElement('div');
            holder.innerHTML = renderRewards({ all: 12, undetected: 3, girl_shards: 120, gems: 85, booster: 2, equipment: 1, lively_scene: 1, avatar: 1 });
            const slots = [...holder.querySelectorAll('.slot')];
            expect(slots).toHaveLength(6);
            expect(slots.map(s => s.querySelector('.amount')!.textContent)).toEqual(['120', '85', '2', '1', '1', '1']);
            expect(holder.querySelector('.slot_girl_shards .shard_icn')).not.toBeNull();
            expect(holder.querySelector('.slot_gems .gem_all_icn')).not.toBeNull();
        });

        it("renders nothing for a tier total alone", () => {
            expect(renderRewards({ all: 4 })).toBe('');
        });
    });

    describe("showRewardsRecap", () => {
        const box = () => document.getElementById('recap')!;

        beforeEach(() => {
            document.body.innerHTML = '<div id="target"></div>';
        });

        it("adds a box with the title and the rewards, once", () => {
            showRewardsRecap($('#target'), 'recap', { all: 1, gems: 40 }, 'Rewards to collect');
            showRewardsRecap($('#target'), 'recap', { all: 1, gems: 80 }, 'Rewards to collect');
            expect(document.querySelectorAll('#target > #recap.HHRewardNotCollected')).toHaveLength(1);
            expect(box().querySelector('h1')!.textContent).toBe('Rewards to collect');
            expect(box().querySelector('.amount')!.textContent).toBe('40');
        });

        it.each([
            ["no tier is open", { all: 0 }],
            ["no reward of the tiers was recognised", { all: 2, undetected: 0 }],
        ])("adds an empty hidden box when %s", (_case, counts) => {
            showRewardsRecap($('#target'), 'recap', counts, 'Rewards to collect');
            expect(box().style.display).toBe('none');
            expect(box().textContent).toBe('');
        });
    });
});
