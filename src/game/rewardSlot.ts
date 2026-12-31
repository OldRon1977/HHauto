// rewardSlot.ts
//
// Reads what a reward slot of the game holds. The game draws a reward as an
// element with classes like "slot_soft_currency" or with the item in data-d.
// The type is what the collect lists are matched against.
//
// Also names the game's picture of a reward type.
//
// Used by: rewardTrack.ts, rewardsRecap.ts, features/season, pathOfAttractionPage.ts,
//          features/dailyGoals, features/livelyScene (pictures)

import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "./ConfigHelper";
import { parsePrice } from "./PriceHelper";

/** The path of the game's picture for a reward type, "" for a type without one. */
export function getRewardIconPath(rewardType: string): string {
    switch (rewardType) {
        case 'girl_shards': return '/images/pictures/design/shards.png';
        case 'energy_kiss': return '/images/pictures/design/ic_kiss.png';
        case 'energy_quest': return '/images/pictures/design/ic_energy_quest.png';
        case 'energy_fight': return '/images/pictures/design/ic_energy_fight.png';
        case 'energy_drill': return '/images/penta_drill/penta_drill.png';
        case 'soft_currency': return '/images/pictures/design/ic_topbar_soft_currency.png';
        case 'hard_currency': return '/images/pictures/design/ic_topbar_hard_currency.png';
        case 'ticket': return '/images//pictures/design/champion_ticket.png';
        default: return '';
    }
}

/** How much of its reward type a slot element holds; 0 for a type that is not known. */
export function readRewardQuantity(rewardType: string, slot: HTMLElement): number {
    switch (rewardType) {
        // The "shards" attribute holds the girl's shard count before the
        // reward; what the tier adds stands in "x<span>N</span>".
        case 'girl_shards':
            return parsePrice($('.shards p span', slot).first().text().trim()) || 0;
        case 'random_girl_shards':
        case 'energy_kiss':
        case 'energy_quest':
        case 'energy_fight':
        case 'energy_drill':
        case 'xp':
        case 'soft_currency':
        case 'hard_currency':
        case 'event_cash':
        case 'gift':
        case 'potion':
        case 'booster':
        case 'orbs':
        case 'gems':
        case 'scrolls':
        case 'ticket':
        case 'rejuvenation_stone':
        case 'progressions':
        case 'mythic':
        case 'equipment':
            return parsePrice($('.amount', slot).first().text().trim()) || 1;
        case 'avatar':
        case 'lively_scene':
            return 1;
        default:
            logHHAuto('Error: reward type unknown ' + rewardType);
            return 0;
    }
}

/** The read fields of what a chest holds for one reward. */
export interface RewardData {
    type?: string;
    ico?: string | null;
}

/** The reward type of the data a chest holds for one reward, "undetected" when it cannot be told. */
export function readRewardTypeFromData(inData: RewardData | null | undefined): string {
    let reward = "undetected";
    if (inData?.hasOwnProperty("type"))
    {
        reward = inData.type!;
    }
    else if (inData?.hasOwnProperty("ico"))
    {
        if ( inData.ico?.indexOf("items/K")! > 0 )
        {
            reward = "gift";
        }
        else if ( inData.ico?.indexOf("items/XP")! > 0 )
        {
            reward = "potion";
        }
    }
    return reward;
}

/** The reward type of a slot element, "undetected" when it cannot be told. */
export function readRewardType(inSlot: Element | null | undefined): string {
    let reward = "undetected";
    if (inSlot && inSlot.className?.indexOf('slot') >= 0)
    {
        if (inSlot.getAttribute("cur") !== null)
        {
            reward = inSlot.getAttribute("cur")!;
        }
        else if (inSlot.className.indexOf('slot_avatar') >= 0)
        {
            if (inSlot.className.indexOf('girl_ico') >= 0)
            {
                reward = 'girl_shards';
            }
            else
            {
                reward = 'avatar';
            }
        }
        else if (inSlot.className.indexOf('girl-shards-slot') >= 0 || inSlot.className.indexOf('slot_girl_shards') >= 0)
        {
            reward = 'girl_shards';
        }
        else if (inSlot.className.indexOf('slot_random_girl') >= 0)
        {
            reward = 'random_girl_shards';
        }
        // Rarity is a bare class next to the type ("mythic slot_item" is a
        // mythic booster, "slot_scrolls_mythic" mythic bulbs), so the
        // type checks must not read it. Random equipment is the exception:
        // there the rarity decides, mythic counts as "mythic", every other
        // rarity as "equipment".
        else if (inSlot.className.indexOf('slot_scrolls_') >= 0)
        {
            reward = 'scrolls';
        }
        else if (inSlot.className.indexOf('random_equipment') >= 0 || inSlot.className.indexOf('slot_mythic_equipment') >= 0)
        {
            reward = /(^| )mythic( |$)|slot_mythic_equipment/.test(inSlot.className) ? 'mythic' : 'equipment';
        }
        else if (inSlot.className.indexOf('slot_seasonal_event_cash') >= 0)
        {
            reward = 'event_cash';
        }
        else if (inSlot.className.indexOf('slot_progressions') >= 0)
        {
            reward = 'progressions';
        }
        else if (inSlot.className.indexOf('slot_lively_scene') >= 0)
        {
            reward = 'lively_scene';
        }
        // Items carry their type in data-d, e.g.
        // {"item":{"id_item":"323","type":"potion","identifier":"XP4","rarity":"legendary",...},"quantity":"1"}
        else if (inSlot.getAttribute("data-d") !== null && $(inSlot).data("d"))
        {
            const objectData = $(inSlot).data("d");
            reward = objectData.item.type;
        }else{
            const possibleRewards = ConfigHelper.getHHScriptVars("possibleRewardsList");
            for (const currentRewards of Object.keys(possibleRewards))
            {
                if (inSlot.className.indexOf('slot_'+currentRewards) >= 0)
                {
                    reward = currentRewards;
                }
            }
        }
    }
    else if (inSlot && inSlot.className?.indexOf('shards_girl_ico') >= 0)
    {
        reward = 'girl_shards';
    }
    return reward;
}
