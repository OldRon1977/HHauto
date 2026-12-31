// act.ts -- the way to a champion and the fight, the timer, buying a ticket.

import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { afterRandomPause } from "../../core/randomPause";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { acquirePostMutex } from "../../game/ajaxTracker";
import { buyTicketWithEnergy, findFightButton, readChampionId, readImpression, readTickets } from "../../game/championPage";
import { ConfigHelper } from "../../game/ConfigHelper";
import { readEnergy, readLoadedHero } from "../../game/HeroHelper";
import { getPage } from "../../game/PageHelper";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import { buildTeamBeforeFight } from "../../mechanics/championTeam";
import { setChampionTimer, waitForTickets } from "../../mechanics/championTimers";
import { visitEvent } from "../../mechanics/eventVisit";
import { clickAndSettle } from "../../mechanics/settledClick";
import { calculateWaitRange, canFight, decideNextChampionTime } from "./decide";
import type { Champion } from "./decide";
import { readChampions } from "./read";
import { forceStartEnabled, ticketPurchaseEnabled } from "./state";

function setTimerFrom(champions: Champion[]): void {
    const rests = decideNextChampionTime(champions, forceStartEnabled.read());
    logHHAuto(`minTimeEnded: ${rests.minTimeEnded}, minTime:${rests.minTime}`);
    setChampionTimer(randomInterval(...calculateWaitRange(rests)));
}

let isTimerSetByPage = false;

/** Sets the timer from the map, once per page load. From then on the block does not set it on this page either. */
export function setTimerOnce(): void {
    if (isTimerSetByPage) return;
    isTimerSetByPage = true;
    setTimerFrom(readChampions());
}

function logChampion(champion: Champion, isForceStart: boolean): void {
    logHHAuto(`Champion ${champion.id} [${champion.impression}]`
        + (champion.started ? " Started;" : " Not started;")
        + (isForceStart ? " Force start;" : " Not force start;")
        + (champion.timer > 0 ? " on timer;" : " not on timer;")
        + (champion.inFilter ? " Included in filter;" : " Excluded from filter;")
        + (champion.eventGirl === "available" ? " Forced for event" : " Not event forced"));
}

/** Returns whether the script is busy: it is on its way to a champion or to an event. */
function chooseOnMap(): boolean {
    logHHAuto("on champion map");
    const champions = readChampions();
    const isForceStart = forceStartEnabled.read();

    for (const champion of champions) {
        if (champion.eventGirl === "gone") {
            logHHAuto(`Seems Girl is no more available at Champion ${champion.id}. Going to event page.`);
            void visitEvent(champion.eventId);
            return true;
        }
        logChampion(champion, isForceStart);
        if (canFight(champion, isForceStart)) {
            logHHAuto("Let's do him!");
            gotoPage(`/champions/${champion.id}`);
            return true;
        }
    }

    logHHAuto("No good candidate");
    if (!isTimerSetByPage) setTimerFrom(champions);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
    return false;
}

/** Returns whether the script is busy; without a ticket it is not. */
async function fight(getText: GetText, getTooltip: GetText): Promise<boolean> {
    const championId = readChampionId();
    logHHAuto(`on champion ${championId} page`);
    if (findFightButton().length === 0) {
        logHHAuto("Something is wrong!");
        gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
        return true;
    }

    const impression = readImpression();
    const tickets = readTickets();
    logHHAuto(`T:${tickets} E:${readEnergy("quest")} ${ticketPurchaseEnabled.read()} Imp:${impression}`);
    if (tickets === 0) {
        logHHAuto("No tickets!");
        waitForTickets("champion");
        return false;
    }

    // In the middle of a stage the team stays.
    if (Number(impression) === 0 && await buildTeamBeforeFight(`champ_${championId}`, getText, getTooltip)) return true;
    if (!acquirePostMutex("champion:useTicket")) {
        logHHAuto("Champion: another POST in flight, deferring ticket use");
        return true;
    }
    logHHAuto("Using ticket");
    await clickAndSettle(findFightButton(), "Champion: ticket");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDChampionsMap"));
    return true;
}

/** One step per page: to the map, to a champion, the fight. Returns whether the script is busy. */
export async function takeStep(getText: GetText, getTooltip: GetText): Promise<boolean> {
    const page = getPage();
    if (page === ConfigHelper.getHHScriptVars("pagesIDChampionsPage")) return fight(getText, getTooltip);
    if (page === ConfigHelper.getHHScriptVars("pagesIDChampionsMap")) return chooseOnMap();
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDChampionsMap"));
    return true;
}

/** Throws without a hero, before anything is changed. */
export function buyTicket(): boolean {
    // Not getHero(): that one also restarts the loop when the hero is missing.
    const hero = readLoadedHero();
    if (!hero) throw new Error("Hero unavailable");
    // Off before the pause, not only with the reload: a tick during the pause
    // would buy a second ticket.
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
    afterRandomPause(() => {
        logHHAuto("Buying ticket with energy");
        buyTicketWithEnergy(hero, () => { safeReload(); });
    }, 800, 1600);
    return true;
}
