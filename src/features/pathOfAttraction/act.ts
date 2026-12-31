// act.ts -- claims the reward tiers of Path of Attraction.
//
// A claim ends with the close of the reward popup, which reloads the page, so
// one page load yields one claim and the sweep goes on after the reload.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { randomPause } from "../../core/randomPause";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import {
    findRewardButton, findTierTape, PathOfAttractionSlot, readNumberOfTiers,
} from "../../game/pathOfAttractionPage";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { closeReloadingRewardPopup } from "../../mechanics/rewardPopup";
import { chooseReward, isCollectAllDue } from "./decide";
import { readClaimableRewards, readSecondsToEnd } from "./read";
import {
    pathOfAttractionCollectables, pathOfAttractionCollectAllEnabled, pathOfAttractionCollectEnabled,
    pathOfAttractionManualCollectAll,
} from "./state";

export interface CollectReason {
    /** The player's "Collect all", now or before the last reload. */
    manual: boolean;
    /** The final window before the end of the event is open. */
    collectAllDue: boolean;
}

/** One sweep at a time: "Collect all" can be clicked while the automatic one waits. */
let collecting = false;

/** Collects on the open tab, when a switch or a waiting manual sweep calls for it. */
export async function resumeCollecting(): Promise<void> {
    const manual = pathOfAttractionManualCollectAll.read();
    // Read here too: on an open tab the page handler calls the event parser, the
    // other reader of the countdown, only with the regular or the mythic event
    // switched on. The block handleEventParsing does not ask these switches.
    const secondsToEnd = readSecondsToEnd();
    const collectAllDue = isCollectAllDue({
        isCollectAllEnabled: pathOfAttractionCollectAllEnabled.read(),
        secondsToEnd,
        limitBeforeEnd: getLimitTimeBeforeEnd(),
    });
    if (pathOfAttractionCollectEnabled.read() || manual || collectAllDue) {
        await collectRewards({ manual, collectAllDue });
    }
}

async function claim({ tier, type, slot }: PathOfAttractionSlot): Promise<void> {
    logHHAuto(`Going to get the ${type} reward of tier ${tier}`);
    slot.trigger('click');
    await randomPause(300, 800);
    findRewardButton().trigger('click');
    await closeReloadingRewardPopup();
}

export async function collectRewards({ manual, collectAllDue }: CollectReason): Promise<void> {
    const debug = debugEnabled.read();
    const needToCollect = pathOfAttractionCollectEnabled.read();
    // Before anything else: the sweep has to be known after the reload.
    if (manual) pathOfAttractionManualCollectAll.write(true);

    if (!needToCollect && !collectAllDue && !manual) return;
    if (collecting) {
        logHHAuto("Path of Attraction collect already running on this page.");
        return;
    }

    const rewardsToCollect = pathOfAttractionCollectables.read();

    logHHAuto("Checking Path of Attraction for collectable rewards.");

    const numberTiers = readNumberOfTiers();
    const { free, paid } = readClaimableRewards();

    logHHAuto("numberTiers: " + numberTiers);
    if (debug) {
        logHHAuto("freeClaimableRewards", free);
        logHHAuto("paidClaimableRewards", paid);
    }

    if (!(numberTiers > 0 && (free.length > 0 || paid.length > 0))) {
        logHHAuto("No Path of Attraction reward to collect.");
        pathOfAttractionManualCollectAll.write(false);
        return;
    }

    logHHAuto(`Collecting rewards, ${free.length + paid.length} rewards to collect , setting autoloop to false`);
    collecting = true;
    autoLoopEnabled.write(false);
    try {
        findTierTape().animate({ scrollLeft: 0 });
        await randomPause(300, 800);

        // Read again: the player can have clicked "Collect all" meanwhile.
        const isManual = manual || pathOfAttractionManualCollectAll.read();
        // Both kinds of "collect all" come first: they must not depend on the
        // list being readable.
        const reward = chooseReward(free, paid, numberTiers,
            ({ type }) => collectAllDue || isManual || rewardsToCollect.includes(type));
        if (reward) {
            await claim(reward);
            return;
        }

        logHHAuto("Path of Attraction collection finished.");
        resumeAutoLoop();
    } catch (err) {
        // The next page load tries again; until then nothing is due here.
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR during collect Path of Attraction rewards: ${message}`);
        resumeAutoLoop();
    } finally {
        collecting = false;
    }
}
