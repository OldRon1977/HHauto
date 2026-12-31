// act.ts -- claims the reward tiers of Double Penetration.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    DOUBLE_PENETRATION_HALVES, DOUBLE_PENETRATION_PASS, findTierClaimButton, findTiersToClaim,
} from "../../game/doublePenetrationPage";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { claimInTurn, ownsPass, pickTier } from "../../mechanics/rewardTrack";
import { readSecondsToEnd } from "./read";
import {
    doublePenetrationCollectables, doublePenetrationCollectAllEnabled, doublePenetrationCollectEnabled,
} from "./state";

const nextRunDelay = () => ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);

/** One run at a time: "Collect all" can be clicked while the claims go on. */
let collecting = false;

/** Claims on the open tab, when a switch calls for it. */
export function collectAfterEntry(): void {
    const secondsToEnd = readSecondsToEnd();
    if (doublePenetrationCollectEnabled.read()
        || secondsToEnd < getLimitTimeBeforeEnd() && doublePenetrationCollectAllEnabled.read()) {
        collectRewards(secondsToEnd);
    }
}

export function collectRewards(secondsToEnd: number, manualCollectAll = false): void {
    try {
        const rewardsToCollect = doublePenetrationCollectables.read();

        const needToCollectAll = secondsToEnd < getLimitTimeBeforeEnd() && doublePenetrationCollectAllEnabled.read();
        const needToCollect = checkTimer('nextDpEventCollectTime') && doublePenetrationCollectEnabled.read();

        const isPassPaid = ownsPass(DOUBLE_PENETRATION_PASS);

        if (!needToCollect && !needToCollectAll && !manualCollectAll) return;
        if (collecting) {
            logHHAuto("Double penetration collect already running on this page.");
            return;
        }

        logHHAuto("Checking double penetration event for collectable rewards.");
        logHHAuto("setting autoloop to false");
        autoLoopEnabled.write(false);

        const buttonsToCollect: HTMLElement[] = [];
        for (const tier of findTiersToClaim()) {
            const button = findTierClaimButton(tier);
            if (pickTier(tier, DOUBLE_PENETRATION_HALVES, isPassPaid, rewardsToCollect, needToCollectAll || manualCollectAll, button.getAttribute("tier"))) {
                buttonsToCollect.push(button);
            }
        }

        if (buttonsToCollect.length > 0) {
            collecting = true;
            claimInTurn(buttonsToCollect, () => {
                collecting = false;
                logHHAuto("Double penetration collection finished.");
                setTimer('nextDpEventCollectTime', nextRunDelay());
                resumeAutoLoop();
            });
        } else {
            logHHAuto("No double penetration reward to collect.");
            setTimer('nextDpEventCollectTime', nextRunDelay());
            resumeAutoLoop();
        }
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR during collect DP rewards: ${message}, retry in 1h`);
        // Left run out, the timer would make the page due again on every tick.
        setTimer('nextDpEventCollectTime', randomInterval(3600, 4000));
        resumeAutoLoop();
    }
}
