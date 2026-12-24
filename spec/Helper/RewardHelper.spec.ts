import {
    RewardHelper
} from '../../src/Helper/RewardHelper';
import { ConfigHelper } from '../../src/Helper/ConfigHelper';

type SlotSample = { type: string, html: string };

// An item slot: the game puts the item type into data-d.
const itemSlot = (classes: string, type: string, identifier: string, rarity: string): SlotSample => ({
    type,
    html: `<div class="${classes}" data-d="{&quot;item&quot;:{&quot;type&quot;:&quot;${type}&quot;,`
        + `&quot;identifier&quot;:&quot;${identifier}&quot;,&quot;rarity&quot;:&quot;${rarity}&quot;},&quot;quantity&quot;:&quot;1&quot;}">`
        + ' <img> <div class="amount">1</div><i>i</i> </div>',
});

// The samples the quantity and booster tests read.
const GIRL_SHARDS_ADDED: SlotSample = { type: 'girl_shards', html: '<div class="slot slot_girl_shards size_xs paid-slot legendary"> <img draggable="false"> <div class="shards" shards="0"> <span class="shard_icn"></span> <p>x<span>30</span></p> </div> </div>' };
const XP_IN_K: SlotSample = { type: 'xp', html: '<div class="slot slot_xp size_xs"> <span class="xp_icn"></span> <div class="amount">24.5K</div> </div>' };
const PROGRESSIONS_WITH_SEPARATOR: SlotSample = { type: 'progressions', html: '<div class="slot slot_progressions size_small paid-slot anniversary"> <span class="progressions_icn anniversary"></span> <div class="amount">3,500</div> </div>' };
const MYTHIC_BOOSTER = itemSlot('slot size_xs paid-slot mythic slot_item', 'booster', 'MB1', 'mythic');

// One slot per type and class combination of the reward paths: path-of-valor,
// path-of-glory, season, penta-drill and the seasonal event.
const slotSamples: SlotSample[] = [
    { type: 'soft_currency', html: '<div class="slot slot_soft_currency size_xs"> <span class="soft_currency_icn"></span> <div class="amount">700K</div> </div>' },
    itemSlot('slot size_xs paid-slot legendary slot_item', 'potion', 'XP4', 'legendary'),
    { type: 'orbs', html: '<div class="slot slot_orbs size_xs paid-slot pass-plus"> <span class="orb_icon o_m1"></span> <div class="amount">4</div> </div>' },
    { type: 'energy_kiss', html: '<div class="slot slot_energy_kiss size_xs paid-slot"> <span class="energy_kiss_icn"></span> <div class="amount">3</div> </div>' },
    { type: 'gems', html: '<div class="slot slot_gems size_xs paid-slot"> <span class="gem_all_icn"></span> <div class="amount">40</div> </div>' },
    { type: 'energy_fight', html: '<div class="slot slot_energy_fight size_xs paid-slot pass-plus"> <span class="energy_fight_icn"></span> <div class="amount">5</div> </div>' },
    XP_IN_K,
    { type: 'girl_shards', html: '<div class="slot slot_girl_shards size_xs legendary"> <img draggable="false"> </div>' },
    itemSlot('slot size_xs legendary slot_item', 'booster', 'B1', 'legendary'),
    MYTHIC_BOOSTER,
    itemSlot('slot size_xs mythic slot_item', 'potion', 'XP1', 'mythic'),
    itemSlot('slot size_xs mythic slot_item', 'gift', 'K3', 'mythic'),
    { type: 'equipment', html: '<div class="slot size_xs legendary random_equipment legendary" rarity="legendary"> <div class="stack_num amount"> <span>1</span> </div> <span class="mythic_equipment_icn"></span> <i>i</i> </div>' },
    { type: 'ticket', html: '<div class="slot slot_ticket size_xs paid-slot pass-plus"> <span class="ticket_icn"></span> <div class="amount">3</div> </div>' },
    { type: 'energy_quest', html: '<div class="slot slot_energy_quest size_xs paid-slot pass-plus"> <span class="energy_quest_icn"></span> <div class="amount">20</div> </div>' },
    itemSlot('slot size_xs legendary slot_item', 'gift', 'K3', 'legendary'),
    { type: 'scrolls', html: '<div class="slot slot_scrolls_common size_small"> <span class="scrolls_common_icn"></span> <div class="amount">8</div> </div>' },
    itemSlot('slot size_small epic slot_item', 'booster', 'B3', 'epic'),
    { type: 'scrolls', html: '<div class="slot slot_scrolls_rare size_small"> <span class="scrolls_rare_icn"></span> <div class="amount">4</div> </div>' },
    { type: 'hard_currency', html: '<div class="slot slot_hard_currency size_small"> <span class="hard_currency_icn"></span> <div class="amount">50</div> </div>' },
    { type: 'scrolls', html: '<div class="slot slot_scrolls_epic size_small"> <span class="scrolls_epic_icn"></span> <div class="amount">2</div> </div>' },
    { type: 'scrolls', html: '<div class="slot slot_scrolls_legendary size_small"> <span class="scrolls_legendary_icn"></span> <div class="amount">7</div> </div>' },
    { type: 'scrolls', html: '<div class="slot slot_scrolls_mythic size_small"> <span class="scrolls_mythic_icn"></span> <div class="amount">2</div> </div>' },
    { type: 'energy_drill', html: '<div class="slot slot_energy_drill size_small"> <span class="energy_drill_icn"></span> <div class="amount">4</div> </div>' },
    { type: 'event_cash', html: '<div class="slot slot_seasonal_event_cash size_small"> <span class="mega_event_cash_icn"></span> <div class="amount">25</div> </div>' },
    PROGRESSIONS_WITH_SEPARATOR,
    { type: 'lively_scene', html: '<div class="slot slot_lively_scene size_small"> <div> <img> <span class="play_button_icn"></span> </div> </div>' },
    GIRL_SHARDS_ADDED,
];

const toElement = (html: string) => {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    return holder.firstElementChild as HTMLElement;
};

/**
 * The slots are constructed; their class names and structure follow the game's
 * markup, and the expected types and amounts are literals. When the game
 * changes its markup, update the slots from it.
 */
describe("RewardHelper", function() {

    describe("getRewardTypeBySlot", function() {
        it("returns 'undetected' for a missing element and for one with no reward class", function() {
            expect(RewardHelper.getRewardTypeBySlot(undefined)).toBe('undetected');
            const elem = document.createElement('div');
            expect(RewardHelper.getRewardTypeBySlot(elem)).toBe('undetected');
        });
    });

    describe("getRewardTypeBySlot on reward-path slots", function() {
        it.each(slotSamples.map(s => [s.type, s.html.slice(0, 70), s] as const))("%s: %s", (_type, _html, sample) => {
            expect(RewardHelper.getRewardTypeBySlot(toElement(sample.html))).toBe(sample.type);
        });

        it("reads a mythic booster by its data, not by its rarity class", function() {
            expect(RewardHelper.getRewardTypeBySlot(toElement(MYTHIC_BOOSTER.html))).toBe('booster');
        });

        it("tells mythic random equipment from the other rarities", function() {
            expect(RewardHelper.getRewardTypeBySlot(toElement('<div class="slot size_xs mythic random_equipment mythic"></div>'))).toBe('mythic');
            expect(RewardHelper.getRewardTypeBySlot(toElement('<div class="slot size_xs legendary random_equipment legendary"></div>'))).toBe('equipment');
        });

        it("every sample type is one the collect popup offers", function() {
            const offered = Object.keys(ConfigHelper.getHHScriptVars('possibleRewardsList'));
            for (const sample of slotSamples) expect(offered).toContain(sample.type);
        });
    });

    describe("getRewardQuantityByType on reward-path slots", function() {
        it("reads the shards a tier adds, not the girl's count before it", function() {
            expect(RewardHelper.getRewardQuantityByType('girl_shards', toElement(GIRL_SHARDS_ADDED.html))).toBe(30);
        });

        it("reads amounts in K and with separators", function() {
            expect(RewardHelper.getRewardQuantityByType('xp', toElement(XP_IN_K.html))).toBe(24500);
            expect(RewardHelper.getRewardQuantityByType('progressions', toElement(PROGRESSIONS_WITH_SEPARATOR.html))).toBe(3500);
        });
    });

    describe("getRewardsAsHtml", function() {
        it("renders every type with a count, and skips the tier total and undetected slots", function() {
            // The counts travel as a plain object typed as a Map (computeRewardsCount).
            const counts = { all: 12, undetected: 3, girl_shards: 120, gems: 85, booster: 2, equipment: 1, lively_scene: 1, avatar: 1 } as unknown as Map<string, number>;
            const holder = document.createElement('div');
            holder.innerHTML = RewardHelper.getRewardsAsHtml(counts);
            const slots = [...holder.querySelectorAll('.slot')];
            expect(slots).toHaveLength(6);
            expect(slots.map(s => s.querySelector('.amount')!.textContent)).toEqual(['120', '85', '2', '1', '1', '1']);
            expect(holder.querySelector('.slot_girl_shards .shard_icn')).not.toBeNull();
            expect(holder.querySelector('.slot_gems .gem_all_icn')).not.toBeNull();
        });

        it("renders nothing for a tier total alone", function() {
            expect(RewardHelper.getRewardsAsHtml({ all: 4 } as unknown as Map<string, number>)).toBe('');
        });
    });

    describe("getRewardTypeByData", function() {
        it("default", function() {
            expect(RewardHelper.getRewardTypeByData(undefined)).toBe('undetected');
            expect(RewardHelper.getRewardTypeByData({})).toBe('undetected');
            expect(RewardHelper.getRewardTypeByData({
                ico:null
            })).toBe('undetected');
            expect(RewardHelper.getRewardTypeByData({
                ico:'https://hh2.hh-content.com/pictures/items/B4.png'
            })).toBe('undetected');
        });
        it("Gifts", function() {
            expect(RewardHelper.getRewardTypeByData({
                ico:'https://hh2.hh-content.com/pictures/items/K4.png'
            })).toBe('gift');
            expect(RewardHelper.getRewardTypeByData({
                ico:'https://hh2.hh-content.com/pictures/items/K999.png'
            })).toBe('gift');
        });
        it("Potions", function() {
            expect(RewardHelper.getRewardTypeByData({
                ico:'https://hh2.hh-content.com/pictures/items/XP4.png'
            })).toBe('potion');
            expect(RewardHelper.getRewardTypeByData({
                ico:'https://hh2.hh-content.com/pictures/items/XP999.png'
            })).toBe('potion');
        });
        it("By type", function() {
            expect(RewardHelper.getRewardTypeByData({
                type:'soft_currency'
            })).toBe('soft_currency');
            expect(RewardHelper.getRewardTypeByData({
                type:'xp'
            })).toBe('xp');
            expect(RewardHelper.getRewardTypeByData({
                type:'ONE_TYPE'
            })).toBe('ONE_TYPE');
        });
    });

    describe("getRewardQuantityByType", function() {
        it("returns 0 for a missing or empty type", function() {
          expect(RewardHelper.getRewardQuantityByType(undefined as any, undefined as any)).toBe(0);
          expect(RewardHelper.getRewardQuantityByType(null as any, {})).toBe(0);
          expect(RewardHelper.getRewardQuantityByType('', {})).toBe(0);
        });
    });
});
