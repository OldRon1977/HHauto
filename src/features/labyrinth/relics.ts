// relics.ts -- marks the relic the script would take, and claims it.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { POWER_CALC_IMAGES } from "../../core/images";
import { randomInterval } from "../../core/random";
import { sleep } from "../../core/sleep";
import {
    findClaimButton,
    findFirstTeamClaimButton,
    findMarkedRelicCard,
    readRelicCards,
} from "../../game/labyrinthPage";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { chooseRelic } from "./decide";

/** Puts the green arrow on the chosen relic; a single relic needs none. */
export function markRelic(): void {
    const relics = readRelicCards();
    if (relics.length > 1) {
        logHHAuto("relics", relics);
        const relic = chooseRelic(relics)!;
        logHHAuto("relic", relic);

        GM_addStyle('.relicChosen {width: 25px; top: 0px; position: absolute; left: 197px;}');
        relic.card.append(`<img class="relicChosen" src=${POWER_CALC_IMAGES.chosen}>`);
    }
}

export async function claimRelic(): Promise<void> {
    const debug = debugEnabled.read();
    try {
        // Click the claim button INSIDE the card carrying the green arrow
        // (.relicChosen, set by markRelic). The click must follow the marked
        // card, not a positional index into the flat button list which can
        // mismatch the marker (issue #1716).
        let card = findMarkedRelicCard();
        if (card.length === 0) {
            // Marker not present yet: derive the same choice and use its card.
            const relics = readRelicCards();
            if (debug) logHHAuto('relics', relics);
            const relic = chooseRelic(relics)!;
            if (debug) logHHAuto('Selecting', relic);
            card = relic.card;
        }
        const claimButton = findClaimButton(card);
        if (claimButton.length === 0) {
            throw new Error('no claim button in chosen relic container');
        }
        if (debug) logHHAuto('Claiming relic-id', claimButton.attr('relic-id'));
        // Native click: a jQuery .trigger('click') does not actuate the game's
        // per-card claim and the leftmost relic gets claimed instead (issue
        // #1716). A real DOM click on the marked card's button does.
        claimButton[0].click();
    } catch {
        logHHAuto('Error selecting relics, select first no girl relic');
        findFirstTeamClaimButton().get(0)?.click();
    }
    await sleep(randomInterval(800, 1300));

    // Close reward popup or wait until it opens
    for (let i = 0; i < 3; i++) {
        const popupOpened = closeRewardPopupIfAny(debug, 'labyrinth_reward_popup');
        await sleep(randomInterval(800, 1300));
        if (popupOpened) break;
    }
}
