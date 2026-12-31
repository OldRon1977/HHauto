// act.ts -- walks to the fight, claims the tiers and leads back to the arena.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { debugDate } from "../../core/timers/duration";
import { checkTimer, getSecondsLeft, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readEnergy } from "../../game/HeroHelper";
import { getPage } from "../../game/PageHelper";
import { addNutakuSession, gotoPage, safeNavigateHref } from "../../game/PageNavigationService";
import {
    findClaimAllButtons, findFightButton, findOpponentLink, findTierClaimButton, findTiersToClaim,
    PENTA_DRILL_HALVES, readSecondsToEnd,
} from "../../game/pentaDrillPage";
import { readPentaDrillGirls } from "../../game/pageData";
import { claimAllAtOnce } from "../../mechanics/claimAllAtOnce";
import { collectAllDelay, isFinalWindowOpen } from "../../mechanics/collectAllWindow";
import { isFightDue } from "../../mechanics/energyFight";
import { waitForEnergy } from "../../mechanics/energyTimer";
import { goOnAwakening, readRefusal } from "../../mechanics/girlAwakening";
import { claimInTurn, pickTier } from "../../mechanics/rewardTrack";
import { countWithoutXp, sortByXp } from "./decide";
import { getActionDelayMs, isPassOwned, isStoppedWithoutXp, readFightConditions } from "./read";
import {
    awakenGirlsEnabled, drillRunThreshold, isRunOngoing, pentaDrillCollectables, pentaDrillCollectAllEnabled, pentaDrillCollectEnabled,
    pentaDrillEnabled, teamXp, xpTrainingEnabled,
} from "./state";
import { buildAndSave, goToTeamBuild, isBuildDue, isBuildRequested } from "./teamSaving";
import { chooseAndMarkOpponent } from "./ui";

// Once per page load: after the page handler has read the end, a collect
// run does not read it again.
let isEndRemembered = false;

const nextRunDelay = () => ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
const goHome = () => gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
const goToArena = () => gotoPage(ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"));

function waitHalfAnHour(): void {
    setTimer("nextPentaDrillTime", randomInterval(30 * 60, 35 * 60));
}

function goToChosenOpponent(): void {
    const opponent = chooseAndMarkOpponent();
    if (opponent === undefined) {
        logHHAuto("PentaDrill : was not able to choose opponent.");
        waitHalfAnHour();
        return;
    }
    const id = opponent.player.id_fighter;
    const link = findOpponentLink(id);
    if (drillRunThreshold.read() > 0) isRunOngoing.write(true);
    const address = link.attr('href') || '';
    if (address === '') {
        logHHAuto('PentaDrill : Error getting opponent location');
        waitHalfAnHour();
        return;
    }
    logHHAuto(`Going to crush : ${opponent.player.nickname} (${id})`);
    // safeNavigateHref switches autoLoop off, waits for AJAX idle
    // and changes the URL in one go (#1598 race protection).
    safeNavigateHref(addNutakuSession(address) as string);
}

function startFight(): void {
    const fightButton = findFightButton();
    if (fightButton.length === 0) {
        logHHAuto('PentaDrill : Perform button is disabled, can\'t fight now.');
        waitHalfAnHour();
        return;
    }
    fightButton.trigger('click');
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
}

/**
 * Whether to fight with these girls. False while the script is on its way to
 * awaken or replace some of them, and when the player wants no fight without experience.
 */
function isTeamReady(): boolean {
    const girls = readPentaDrillGirls();
    if (girls.length === 0) {
        logHHAuto("PentaDrill : no girls found on the page, fighting without a look at their experience.");
        teamXp.clear();
        return true;
    }
    const sorted = sortByXp(girls);
    teamXp.write(sorted);
    logHHAuto(`PentaDrill : ${sorted.gaining}/${girls.length} girls gain experience, `
        + `${sorted.atCap.length} at their level cap, ${sorted.finished.length} at the last level.`);

    const toAwaken = awakenGirlsEnabled.read() ? sorted.atCap.filter((girl) => !readRefusal(girl)) : [];
    if (toAwaken.length > 0) {
        goOnAwakening(toAwaken, ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"));
        return false;
    }
    if (countWithoutXp(sorted) > 0 && isBuildDue()) {
        goToTeamBuild();
        return false;
    }
    if (isStoppedWithoutXp()) {
        logHHAuto("PentaDrill : no fight while a girl gains no experience.");
        waitHalfAnHour();
        return false;
    }
    return true;
}

/** One step towards the fight per page. */
function fight(): void {
    logHHAuto("Performing auto PentaDrill.");
    const page = getPage();
    if (page === ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena")) {
        logHHAuto("On PentaDrill arena page.");
        goToChosenOpponent();
    } else if (page === ConfigHelper.getHHScriptVars("pagesIDPentaDrillPreBattle")) {
        logHHAuto("On PentaDrill pre battle page.");
        if (!xpTrainingEnabled.read() || isTeamReady()) startFight();
    } else if (page === ConfigHelper.getHHScriptVars("pagesIDEditPentaDrillTeam") && isBuildRequested()) {
        buildAndSave();
    } else {
        logHHAuto("Remaining drill : " + readEnergy("drill"));
        logHHAuto("Switching to PentaDrill Arena screen.");
        goToArena();
    }
}

/** Returns whether the script is busy: it is on its way to a fight. */
export function fightOrWait(): boolean {
    const conditions = readFightConditions();
    if (isFightDue(conditions)) {
        logHHAuto('Time to fight in PentaDrill.');
        fight();
        return true;
    }
    if (isFightDue({ ...conditions, isBoosterMissing: false })) {
        logHHAuto('Time for PentaDrill but no booster equipped');
    }
    if (conditions.isTimerExpired) {
        if (isRunOngoing.read()) isRunOngoing.write(false);
        waitForEnergy("nextPentaDrillTime", "drill");
    }
    return false;
}

export function returnToArena(): void {
    if (!pentaDrillEnabled.read()) return;
    logHHAuto("Go back to Penta drill arena after fight.");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDPentaDrillArena"), {}, getActionDelayMs());
}

function readEnd(): void {
    const secondsToEnd = readSecondsToEnd();
    if (secondsToEnd !== undefined && getSecondsLeft("pentaDrillRemainingTime") === 0) {
        setTimer("pentaDrillRemainingTime", secondsToEnd);
    }
}

/** Reads the end of the event from its page, once per page load. */
export function rememberEndOnce(): void {
    if (isEndRemembered) return;
    isEndRemembered = true;
    readEnd();
}

function findButtonsToCollect(): HTMLElement[] {
    const rewardsToCollect = pentaDrillCollectables.read();
    const isPassPaid = isPassOwned();

    const buttonsToCollect: HTMLElement[] = [];
    const tiers = findTiersToClaim();
    logHHAuto('Found ' + tiers.length + ' rewards available for collection before filtering');
    for (const tier of tiers) {
        const button = findTierClaimButton(tier);
        if (pickTier(tier, PENTA_DRILL_HALVES, isPassPaid, rewardsToCollect, false, button.getAttribute("tier"))) {
            buttonsToCollect.push(button);
        }
    }
    return buttonsToCollect;
}

/** Goes to the page and collects there. True while the script is busy with it. */
export function collectRewards(): boolean {
    if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDPentaDrill")) {
        logHHAuto("Switching to PentaDrill Rewards screen.");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDPentaDrill"));
        return true;
    }
    if (!isEndRemembered) readEnd();
    const secondsToEnd = getSecondsLeft("pentaDrillRemainingTime");
    logHHAuto("PentaDrill end in " + debugDate(secondsToEnd));

    // Inside the final window the sweep runs on every visit; the collect-all
    // timer only schedules the script's own visit. The collect round may arrive
    // seconds before that timer runs out and would push it back 6 h.
    if (secondsToEnd <= 0 && pentaDrillCollectAllEnabled.read() && checkTimer('nextPentaDrillCollectAllTime')) {
        logHHAuto("PentaDrill end unknown, not collecting all.");
        // Left run out, this timer would start the block again on every tick.
        setTimer('nextPentaDrillCollectAllTime', nextRunDelay());
    }
    if (isFinalWindowOpen(secondsToEnd) && pentaDrillCollectAllEnabled.read()) {
        if (findClaimAllButtons().length > 0) {
            logHHAuto("Going to collect all PentaDrill item at once.");
            claimAllAtOnce(findClaimAllButtons, () => {
                // Check again later for new items to collect.
                setTimer('nextPentaDrillCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
            }, goHome);
            return true;
        }
        setTimer('nextPentaDrillCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
    }
    if (checkTimer('nextPentaDrillCollectTime') && pentaDrillCollectEnabled.read()) {
        logHHAuto("Going to collect PentaDrill.");
        logHHAuto("setting autoloop to false");
        autoLoopEnabled.write(false);
        const buttonsToCollect = findButtonsToCollect();

        if (buttonsToCollect.length > 0) {
            claimInTurn(buttonsToCollect, () => {
                logHHAuto("PentaDrill collection finished.");
                setTimer('nextPentaDrillCollectTime', nextRunDelay());
                goHome();
            });
            return true;
        }
        logHHAuto("No PentaDrill collection to do.");
        setTimer('nextPentaDrillCollectTime', nextRunDelay());
        setTimer('nextPentaDrillCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
        goHome();
    }
    return false;
}
