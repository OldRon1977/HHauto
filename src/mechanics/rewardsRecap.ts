// rewardsRecap.ts
//
// The recap of a reward track: how much of each kind of reward is still to
// claim, as a box the script adds to the page.
//
// Used by: potionsPath.ts, features/seasonal, features/season, features/pentaDrill,
//          features/pathOfAttraction, features/doublePenetration

import { logHHAuto } from "../core/log/log";
import { NumberHelper } from "../core/NumberHelper";
import { ConfigHelper } from "../game/ConfigHelper";
import { findById } from "../game/elementById";
import { readMegaEventTheme } from "../game/pageData";
import { readRewardQuantity, readRewardType } from "../game/rewardSlot";

/** The amount per reward type, in the order the types were found; `all` is the number of tiers. */
export type RewardCounts = Record<string, number>;

/**
 * Sums the open rewards of the tiers, from the last tier to the first. The
 * selectors name the open slots of each half inside a tier, "" for a half
 * that is not to be counted; of each half the first slot counts.
 */
export function countOpenRewards(tiers: ArrayLike<HTMLElement>, freeSlots: string, paidSlots: string): RewardCounts {
    const counts: RewardCounts = { all: tiers.length };
    for (let i = tiers.length - 1; i >= 0; i--) {
        for (const slots of [freeSlots, paidSlots]) {
            const slot = $(slots, tiers[i]).get(0);
            if (!slot) continue;
            const type = readRewardType(slot);
            counts[type] = (counts[type] ?? 0) + readRewardQuantity(type, slot);
        }
    }
    return counts;
}

// The icon of each type, as the game draws it in its own reward slots
// (the slot renderer in shared.js). Types that group several kinds --
// gifts, books, boosters, orbs, bulbs, equipment -- show one of them; the
// amount is the sum. A type missing here still shows, with its name from
// possibleRewardsList.
function renderIcon(rewardType: string): string {
    const img = (path: string) => `<img src="${ConfigHelper.getHHScriptVars('baseImgPath')}/${path}">`;
    switch (rewardType) {
        case 'random_girl_shards': return '<span class="random_girl_icn"></span>';
        case 'girl_shards':        return '<span class="shard_icn"></span>';
        case 'energy_kiss':        return '<span class="energy_kiss_icn"></span>';
        case 'energy_quest':       return '<span class="energy_quest_icn"></span>';
        case 'energy_fight':       return '<span class="energy_fight_icn"></span>';
        case 'energy_drill':       return '<span class="energy_drill_icn"></span>';
        case 'xp':                 return '<span class="xp_icn"></span>';
        case 'soft_currency':      return '<span class="soft_currency_icn"></span>';
        case 'hard_currency':      return '<span class="hard_currency_icn"></span>';
        case 'event_cash':         return '<span class="mega_event_cash_icn"></span>';
        case 'ticket':             return '<span class="ticket_icn"></span>';
        case 'gems':               return '<span class="gem_all_icn"></span>';
        case 'orbs':               return '<span class="orb_icon o_m1"></span>';
        case 'scrolls':            return '<span class="scrolls_legendary_icn"></span>';
        case 'mythic':
        case 'equipment':          return '<span class="mythic_equipment_icn"></span>';
        case 'rejuvenation_stone': return '<span class="rejuvenation_stone_icn"></span>';
        case 'progressions':       return `<span class="progressions_icn ${readMegaEventTheme() ?? ''}"></span>`;
        case 'lively_scene':       return '<span class="play_button_icn"></span>';
        case 'gift':               return img('design/ic_gift.png');
        case 'potion':             return img('pictures/items/XP1.png');
        case 'booster':            return img('pictures/items/B1.png');
        default: {
            const names = ConfigHelper.getHHScriptVars('possibleRewardsList', false) || {};
            return `<span class="HHRewardName">${names[rewardType] ?? rewardType}</span>`;
        }
    }
}

// Classes the game gives the slot itself: its background, and for
// items and equipment a rarity frame.
const SLOT_CLASSES: Record<string, string> = {
    random_girl_shards: 'slot_random_girl', girl_shards: 'slot_girl_shards',
    event_cash: 'slot_seasonal_event_cash', scrolls: 'slot_scrolls_legendary',
    mythic: 'mythic random_equipment', equipment: 'legendary random_equipment',
    gift: 'legendary', potion: 'legendary', booster: 'legendary',
};

/** One slot per reward type as HTML, "" when nothing is to claim. */
export function renderRewards(counts: RewardCounts): string {
    // XP and ymens run into the millions; one decimal keeps "2.2M" apart from "2M".
    const decimals = (rewardType: string) => rewardType === 'xp' || rewardType === 'soft_currency' ? 1 : 0;
    let html = '';
    for (const [rewardType, count] of Object.entries(counts)) {
        if (rewardType === 'all' || rewardType === 'undetected' || !(count > 0)) continue;
        html += `<div class="slot ${SLOT_CLASSES[rewardType] ?? 'slot_' + rewardType} size_xs">`
            + renderIcon(rewardType)
            + `<div class="amount">${NumberHelper.nRounding(count, decimals(rewardType), -1)}</div></div>`;
    }
    return html;
}

/**
 * Adds the box with the given id to the target, once. With nothing to claim
 * the box is there but hidden, so that callers do not count again on every
 * tick.
 */
export function showRewardsRecap(target: JQuery<HTMLElement>, boxId: string, counts: RewardCounts, title: string): void {
    if (findById(boxId).length > 0) return;
    let rewards = '';
    try {
        if (counts.all > 0) rewards = renderRewards(counts);
    } catch (err) {
        logHHAuto("ERROR:", (err as Error).message);
    }
    target.append(rewards === ''
        ? $(`<div id=${boxId} style="display:none;"></div>`)
        : $(`<div id=${boxId} class="HHRewardNotCollected"><h1 style="font-size: small;">${title}</h1>${rewards}</div>`));
}
