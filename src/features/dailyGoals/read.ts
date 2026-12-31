// read.ts -- what the daily goals page shows.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    findRewardTiers, findTierClaimButton, readNewGoalsText, readPotionsText, readTierRewards,
} from "../../game/dailyGoalsPage";
import type { RewardData } from "../../game/rewardSlot";
import { convertTimeToInt } from "../../game/timerText";

/** A chest that can be claimed. */
export interface Chest {
    button: HTMLElement;
    tier: string | null;
    /** As the page holds it: undefined when the chest carries no data. */
    rewards: Iterable<RewardData | null | undefined> | undefined;
}

export function readClaimableChests(): Chest[] {
    const chests: Chest[] = [];
    for (const tier of findRewardTiers().toArray()) {
        const button = findTierClaimButton(tier)[0];
        if (button) chests.push({ button, tier: button.getAttribute("tier"), rewards: readTierRewards(tier) });
    }
    return chests;
}

export function readSecondsUntilNewGoals(): number {
    const text = readNewGoalsText();
    if (text !== null) return Number(convertTimeToInt(text));
    logHHAuto('ERROR: can\'t get Daily goals timer, default to maxCollectionDelay');
    return ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
}

export function readPotionsCount(): number {
    return Number(readPotionsText());
}
