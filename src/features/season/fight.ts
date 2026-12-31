// fight.ts -- walks to the season fight, fights or waits, and leads back to
// the arena.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import type { BlockResult } from "../../core/scheduler/ModuleHandlerDescriptor";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { addNutakuSession, gotoPage, safeNavigateHref } from "../../game/PageNavigationService";
import {
    findOpponentCard, readFightAddress, readGirlRewards, readOpponentName, readTier,
} from "../../game/seasonArenaPage";
import { isFightDue } from "../../mechanics/energyFight";
import { waitForEnergy } from "../../mechanics/energyTimer";
import { boosterAutoEquipEnabled } from "../../mechanics/equippedBoosters";
import { readSeasonRaids } from "../../mechanics/loveRaids";
import { addArenaStyle, chooseArenaOpponent, payForNewOpponents } from "../../mechanics/seasonArena";
import { chooseOpponent, chooseWantedOpponent, isRewardSkinOnly } from "./decide";
import { isBetweenFights, readFightConditions, readOpponentChoice, readOpponentGirlReward } from "./read";
import {
    girlFocus, isMaxTierHard, isRunOngoing, kissRunThreshold, maxTierEnabled, maxTierNumber, seasonEnabled,
} from "./state";

const page = (name: `pagesID${string}`) => ConfigHelper.getHHScriptVars(name);

function waitHalfAnHour(): void {
    setTimer("nextSeasonTime", randomInterval(30 * 60, 35 * 60));
}

/** Whether the opponent has the girl reward the focus asks for. */
function hasWantedGirlReward(opponentId: number | string): boolean {
    const girlRewards = readGirlRewards(findOpponentCard(opponentId));
    if (girlRewards.length === 0) return false;
    logHHAuto(`Girl shard reward found for opponent ${opponentId}`);
    if (girlFocus.read() !== "girl") return true;

    const pageReward = readOpponentGirlReward(opponentId);
    if (pageReward === "skinOnly" || pageReward === "none") {
        logHHAuto("Season focus 'girl': the game lists the reward girl as owned, remaining fight reward is her skin.");
        return false;
    }
    if (pageReward === "unknown" && isRewardSkinOnly(girlRewards, readSeasonRaids())) {
        logHHAuto("Season focus 'girl': girl already won, remaining fight reward is her skin.");
        return false;
    }
    return true;
}

async function fightOnArena(): Promise<BlockResult> {
    addArenaStyle();

    const focus = girlFocus.read();
    const isFocusOnGirls = focus !== "off";
    // "MT hard" on: the highest tier is a hard cap. Off: a girl focus may keep
    // fighting past it while girl rewards are there, and below it fights run
    // unfiltered.
    const isHard = isMaxTierHard.read();
    const isCapSet = maxTierEnabled.read();
    const maxTier = maxTierNumber.read();
    const isMaxTierReached = isCapSet && readTier() >= maxTier;
    if (isMaxTierReached) {
        if (isHard || !isFocusOnGirls) {
            logHHAuto(`Max tier reached (${readTier()} >= ${maxTier}), not fighting anymore in season.`);
            waitHalfAnHour();
            return true;
        }
        logHHAuto(`Max tier reached (${readTier()} >= ${maxTier}) but Season focus "${focus}" enabled and MT hard off, will check for event girls.`);
    }

    const isGirlNeeded = isFocusOnGirls && (isHard || !isCapSet || isMaxTierReached);
    if (isFocusOnGirls && !isGirlNeeded) {
        logHHAuto("Below max tier (MT hard off), fighting regardless of event girls.");
    }
    let isGirlMissing = false;
    const choice = await chooseArenaOpponent((opponents, opponentIds) => {
        if (!isGirlNeeded) return chooseOpponent(opponents, readOpponentChoice());
        const chosen = chooseWantedOpponent(opponents, opponentIds.map(hasWantedGirlReward), readOpponentChoice());
        isGirlMissing = chosen === "noReward";
        return chosen === "noReward" ? -1 : chosen;
    });
    if (choice.kind === "payForNew") {
        payForNewOpponents(waitHalfAnHour);
        logHHAuto("setting autoloop to false");
        setTimer("nextSeasonTime", 5);
        return true;
    }
    if (choice.kind === "none") {
        if (isGirlMissing) {
            logHHAuto("Ignoring season fights as no girl to win on fight reward");
            waitHalfAnHour();
            return false;
        }
        logHHAuto("Season : was not able to choose opponent.");
        waitHalfAnHour();
        return "releaseSlot";
    }

    const card = findOpponentCard(choice.opponentId);
    if (kissRunThreshold.read() > 0) isRunOngoing.write(true);
    const address = readFightAddress(card);
    if (address === '') {
        logHHAuto('Season : Error getting opponent location');
        waitHalfAnHour();
        return false;
    }
    // safeNavigateHref lets the game's in-flight requests finish before the
    // URL change cancels them (#1598).
    safeNavigateHref(addNutakuSession(address) as string);
    logHHAuto(`Going to crush : ${readOpponentName(card)} (${choice.opponentId})`);
    setTimer("nextSeasonTime", 5);
    return true;
}

export async function fightOrWait(context: AutoLoopContext): Promise<BlockResult> {
    const conditions = readFightConditions();
    if (isFightDue(conditions)) {
        logHHAuto('Time to fight in Season.');
        logHHAuto("Performing auto Season.");
        if (getPage() === page("pagesIDSeasonArena")) {
            logHHAuto("On season arena page.");
            return fightOnArena();
        }
        logHHAuto("Remaining kisses : " + conditions.energy);
        logHHAuto("Switching to Season Arena screen.");
        gotoPage(page("pagesIDSeasonArena"));
        return "releaseSlot";
    }
    // Not on the battle page: there the handling of the result needs its turn.
    if (isBetweenFights()
        && context.currentPage !== page("pagesIDSeasonBattle")
        && context.currentPage !== page("pagesIDPvpArena")) {
        return "keepSlot";
    }
    if (conditions.isTimerExpired) {
        if (isRunOngoing.read()) isRunOngoing.write(false);
        const isOnlyBoosterMissing = isFightDue({ ...conditions, isBoosterMissing: false });
        if (isOnlyBoosterMissing) logHHAuto('Time for season but no booster equipped');
        if (isOnlyBoosterMissing && boosterAutoEquipEnabled.read()) {
            // The booster is equipped within a couple of minutes; waiting for
            // the next kiss would throw that fight time away.
            logHHAuto('Season blocked only by missing booster, retrying shortly.');
            setTimer("nextSeasonTime", randomInterval(60, 120));
        } else {
            waitForEnergy("nextSeasonTime", "kiss");
        }
    }
    return false;
}

export function returnToArena(): void {
    if (!seasonEnabled.read()) return;
    logHHAuto("Go back to Season arena after Season fight.");
    gotoPage(page("pagesIDSeasonArena"), {}, randomInterval(2000, 4000));
}
