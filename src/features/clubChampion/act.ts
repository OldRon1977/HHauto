// act.ts -- the way to the club champion and the fight, the timer.

import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { toHHMMSS } from "../../core/timers/duration";
import { getSecondsLeft, setTimer } from "../../core/timers/timers";
import { AJAX_IDLE_SETTLE_MS, AJAX_IDLE_TIMEOUT_MS, waitForAjaxIdle } from "../../game/ajaxTracker";
import {
    findFightButton, hasRestNotice, isFightActive, readFightParticipants, readRestTimeLeft, readTickets,
} from "../../game/championPage";
import {
    findChampionsTab, findPlayerRows, hasGirlReward, isClubChampionTabOpen, readChampionRestTimeLeft,
    readTeamRestTimeLeft, readTicketsUsed,
} from "../../game/clubPage";
import { ConfigHelper } from "../../game/ConfigHelper";
import { HeroHelper, readEnergy } from "../../game/HeroHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { convertTimeToInt } from "../../game/timerText";
import { buildTeamBeforeFight } from "../../mechanics/championTeam";
import {
    clubChampionEnabled, isClubTicketLimitReached, setClubChampionTimer, waitForTickets,
} from "../../mechanics/championTimers";
import { decideNextClubChampionTime } from "./decide";
import { forceStartEnabled, ticketLimit } from "./state";

/** The seconds until the team or the champion has rested; -1 when the club page shows no countdown. */
function readSecondsToNextFight(): number {
    let seconds = -1;
    const teamRest = readTeamRestTimeLeft();
    const championRest = readChampionRestTimeLeft();
    if (teamRest !== undefined) {
        seconds = Number(convertTimeToInt(teamRest));
        logHHAuto("Team is resting for : " + toHHMMSS(seconds));
    } else if (championRest !== undefined) {
        seconds = Number(convertTimeToInt(championRest));
        logHHAuto("Champion is resting for : " + toHHMMSS(seconds));
        if (hasGirlReward()) {
            seconds = randomInterval(30 * 60, 35 * 60);
            logHHAuto("Champion has girl reward");
        }
    } else {
        logHHAuto("No timer found");
    }
    logHHAuto("on clubs, next timer:" + seconds);
    return seconds;
}

function setTimerFromClubPage(secsToNextTimer: number): void {
    const decision = decideNextClubChampionTime({ secsToNextTimer, autoClubForceStart: forceStartEnabled.read() });
    setClubChampionTimer(randomInterval(decision.minTime, decision.maxTime));
}

/** Returns whether the script is busy: it is on its way to the battle page. */
async function checkClubPage(): Promise<boolean> {
    isClubTicketLimitReached.clear();
    logHHAuto("on clubs");
    if (!isClubChampionTabOpen()) {
        logHHAuto("Click champions tab");
        findChampionsTab().trigger("click");
        // The tab fetches its content: on another tab the containers read below
        // are absent, not merely hidden.
        const isTabIdle = await waitForAjaxIdle(AJAX_IDLE_TIMEOUT_MS, AJAX_IDLE_SETTLE_MS);
        if (!isTabIdle) {
            logHHAuto("Club champion: champions tab still loading after " + AJAX_IDLE_TIMEOUT_MS + "ms, reading it anyway");
        }
    }

    const hasStarted = findPlayerRows().length === 1;
    const secsToNextTimer = readSecondsToNextFight();

    if ((hasStarted || forceStartEnabled.read()) && secsToNextTimer === -1) {
        if (ticketLimit.read() > readTicketsUsed()) {
            logHHAuto("Let's do him!");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDClubChampion"));
            return true;
        }
        logHHAuto("Max tickets to use on Club Champ reached.");
        isClubTicketLimitReached.write(true);
        // Not setClubChampionTimer: this wait is not aligned with the champions.
        setTimer("nextClubChampionTime", randomInterval(4 * 60 * 60, 5 * 60 * 60));
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        return false;
    }
    setTimerFromClubPage(secsToNextTimer);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
    return false;
}

function waitWithoutFightButton(): void {
    if (hasRestNotice()) {
        logHHAuto("Girls are resting");
        const timeLeft = readRestTimeLeft();
        const restTime = timeLeft.length > 0 ? Number(convertTimeToInt(timeLeft)) : 0;
        setClubChampionTimer(randomInterval(restTime + 10, restTime + 2 * 60));
    } else {
        logHHAuto("Something is wrong!");
        setClubChampionTimer(randomInterval(15 * 60, 17 * 60));
    }
}

/** Returns whether the script is busy; without a ticket it is not. */
async function fight(getText: GetText, getTooltip: GetText): Promise<boolean> {
    logHHAuto("on club_champion page");
    if (findFightButton().length === 0) {
        waitWithoutFightButton();
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        return true;
    }

    const isActive = isFightActive();
    const playerId = HeroHelper.getPlayerId();
    const player = readFightParticipants().find((participant) => String(participant.id_member) === String(playerId));
    const hasPlayerStarted = isActive && player !== undefined && player.challenge_count > 0;

    const tickets = readTickets();
    logHHAuto(`T:${tickets} E:${readEnergy("quest")} Player challenge :${player?.challenge_count || 0}`);
    if (tickets === 0) {
        logHHAuto("No tickets!");
        waitForTickets("clubChampion");
        return false;
    }

    if (!hasPlayerStarted && await buildTeamBeforeFight("club", getText, getTooltip)) return true;
    logHHAuto("Using ticket");
    // Without the mutex and without waiting for the answer.
    findFightButton().trigger("click");
    setClubChampionTimer(randomInterval(15 * 60, 17 * 60));
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDClub"));
    return true;
}

/** One step per page: to the club, to the champion, the fight. Returns whether the script is busy. */
export async function takeStep(getText: GetText, getTooltip: GetText): Promise<boolean> {
    const page = getPage();
    if (page === ConfigHelper.getHHScriptVars("pagesIDClubChampion")) return fight(getText, getTooltip);
    if (page === ConfigHelper.getHHScriptVars("pagesIDClub")) return checkClubPage();
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDClub"));
    return true;
}

let isTimerChecked = false;

/**
 * On the battle page, once per page load: when the champion can be fought, the
 * next look comes within a minute. The first call uses up that one time, also
 * when it changes nothing.
 */
export function shortenTimerOnce(): void {
    if (isTimerChecked) return;
    isTimerChecked = true;
    if (findFightButton().length === 0 || hasRestNotice() || !clubChampionEnabled.read()) return;
    if (getSecondsLeft("nextClubChampionTime") > 60) {
        logHHAuto("Club champion seems available, reduce next timer to 30-60s.");
        setClubChampionTimer(randomInterval(30, 60));
    }
}
