// act.ts -- claims the puzzle pieces of Lively Scene.
//
// A claim ends with the close of the reward popup, which reloads the page, so
// one page load yields one claim at most and the sweep goes on after the
// reload.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    findClaimablePiece, findClaimButton, readPieceRewardType, readPuzzlePieces, readTabInAddress,
} from "../../game/livelyScenePage";
import { KKPuzzlePieces } from "../../game/types/KKPuzzlePieces";
import { getLimitTimeBeforeEnd } from "../../mechanics/collectAllWindow";
import { markEventStale } from "../../mechanics/eventRegistry";
import { closeReloadingRewardPopup } from "../../mechanics/rewardPopup";
import { decideCollectTrigger, PuzzlePieceLite, selectClaimablePieces } from "./decide";
import { readSecondsToEnd } from "./read";
import {
    livelySceneCollectables, livelySceneCollectAllEnabled, livelySceneCollectEnabled, livelySceneManualCollectAll,
} from "./state";

/** One sweep at a time per page load. */
let collecting = false;

const isAutoCollectDue = () => livelySceneCollectEnabled.read() && checkTimer('nextLivelySceneEventCollectTime');

/** Collects on the open tab, when a switch or a waiting manual sweep calls for it. */
export async function collectOnPage(): Promise<void> {
    const manualCollectAll = livelySceneManualCollectAll.read();
    const secondsToEnd = readSecondsToEnd();
    const shouldTrigger = decideCollectTrigger({
        // A sweep before the timer has run out would find nothing and set it anew.
        autoCollect: isAutoCollectDue(),
        manualCollectAll,
        autoCollectAll: livelySceneCollectAllEnabled.read(),
        remainingTime: secondsToEnd,
        limitBeforeEnd: getLimitTimeBeforeEnd(),
    });
    if (shouldTrigger) {
        await collectRewards(secondsToEnd, manualCollectAll);
    }
}

function findPiecesToClaim(secondsToEnd: number, manualCollectAll: boolean): KKPuzzlePieces[] {
    const puzzlePieces = readPuzzlePieces();
    const rewardsToCollect = livelySceneCollectables.read();
    const needToCollectAll = secondsToEnd < getLimitTimeBeforeEnd() && livelySceneCollectAllEnabled.read();
    const needToCollect = isAutoCollectDue();

    const projected: (PuzzlePieceLite & { __orig: KKPuzzlePieces })[] = puzzlePieces.map((piece) => ({
        reward_unlocked: piece.reward_unlocked,
        reward_claimed: piece.reward_claimed,
        rewardType: readPieceRewardType(piece),
        __orig: piece,
    }));

    const claimablePieces = selectClaimablePieces(projected, {
        rewardsToCollect,
        needToCollect,
        needToCollectAll,
        manualCollectAll,
    }).map((p) => p.__orig);

    logHHAuto('claimablePieces', claimablePieces);
    return claimablePieces;
}

/** Ends a sweep that claimed nothing, so no reload follows that would go on. */
function retryLater(): void {
    // Left run out, the timer would make the page due again on every tick.
    setTimer('nextLivelySceneEventCollectTime', randomInterval(3600, 4000));
    livelySceneManualCollectAll.write(false);
    resumeAutoLoop();
}

export async function collectRewards(secondsToEnd: number, manualCollectAll = false): Promise<void> {
    // The event parser and the page handler can both get here on the same page
    // load -- the pipeline parses the event page the handler has just drawn --
    // and two sweeps would click the same puzzle pieces. The reload after a
    // claim clears the flag.
    if (collecting) {
        logHHAuto("LivelyScene collect already running on this page.");
        return;
    }
    collecting = true;
    let claimed = false;
    try {
        const rewards = findPiecesToClaim(secondsToEnd, manualCollectAll);
        if (manualCollectAll) livelySceneManualCollectAll.write(true);

        if (rewards.length > 0) {
            logHHAuto("Going to collect rewards.");
            logHHAuto("setting autoloop to false");
            autoLoopEnabled.write(false);

            for (const reward of rewards) {
                const puzzlePiece = findClaimablePiece(reward.id_piece);

                if (puzzlePiece.length > 0) {
                    puzzlePiece.trigger('click');
                    await randomPause(200, 400);

                    const collectButton = findClaimButton();
                    if (collectButton.length > 0) {
                        collectButton.trigger('click');
                        await randomPause(400, 700);
                        // Closing the popup reloads the page, so this DOM
                        // yields no second claim. The entry of the event is
                        // booked for an hour ahead, which would keep the
                        // pipeline from coming back to finish the sweep
                        // (#1857). Only on a claim that happened, so the extra
                        // visits stay bounded by the number of pieces and
                        // cannot become a reload loop (#1738).
                        markEventStale(readTabInAddress());
                        claimed = true;
                        await closeReloadingRewardPopup();
                        return;
                    }
                }
            }
            logHHAuto("No LivelyScene reward could be claimed on the page, retry in 1h.");
            retryLater();
        }
        else {
            logHHAuto("No (more) LivelyScene reward to collect .");
            setTimer('nextLivelySceneEventCollectTime', ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180));
            livelySceneManualCollectAll.write(false);
        }
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR during collect LivelyScene rewards: ${message}, retry in 1h`);
        retryLater();
    } finally {
        // After a claim the flag stays set: this DOM is spent, and the reload
        // that the popup close starts clears it.
        if (!claimed) collecting = false;
    }
}
