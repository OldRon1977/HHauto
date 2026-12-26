// act.ts -- takes the free pulls.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { kickAutoLoop } from "../../core/scheduler/autoLoopKick";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { sleep } from "../../core/sleep";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    findFreePullButton, findPachinkoTile, FreePachinkoType, readFreePullCountdown, readShownPachinkoType,
} from "../../game/pachinkoPage";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { convertTimeToInt } from "../../game/timerText";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { FREE_PULLS, FreePull, isPullDue } from "./freePulls";

async function clickTile(type: FreePachinkoType): Promise<void> {
    findPachinkoTile(type).trigger("click");
    await sleep(randomInterval(400, 600));
}

function setLongTimer(pull: FreePull): void {
    setTimer(pull.timer, ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(1, 10));
}

function setTimerToNextPull(pull: FreePull): void {
    const countdown = readFreePullCountdown(pull.type);
    if (countdown.length > 0) {
        setTimer(pull.timer, convertTimeToInt(countdown) + randomInterval(1, 5));
    } else {
        logHHAuto(`Unable to find ${pull.type} Pachinko time, trying again later.`);
        setLongTimer(pull);
    }
}

/** Closes the reward and starts the loop again, without keeping the block waiting for it. */
function finishPullLater(): void {
    setTimeout(() => {
        closeRewardPopupIfAny();
        autoLoopEnabled.write(true);
        logHHAuto("setting autoloop to true");
        kickAutoLoop(randomInterval(500, 800));
    }, randomInterval(300, 600));
}

/** Goes to the page, or takes the pull there. False when that failed. */
async function takeFreePull(pull: FreePull): Promise<boolean> {
    const pachinkoPage = ConfigHelper.getHHScriptVars("pagesIDPachinko");
    try {
        if (getPage() !== pachinkoPage) {
            logHHAuto("Navigating to Pachinko window.");
            gotoPage(pachinkoPage);
            return true;
        }
        logHHAuto("Detected Pachinko Screen. Fetching Pachinko, setting autoloop to false");
        autoLoopEnabled.write(false);
        logHHAuto("switch to " + pull.type);
        await clickTile(pull.type);
        if (readShownPachinkoType() !== pull.type) {
            logHHAuto(`Error pachinko ${pull.type} not loaded after click, retry`);
            await clickTile(pull.type);
        }

        const button = findFreePullButton();
        if (button.length === 0) logHHAuto("Not ready yet");
        else button.trigger("click");
        await sleep(randomInterval(100, 200));

        setTimerToNextPull(pull);
        finishPullLater();
        return true;
    } catch (error) {
        logHHAuto(`Catched error : Could not collect ${pull.type} Pachinko... ${error}`);
        setLongTimer(pull);
        return false;
    }
}

/** Takes the first pull that is due; the next one only when that failed. */
export async function takeDuePull(): Promise<boolean> {
    for (const pull of FREE_PULLS) {
        if (!isPullDue(pull)) continue;
        logHHAuto(`Time to fetch ${pull.name} Pachinko.`);
        if (await takeFreePull(pull)) return true;
    }
    return false;
}
