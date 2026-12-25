// pentaDrillPage.ts -- the elements and data of the penta drill pages: rewards
// (penta-drill.html), arena and pre-battle.

import { ConfigHelper } from "./ConfigHelper";
import { readPentaDrillData } from "./pageData";

/** Where the game says whether the pass is owned. */
export const PENTA_DRILL_PASS = {
    globals: ['penta_drill_data.progression.has_pass'],
    purchase: '#get_penta_pass_btn',
} as const;

/** The slots of the halves still to claim, inside one tier. */
export const PENTA_DRILL_HALVES = {
    free: ".free_reward.reward_is_claimable .slot",
    paid: ".pass_reward.reward_is_claimable .slot",
} as const;

/** Seconds until the end of the event, undefined when the page does not say. */
export function readSecondsToEnd(): number | undefined {
    return readPentaDrillData()?.cycle_data?.seconds_until_event_end;
}

/** The card of an opponent in the arena. */
export function findOpponentCard(id: number | string): JQuery<HTMLElement> {
    return $('.opponent-info-container .change-team-container a[href*=' + id + ']').parent().parent();
}

export function findOpponentLink(id: number | string): JQuery<HTMLElement> {
    return $('.opponent-info-container a[href*=' + id + ']');
}

/** The mark the script puts on the opponent it chooses. */
export function findChosenMark(): JQuery<HTMLElement> {
    return $("img#powerLevelScouterChosen");
}

export function findFightButton(): JQuery<HTMLElement> {
    return $('#perform_opponent:not([disabled])');
}

/** The tiers the recap looks at for open rewards. */
export function findOpenTiers(): HTMLElement[] {
    return $('.rewards_pair').toArray();
}

export function findTiersToClaim(): HTMLElement[] {
    return $(".rewards_container_penta_drill .rewards_pair:has(.btn_claim)").toArray();
}

export function findTierClaimButton(tier: HTMLElement): HTMLElement {
    return $("button[rel='claim']", tier)[0];
}

export function findClaimAllButtons(): JQuery<HTMLElement> {
    return $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"));
}

/** Where the recap goes. */
export function findOverviewSlot(): JQuery<HTMLElement> {
    return $('#rewards_tab_container .pd-controls');
}
