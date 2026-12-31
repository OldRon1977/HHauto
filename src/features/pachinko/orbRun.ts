// orbRun.ts -- the run of several pulls that the player starts with the button.
//
// A round takes one pull, and the answer of the game starts the next round.
// While the run lasts the auto-loop is off, and the open popup is its sign of
// life: when the player closes it, the next round ends the run.

import { nowMs } from "../../core/clock";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause, randomPause } from "../../core/randomPause";
import { kickAutoLoop } from "../../core/scheduler/autoLoopKick";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { startAnswerDeadline } from "../../game/answerDeadline";
import { ConfigHelper } from "../../game/ConfigHelper";
import {
    countGirlsToWin, findNoGirlsWarning, findOrbButton, findPlayAgainButton, findWarningConfirmButton,
    hasPrizeList, hasRewardPopupButton, isGirlInReward, onPullAnswered, PullAnswer, readOrbsLeft, readPanelType,
} from "../../game/pachinkoPage";
import { getPage } from "../../game/PageHelper";
import { safeReload } from "../../game/PageNavigationService";
import { closeGirlRewardPopupIfAny, closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { chooseOrbsLeft, isWithoutGirls } from "./decide";
import { OrbChoice, PopupTools, readChoice, showChoice, showError, showProgress, updateProgress } from "./orbPopup";

const MAX_RETRIES = 3;
const REWARD_POPUP_TIMEOUT_MS = 3000;

interface OrbRun extends OrbChoice {
    tools: PopupTools;
    /** False once the run has ended: an answer that comes later starts no round. */
    isRunning: boolean;
    orbsAtStart: number;
    /** The count in the last answer of the game, undefined before the first. */
    answeredOrbsLeft?: number;
    retries: number;
    /** Ends the wait for the answer to the last pull, undefined before the first. */
    stopAnswerDeadline?: () => void;
}

/** The last run, also after its end. */
let run: OrbRun | undefined;
let isListening = false;

function endRun(): void {
    if (!run) return;
    run.isRunning = false;
    run.stopAnswerDeadline?.();
}

/** Opens the popup where the player chooses, which ends a run. The loop is left to the caller. */
function openChoice(tools: PopupTools, orbsSpent?: number): void {
    endRun();
    showChoice(tools, () => { launch(tools); }, orbsSpent);
}

/**
 * The button of the player. A run whose popup was closed can still wait for its
 * next round, and with the run ended no round comes that would start the loop.
 */
export function openChoiceByButton(tools: PopupTools): void {
    const holdsLoop = run?.isRunning === true;
    openChoice(tools);
    if (holdsLoop) resumeAutoLoop();
}

function mustStopForNoGirls({ goesOnWithoutGirls }: OrbChoice): boolean {
    return !goesOnWithoutGirls && isWithoutGirls({
        panelType: readPanelType(),
        girlsToWin: countGirlsToWin(),
        arePrizesShown: hasPrizeList(),
    });
}

function launch(tools: PopupTools): void {
    const choice = readChoice();
    const { label, orbName, orbsToSpend } = choice;

    // Checked in every round as well: here a run on an emptied pachinko does not even start.
    if (mustStopForNoGirls(choice)) {
        logHHAuto("No girl left on this pachinko, not starting the run.");
        showError(tools.getText("PachinkoNoGirls"));
        return;
    }
    const orbsAtStart = readOrbsLeft(orbName);
    if (orbsAtStart <= 0) {
        logHHAuto("No Orbs left for : " + label);
        showError(tools.getText("PachinkoSelectorNoButtons"));
        return;
    }
    if (Number.isNaN(orbsToSpend) || orbsToSpend < 1 || orbsToSpend > orbsAtStart) {
        logHHAuto("Invalid orbs number " + orbsToSpend);
        showError(`${tools.getText("PachinkoInvalidOrbsNb")} : ${orbsToSpend}`);
        return;
    }

    // Only now: a run that does not start has nothing that would start the loop again.
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
    showProgress(tools, choice, cancel);
    if (!isListening) {
        isListening = true;
        onPullAnswered(takeAnswer);
    }
    logHHAuto(`Pachinko run starting: ${label}, target ${orbsToSpend}, available ${orbsAtStart}.`);
    run = { ...choice, tools, isRunning: true, orbsAtStart, retries: 0 };
    playRoundLater(run, 500, 1500);
}

/** The loop is started here: with the run ended, no round comes that would do it. */
function cancel(): void {
    if (!run) return;
    run.tools.popup.close();
    logHHAuto("Cancel clicked, closing popUp.");
    endRun();
    autoLoopEnabled.write(true);
    logHHAuto("setting autoloop to true");
    kickAutoLoop(randomInterval(500, 800));
}

/** The round belongs to `current`: when that run ends in the pause, no other run takes it over. */
function playRoundLater(current: OrbRun, minMs: number, maxMs: number): void {
    afterRandomPause(() => {
        if (!current.isRunning) return;
        playRound(current).catch((error: unknown) => { stopAfterFailure(current, error); });
    }, minMs, maxMs);
}

function stopWithError(current: OrbRun, text: string): void {
    openChoice(current.tools);
    showError(text);
}

/**
 * A click handler of the game can throw. No further try: the pull may have been
 * sent before, and its answer would then start a second row of rounds.
 */
function stopAfterFailure(current: OrbRun, error: unknown): void {
    logHHAuto("ERROR: Pachinko round failed, stopping.", error);
    // A run started since holds the loop.
    if (run !== current) return;
    // Cancel may have ended the run in the meantime, its popup stays closed.
    if (current.isRunning) stopWithError(current, String(error));
    resumeAutoLoop();
}

function stopForNoGirls(current: OrbRun): void {
    logHHAuto("No more girl on Pachinko, cancelling.");
    stopWithError(current, current.tools.getText("PachinkoNoGirls"));
}

function retryOrStop(current: OrbRun): void {
    if (current.retries < MAX_RETRIES) {
        logHHAuto("Pachinko failure, retry once.");
        current.retries++;
        playRoundLater(current, 100, 300);
    } else {
        logHHAuto("Pachinko failure, cancelling.");
        stopWithError(current, current.tools.getText("PachinkoFailure"));
        resumeAutoLoop();
    }
}

/**
 * After a full run the page still offers games that have been played, until it
 * is loaded again (#1799). safeReload lets the last request end first: a reload
 * that cancels it brings the Forbidden page (#1598). It starts the loop again
 * as well, so without it that is done here.
 */
function reloadStalePage(): void {
    if (getPage() === ConfigHelper.getHHScriptVars("pagesIDPachinko")) safeReload();
    else resumeAutoLoop();
}

function endWithClosedPopup(current: OrbRun): void {
    current.isRunning = false;
    logHHAuto("PopUp closed, cancelling interval, restart autoloop.");
    resumeAutoLoop();
}

async function playRound(current: OrbRun): Promise<void> {
    if (!current.tools.popup.isOpen()) {
        endWithClosedPopup(current);
        return;
    }
    if (findNoGirlsWarning().length > 0) {
        const confirm = findWarningConfirmButton().get(0);
        if (!current.goesOnWithoutGirls || !confirm) {
            stopForNoGirls(current);
            resumeAutoLoop();
            return;
        }
        confirm.click();
        logHHAuto("By pass no girl popup closed");
    }

    const { orbName, orbsAtStart, orbsToSpend, answeredOrbsLeft } = current;
    const shownOrbsLeft = readOrbsLeft(orbName);
    const orbsLeft = chooseOrbsLeft(answeredOrbsLeft, shownOrbsLeft);
    const orbsSpent = orbsAtStart - orbsLeft;
    if (debugEnabled.read()) {
        logHHAuto(`Pachinko progress: spent ${orbsSpent}/${orbsToSpend} (orbsLeft server=${answeredOrbsLeft ?? "n/a"} dom=${shownOrbsLeft}).`);
    }
    if (current.stopsAtFirstGirl && isGirlInReward()) {
        logHHAuto("Girl in reward, stopping...");
        openChoice(current.tools, orbsSpent);
        resumeAutoLoop();
        return;
    }
    updateProgress(orbsSpent, orbsToSpend);

    if (orbsSpent >= orbsToSpend) {
        closeRewardPopupIfAny(false);
        logHHAuto(`Pachinko run finished: spent ${orbsSpent}/${orbsToSpend} orbs, ${orbsLeft} left.`);
        openChoice(current.tools, orbsSpent);
        reloadStalePage();
        return;
    }
    // The last girl can be won during the run, and the game does not warn on
    // every pachinko (#1863). After the check above, so that a run that has
    // reached its number ends with the orbs spent.
    if (mustStopForNoGirls(current)) {
        closeRewardPopupIfAny(false);
        logHHAuto(`No girl left on this pachinko, stopping after ${orbsSpent}/${orbsToSpend} orbs.`);
        stopForNoGirls(current);
        reloadStalePage();
        return;
    }
    await pull(current);
}

/** The answer of the game starts the next round, see takeAnswer. */
async function pull(current: OrbRun): Promise<void> {
    const button = findOrbButton(current.orbName).get(0);
    const playAgain = findPlayAgainButton();
    if (playAgain.length > 0) {
        playAgain.trigger("click");
        awaitAnswer(current);
        return;
    }
    await closeReward();
    // That takes up to 4 s, and the player can end the run meanwhile. A run
    // started since holds the loop, so the old one must not start it again.
    if (run !== current) return;
    if (!current.isRunning || !current.tools.popup.isOpen()) {
        endWithClosedPopup(current);
        return;
    }
    if (!button) {
        logHHAuto(`No button for ${current.orbName} on the page, stopping.`);
        stopWithError(current, current.tools.getText("PachinkoSelectorNoButtons"));
        resumeAutoLoop();
        return;
    }
    button.click();
    awaitAnswer(current);
}

function awaitAnswer(current: OrbRun): void {
    current.stopAnswerDeadline = startAnswerDeadline(() => {
        logHHAuto("ERROR: No reply from server after more than 5s.");
        retryOrStop(current);
    }, randomInterval(5000, 8000));
}

function takeAnswer({ isRefused, orbs }: PullAnswer): void {
    if (!run) return;
    // The loop runs again by then and takes free pulls of its own.
    if (!run.isRunning) {
        if (debugEnabled.read()) logHHAuto("Ajax catched, do nothing");
        return;
    }
    // Before its first pull a run has nothing to be answered: this belongs to a
    // pull of the run before, and would start a second row of rounds.
    if (!run.stopAnswerDeadline) return;
    // Also for a refusal: the next pull has a deadline of its own, and a second one would take a pull too many.
    run.stopAnswerDeadline();
    if (isRefused || !orbs) {
        if (isRefused && debugEnabled.read()) logHHAuto("Not response success");
        retryOrStop(run);
        return;
    }
    const orbsLeft = orbs[run.orbName];
    if (typeof orbsLeft === "number") run.answeredOrbsLeft = orbsLeft;
    playRoundLater(run, 200, 500);
}

/**
 * Closes the reward of the last pull. The popup of a won girl opens with the
 * button to the harem, and the one that closes it can come a moment later: a
 * single look leaves the popup open and the run hangs (#1745).
 */
async function closeReward(): Promise<void> {
    const deadline = nowMs() + REWARD_POPUP_TIMEOUT_MS;
    while (!closeRewardPopupIfAny(false)) {
        if (!hasRewardPopupButton() || nowMs() >= deadline) return;
        await randomPause(150, 300);
    }
    // The popup of a girl can follow the one of another reward.
    await randomPause(500, 1000);
    closeGirlRewardPopupIfAny(true);
}
