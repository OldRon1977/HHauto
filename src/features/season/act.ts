// act.ts -- claims the season rewards. The fight is in fight.ts.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause } from "../../core/randomPause";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { debugDate } from "../../core/timers/duration";
import { checkTimer, getSecondsLeft, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readSeasonSecondsLeft } from "../../game/pageData";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { readRewardType } from "../../game/rewardSlot";
import {
    findClaimAllButtons, findPreviewClaimButton, findPreviewReward, findRewardSlot, findRewardsToClaim,
    isPassReward, readPreviewTier, readTierOfReward,
} from "../../game/seasonPage";
import { afterRedraw } from "../../mechanics/afterRedraw";
import { claimAllAtOnce } from "../../mechanics/claimAllAtOnce";
import { collectAllDelay, isFinalWindowOpen } from "../../mechanics/collectAllWindow";
import { isPassOwned } from "./read";
import { seasonCollectables, seasonCollectAllEnabled, seasonCollectEnabled, seasonEndAtSeconds } from "./state";

interface RewardToCollect {
    reward: string;
    button: HTMLElement;
    tier: string;
}

// Once per page load: after the page handler has read the end, a collect
// run does not read it again.
let isEndRemembered = false;

const nextRunDelay = () => ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
const goHome = () => gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));

function readEnd(): void {
    const secondsToEnd = readSeasonSecondsLeft();
    if (secondsToEnd !== undefined && secondsToEnd !== null) {
        setTimer("SeasonRemainingTime", secondsToEnd);
        seasonEndAtSeconds.write(Math.ceil(nowMs() / 1000) + Number(secondsToEnd));
    }
}

/** Reads the end of the season from its page, once per page load. */
export function rememberEndOnce(): void {
    if (isEndRemembered) return;
    isEndRemembered = true;
    readEnd();
}

/** The claimable rewards whose kind is on the collect list. */
function findListedRewards(rewardsToCollect: string[]): RewardToCollect[] {
    // Each reward claims on its own here. Without the pass the
    // pass rewards read claimable too (measured), so only the free
    // ones are taken.
    const claimable = findRewardsToClaim(isPassOwned());
    logHHAuto('Found ' + claimable.length + ' rewards available for collection before filtering');

    const listed: RewardToCollect[] = [];
    for (const button of claimable) {
        const reward = readRewardType(findRewardSlot(button));
        const tier = readTierOfReward(button);
        if (!rewardsToCollect.includes(reward)) continue;
        if (isPassReward(button)) {
            logHHAuto("Adding for collection tier n°" + tier + " reward (paid) : " + reward);
        } else {
            logHHAuto("Adding for collection n°" + tier + " reward (free) : " + reward);
        }
        listed.push({ reward, button, tier });
    }
    return listed;
}

/** Claims the selected reward, if the preview shows the one that is meant. */
function claimFromPreview(wanted: RewardToCollect, rewardsToCollect: string[]): void {
    const preview = findPreviewReward();
    const shownReward = readRewardType(findRewardSlot(preview));
    const shownTier = readPreviewTier();
    if (preview.length > 0
        && rewardsToCollect.includes(shownReward)
        && shownReward === wanted.reward
        && shownTier === wanted.tier) {
        logHHAuto("Collecting tier n°" + wanted.tier + " : " + shownReward);
        afterRedraw(() => { findPreviewClaimButton().click(); }, 500);
        return;
    }
    logHHAuto(`Issue collecting n°${wanted.tier} : ${wanted.reward} : \n`
        + `rewardPlaceHolder.length : ${preview.length}\n`
        + `rewardsToCollect.includes(currentSelectedRewardType) : ${rewardsToCollect.includes(shownReward)}\n`
        + `currentSelectedRewardType : ${shownReward} / currentToCollect.reward : ${wanted.reward} => ${shownReward === wanted.reward}\n`
        + `currentTier : ${shownTier} / currentToCollect.tier : ${wanted.tier} => ${shownTier === wanted.tier}`);
    logHHAuto("Proceeding with next one.");
}

function finishCollecting(): void {
    logHHAuto("Season collection finished.");
    setTimer('nextSeasonCollectTime', nextRunDelay());
    goHome();
}

/** A click on a reward only selects it; the button of the preview claims it. */
function collectOneByOne(pending: RewardToCollect[], rewardsToCollect: string[]): void {
    if (pending.length === 0) {
        finishCollecting();
        return;
    }
    const wanted = pending[0];
    logHHAuto("Selecting reward n°" + wanted.tier + " : " + wanted.reward);
    wanted.button.click();
    afterRandomPause(function () {
        claimFromPreview(wanted, rewardsToCollect);
        pending.shift();
        afterRedraw(() => collectOneByOne(pending, rewardsToCollect), 1000);
    }, 300, 500);
}

/** Goes to the page and collects there. True while the script is busy with it. */
export function collectRewards(): boolean {
    const rewardsToCollect = seasonCollectables.read();

    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDSeason")) {
        logHHAuto("Switching to Season Rewards screen.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDSeason"));
        return true;
    }
    if (!isEndRemembered) readEnd();
    const secondsToEnd = getSecondsLeft("SeasonRemainingTime");
    logHHAuto("Season end in " + debugDate(secondsToEnd));

    // Inside the final window the sweep runs on every visit; the collect-all
    // timer only schedules the script's own visit. The collect round may arrive
    // seconds before that timer runs out and would push it back 6 h.
    if (secondsToEnd <= 0 && seasonCollectAllEnabled.read() && checkTimer('nextSeasonCollectAllTime')) {
        logHHAuto("Season end unknown, not collecting all.");
        // Left run out, this timer would start the block again on every tick.
        setTimer('nextSeasonCollectAllTime', nextRunDelay());
    }
    if (isFinalWindowOpen(secondsToEnd) && seasonCollectAllEnabled.read()) {
        if (findClaimAllButtons().length > 0) {
            logHHAuto("Going to collect all Season item at once.");
            claimAllAtOnce(findClaimAllButtons, () => {
                // Check again later for new items to collect.
                setTimer('nextSeasonCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
            }, goHome);
            return true;
        }
        setTimer('nextSeasonCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
    }
    if (checkTimer('nextSeasonCollectTime') && seasonCollectEnabled.read()) {
        logHHAuto("Going to collect Season.");
        logHHAuto("setting autoloop to false");
        autoLoopEnabled.write(false);
        const listed = findListedRewards(rewardsToCollect);

        if (listed.length > 0) {
            collectOneByOne(listed, rewardsToCollect);
            return true;
        }
        logHHAuto("No season collection to do.");
        setTimer('nextSeasonCollectTime', nextRunDelay());
        setTimer('nextSeasonCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
        goHome();
    }
    return false;
}
