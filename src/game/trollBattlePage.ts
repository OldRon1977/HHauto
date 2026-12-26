// trollBattlePage.ts -- the reward popup and the skip button of a troll fight.
// The game shows them on troll-battle.html.

import { logHHAuto } from "../core/log/log";
import { randomInterval } from "../core/random";
import { queryStringGetParam } from "./UrlHelper";

const SKIP_BUTTON = '.new-battle-buttons-container #new-battle-skip-btn.blue_text_button';

/** The troll in the address of the page (?id_opponent=...). */
export function readFoughtTrollId(): number {
    return Number(queryStringGetParam(window.location.search, "id_opponent"));
}

export function findRewardPopup(): HTMLElement | undefined {
    return $('#rewards_popup')[0];
}

export function isRewardPopupOpen(popup: HTMLElement): boolean {
    return ["block", ""].includes(popup.style.display);
}

/** Whether the popup names a girl who dropped shards. */
export function hasShardReward(): boolean {
    return $('#rewards_popup #reward_holder .shards_wrapper').length > 0;
}

export interface ShardReward {
    /** NaN when the picture does not tell. */
    girlId: number;
    /** What she has after the fight, 100 at most. */
    shards: number;
    won: number;
}

export function readShardRewards(): ShardReward[] {
    // The whole page counts as one more slot, with its first picture and all the
    // numbers on it. A page without slots gives only this one.
    return [...$('.shards_wrapper .slot_girl_shards').toArray(), document].map(readShardReward);
}

function readShardReward(slot: HTMLElement | Document): ShardReward {
    const pictureUrl = $("img", slot).attr("src") ?? "";
    const count = $('.shards[shards]', slot);
    let won = Number(count.text().replace(/^\D+/, ''));
    if (!(won > 0)) {
        logHHAuto('ERROR: Unable to read the number of shards won, default 1 shard.');
        won = 1;
    }
    // The attribute holds the count before the fight.
    const before = Math.min(Number(count.attr('shards')), 100);
    return { girlId: Number(pictureUrl.split('/')[5]), shards: Math.min(before + won, 100), won };
}

/**
 * Calls back for every change of the element's attributes. The game draws the
 * popup and the button at the start and shows them after the animation of the
 * fight by changing their style. Throws without an element.
 */
export function onAttributeChange(element: HTMLElement, onChange: () => void): void {
    new MutationObserver((mutations) => mutations.forEach(() => onChange())).observe(element, { attributes: true });
}

/** Clicks the button that skips the animation of the fight, once the game shows it. */
export function skipFightWhenOffered(): void {
    const findOffered = () => $(`#contains_all #new_battle ${SKIP_BUTTON}[style]`)[0];
    onAttributeChange($(`#contains_all ${SKIP_BUTTON}`)[0], () => {
        if (findOffered()?.style.display !== "block") return;
        setTimeout(() => {
            findOffered().click();
            logHHAuto("Clicking on pass battle.");
        }, randomInterval(800, 1200));
    });
}
