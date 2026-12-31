// fight.ts -- walks to the league, fights the first opponent of the list or
// waits, and leads back to the league after a fight.

import { logHHAuto } from "../../core/log/log";
import { debugEnabled } from "../../core/log/debugMode";
import { randomInterval } from "../../core/random";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { kickAutoLoop } from "../../core/scheduler/autoLoopKick";
import { autoLoopEnabled, autoLoopIntervalMs } from "../../core/scheduler/autoLoopSwitch";
import type { BlockResult } from "../../core/scheduler/ModuleHandlerDescriptor";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHero, readEnergy } from "../../game/HeroHelper";
import {
    countLeagueRows, countLeagues, findRewardClaimButton, hasForcedInfo, isNarrowScreen, readOwnPlace, readOwnPoints,
    readPageOpponents, readPointsAtPlace, readSecondsToLeagueEnd, sendFights, showLeaderboardAddress,
    showPreBattleAddress,
} from "../../game/leaguePage";
import { readLeagueTier } from "../../game/pageData";
import { getPage } from "../../game/PageHelper";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import { isFightDue } from "../../mechanics/energyFight";
import { waitForEnergy } from "../../mechanics/energyTimer";
import { blockPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { chooseDemotionRank, chooseStayRank, countFights, leaguePromotionCutoff } from "./decide";
import type { LeagueOpponent } from "./decide";
import { countAvailableFights, readFightConditions, readOpponents } from "./read";
import {
    isRunOngoing, leagueCollectEnabled, leagueEnabled, maxPointsPerFight, runThreshold, targetLeagueIndex, threshold,
    winCurrentAllowed,
} from "./state";

const page = (name: `pagesID${string}`) => ConfigHelper.getHHScriptVars(name);

function waitHalfAnHour(): void {
    setTimer("nextLeaguesTime", randomInterval(30 * 60, 35 * 60));
}

function collectReward(): void {
    const button = findRewardClaimButton();
    if (button.length > 0) {
        button.trigger('click');
        gotoPage(page("pagesIDLeaderboard"));
    }
}

/** A blocked spending keeps the script from waiting for the league before a rest. */
function waitWithoutOpponent(): void {
    logHHAuto('No valid targets!');
    blockPlannedSpending("challenge");
    const leagueEnd = readSecondsToLeagueEnd();
    // The league is over and its reward is shown, or the page names no end.
    if (hasForcedInfo() || leagueEnd <= 0) {
        waitHalfAnHour();
    } else {
        logHHAuto('Set timer to league ends.');
        const earliest = leagueEnd > 5 * 60 ? leagueEnd - 5 * 60 : leagueEnd;
        setTimer("nextLeaguesTime", randomInterval(earliest, leagueEnd));
    }
}

/** Whether a fight could take the player past the last place that goes down. Waits and goes home then. */
function isStoppedAboveTarget(tier: number, target: number, score: number): boolean {
    const rank = chooseDemotionRank(readOwnPlace(), countLeagueRows(), isNarrowScreen());
    const limit = readPointsAtPlace(rank);
    logHHAuto(`Current league above target (${tier}/${target}), needs to demote. Max rank : ${rank}. Score should not be higher than : ${limit}`);
    if (score + maxPointsPerFight.read() < limit) return false;

    if (readSecondsToLeagueEnd() <= 60 * 60) {
        logHHAuto("Can't do league as could go above demote, as last hour setting timer to 5 mins");
        setTimer("nextLeaguesTime", randomInterval(5 * 60, 8 * 60));
    } else {
        logHHAuto("Can't do league as could go above demote, setting timer to 30 mins");
        waitHalfAnHour();
    }
    blockPlannedSpending("challenge");
    gotoPage(page("pagesIDHome"));
    return true;
}

/** The league points of the last place to take in the league to stay in. */
function readStayLimit(tier: number, target: number): number {
    const bracketSize = countLeagueRows();
    const cutoff = leaguePromotionCutoff(bracketSize);
    const rank = chooseStayRank(readOwnPlace(), bracketSize);
    const limit = readPointsAtPlace(rank);
    logHHAuto(`Current league is target (${tier}/${target}), needs to stay. Promotion cutoff (higher of 15%/top20): ${cutoff}, max rank : ${rank}. Score should not be higher than : ${limit}`);
    return limit;
}

function fightAtOnce(opponentId: number | string, count: number): void {
    const hero = getHero();
    sendFights(opponentId, count, (data) => {
        showLeaderboardAddress();
        closeRewardPopupIfAny();
        // Through safeReload, so that a request of the game in flight can
        // settle before the page goes (#1598).
        safeReload();
        hero.updates(data.hero_changes);
    }, () => {
        // The timer set before the fight would ask again within seconds.
        logHHAuto("The fights did not take place, waiting before the next try.");
        blockPlannedSpending("challenge");
        waitHalfAnHour();
        showLeaderboardAddress();
        safeReload();
    });
}

/** maxStay is the score not to reach with several fights, -1 without a limit. */
function fight(opponents: LeagueOpponent[], score: number, maxStay: number): void {
    logHHAuto(opponents.length + ' valid targets!');
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");

    const opponent = opponents[0];
    const data = readPageOpponents()?.find(entry => String(entry.player.id_fighter) === String(opponent.opponent_id));
    if (debugEnabled.read() && data) logHHAuto("opponentDataFromList ", JSON.stringify(data));
    if (!data) logHHAuto(`ERROR opponent ${opponent.opponent_id} not found in JS list`);
    logHHAuto(`Going to fight ${opponent.nickname} (${opponent.opponent_id}) with power ${opponent.power}. Can fight: ${data?.can_fight}`);
    if (debugEnabled.read()) logHHAuto(JSON.stringify(opponent));
    showPreBattleAddress(opponent.opponent_id);

    const energy = readEnergy("challenge");
    const available = countAvailableFights(data);
    const count = countFights({
        available, energy, threshold: threshold.read(), score, maxPointsPerFight: maxPointsPerFight.read(), maxStay,
    });
    if (count === 1 && available > 1 && energy >= available + threshold.read()) {
        logHHAuto(`Can't do ${available} fights in league as could go above stay`);
    }
    logHHAuto(`Going to fight ${count} times (Number fights available from opponent:${available})`);

    // Ended here and not only at the next look: after the last point that comes
    // when the next one is there, and the run would go on with it.
    if (runThreshold.read() > 0) isRunOngoing.write(energy - count > threshold.read());

    // The timer is set before the fight: it survives the reload after several
    // fights and the status panel never reads "No timer". With energy left the
    // next opponent follows after 2 to 5 s, so a run empties the energy in one
    // go instead of waiting for the next point.
    if (energy - count > 0) setTimer("nextLeaguesTime", randomInterval(2, 5));
    else waitForEnergy("nextLeaguesTime", "challenge");

    if (count <= 1) {
        gotoPage(page("pagesIDLeagueBattle"), { number_of_battles: 1, id_opponent: opponent.opponent_id });
    } else {
        fightAtOnce(opponent.opponent_id, count);
    }
}

function fightOnLeaderboard(): void {
    logHHAuto("On leaderboard page.");
    if (leagueCollectEnabled.read()) collectReward();

    logHHAuto('parsing enemies');
    const opponents = readOpponents();
    if (opponents.length === 0) {
        waitWithoutOpponent();
        return;
    }

    const pageTier = readLeagueTier();
    if (pageTier === undefined) kickAutoLoop(autoLoopIntervalMs.read());
    const tier = Number(pageTier);
    if (isNaN(tier)) {
        logHHAuto("Could not get current Rank, stopping League.");
        blockPlannedSpending("challenge");
        waitHalfAnHour();
        return;
    }

    const score = readOwnPoints();
    const target = targetLeagueIndex.read() + 1;
    if (target < tier && isStoppedAboveTarget(tier, target, score)) return;

    let maxStay = -1;
    if (target === tier && target < countLeagues()) {
        maxStay = readStayLimit(tier, target);
        // With "Allow win" the limit still counts for the number of fights.
        if (score + maxPointsPerFight.read() >= maxStay && !winCurrentAllowed.read()) {
            logHHAuto("Can't do league as could go above stay, setting timer to 30 mins");
            waitHalfAnHour();
            blockPlannedSpending("challenge");
            gotoPage(page("pagesIDHome"));
            return;
        }
    }
    fight(opponents, score, maxStay);
}

function takeFightStep(): void {
    try {
        const currentPage = getPage();
        // The battle page belongs to handleGenericBattle.
        if (currentPage === page("pagesIDLeagueBattle")) return;
        if (currentPage === page("pagesIDLeaderboard")) {
            fightOnLeaderboard();
        } else {
            logHHAuto("Switching to leagues screen.");
            gotoPage(page("pagesIDLeaderboard"));
        }
    } catch (err) {
        const errName = err instanceof Error ? err.name : 'Error';
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`Error do League: ${errName}, ${message}`);
        waitHalfAnHour();
        gotoPage(page("pagesIDHome"));
    }
}

export function fightOrWait(context: AutoLoopContext): BlockResult {
    const secondsToEnd = readSecondsToLeagueEnd();
    if (secondsToEnd > 0 && secondsToEnd <= 60 * 60) logHHAuto("Last League hour");

    const conditions = readFightConditions();
    if (isFightDue(conditions)) {
        takeFightStep();
        // Every stop sets the timer. Without one the session goes on, and the
        // block keeps its slot so that no other one navigates in between
        // (#1796). Not on the battle page: nothing sets a timer there, and the
        // block that handles the result would never get its turn.
        return checkTimer("nextLeaguesTime") && context.currentPage !== page("pagesIDLeagueBattle")
            ? "keepSlot" : false;
    }
    // The player has spent the points. A missing booster only interrupts a run.
    if (conditions.isRunOngoing && conditions.energy <= conditions.threshold) isRunOngoing.write(false);
    if (conditions.isTimerExpired && isFightDue({ ...conditions, isBoosterMissing: false })) {
        logHHAuto('Time for league but no booster equipped');
    }
    waitForEnergy("nextLeaguesTime", "challenge");
    return false;
}

export function returnToLeague(): void {
    if (!leagueEnabled.read()) return;
    logHHAuto("Reloading after league fight.");
    gotoPage(page("pagesIDLeaderboard"), {}, randomInterval(4000, 5000));
}
