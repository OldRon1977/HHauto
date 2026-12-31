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

/** The page of a single fight has the popup hidden from the start; after ten fights at once it is added. */
export function isRewardPopupOpen(): boolean {
    const popup = $('#rewards_popup')[0];
    return popup !== undefined && ["block", ""].includes(popup.style.display);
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
    return $('#rewards_popup .shards_wrapper .slot_girl_shards').toArray().map(readShardReward);
}

function readShardReward(slot: HTMLElement): ShardReward {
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
 * Clicks the button that skips the animation of the fight, once the game shows
 * it. The game draws it hidden and shows it by changing its style; the page of
 * ten fights at once has none.
 */
export function skipFightWhenOffered(): void {
    const button = $(`#contains_all ${SKIP_BUTTON}`)[0];
    if (!button) return;
    const findOffered = () => $(`#contains_all #new_battle ${SKIP_BUTTON}[style]`)[0];
    const onChange = () => {
        if (findOffered()?.style.display !== "block") return;
        setTimeout(() => {
            findOffered().click();
            logHHAuto("Clicking on pass battle.");
        }, randomInterval(800, 1200));
    };
    new MutationObserver((mutations) => mutations.forEach(onChange)).observe(button, { attributes: true });
}
