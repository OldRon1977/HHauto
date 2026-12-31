// target.ts -- which troll to fight. The order of the reasons is in README.md.

import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { checkTimer, setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import type { StoredEventGirl } from "../../game/EventGirl";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { clearEventData } from "../../mechanics/eventCleanup";
import { mythicEventEnabled, plusEventEnabled, readEventGirl, readMythicEventGirl } from "../../mechanics/eventGirls";
import { isEventActive } from "../../mechanics/eventRegistry";
import {
    chooseRaid, chooseStarRaid, forgetRaidChoice, isLoveRaidEnabled, readStarRaids, readTrollRaids, readWantedStars,
} from "../../mechanics/loveRaids";
import { isQuestBattleWanted, questRequirement } from "../../mechanics/questNeeds";
import {
    findLastTroll, getTrollName, isSideTroll, isTrollAvailable, readTrollAnswer, trollBattleEnabled,
} from "../../mechanics/trolls";
import { countGirlsLeft } from "./read";
import { FIRST_WITH_GIRLS, girlsLeftByTroll, LAST_WITH_GIRLS, selectedTroll } from "./state";

export const NO_TROLL = 0;
/** What the choice depends on is being fetched: fight nothing, not even another troll. */
export const UNDECIDED = -1;

/** Runs after the waifu page had no usable list; until it ends no other page goes back there for it. */
const NO_LIST_TIMER = "nextTrollWaifuListAttempt";
const NO_LIST_SECONDS = 600;

interface Choice {
    /** The last troll the player has opened, 0 in world 1. */
    lastTroll: number;
    isPreview: boolean;
    log: typeof logHHAuto;
}

/** Whether the player wants the first or last troll with girls left, and none without. */
export function isTrollWithGirlsWanted(): boolean {
    return [FIRST_WITH_GIRLS, LAST_WITH_GIRLS].includes(selectedTroll.read());
}

/**
 * The troll to fight, NO_TROLL or UNDECIDED. It may leave for the page with the
 * girl list; a preview does not, logs nothing and stores nothing.
 */
export function chooseTroll({ isPreview = false } = {}): number {
    const log = isPreview ? () => {} : logHHAuto;
    const lastTroll = findLastTroll(!isPreview);
    let troll = chooseWantedTroll({ lastTroll, isPreview, log });
    if (troll === undefined) return isPreview ? NO_TROLL : UNDECIDED;

    // A reason of its own: the quest needs the battle with troll battles off, too.
    if (isQuestBattleWanted.read()) {
        troll = lastTroll;
        log("Last troll fight for quest item: " + troll);
        if (!isPreview) questRequirement.write("none");
    }

    // Asked here for every reason: an event, a raid and the player can all name
    // a troll that is not open.
    if (troll > 0 && !isTrollAvailable(troll, lastTroll)) {
        if (isSideTroll(troll)) {
            if (readTrollAnswer(troll) === undefined) return UNDECIDED;
            log(`Troll ${troll} (${getTrollName(troll)}) is not open yet.`);
        } else {
            log(`Troll ${troll} (${getTrollName(troll)}) not unlocked (last available: ${lastTroll}), resetting raid selector to "Choose a girl".`);
            if (!isPreview) forgetRaidChoice();
        }
        troll = NO_TROLL;
    }

    if (troll <= 0) {
        if (!trollBattleEnabled.read() || isTrollWithGirlsWanted()) {
            log("No valid troll target found, skipping.");
            return NO_TROLL;
        }
        // Not troll 1 instead: in world 1 the game answers "Troll not available
        // yet!" on a page the script does not start on, and stays there.
        if (lastTroll <= 0) {
            log("No troll unlocked in this world yet, skipping.");
            return NO_TROLL;
        }
        troll = lastTroll;
        log(`Error: wrong troll target found. Backup to ${troll}`);
    }

    if (troll > 0 && !isKnownTroll(troll)) {
        log(`Error: New troll implemented '${troll}' (List to be updated) or wrong troll target found`);
        return trollBattleEnabled.read() ? 1 : NO_TROLL;
    }
    return troll;
}

/** By the first reason there is, open or not; undefined while the girl list is missing. */
function chooseWantedTroll(choice: Choice): number | undefined {
    const { lastTroll, isPreview, log } = choice;
    const eventGirl = readEventGirl();
    const mythicGirl = readMythicEventGirl();
    const raids = isLoveRaidEnabled() ? readTrollRaids() : [];
    if (debugEnabled.read()) {
        log("eventGirl", eventGirl);
        log("eventMythicGirl", mythicGirl);
        log("loveRaids", raids);
    }

    if (mythicEventEnabled.read() && !checkTimer("eventMythicGoing") && mythicGirl.girl_id && mythicGirl.is_mythic
        && isEventGoing(mythicGirl, choice)) {
        log("Mythic Event troll fight");
        return mythicGirl.troll_id!;
    }
    if (readStarRaids().length > 0) {
        log("Raid Stars troll fight (selection " + readWantedStars() + ")");
        return chooseStarRaid(!isPreview)?.trollId ?? NO_TROLL;
    }
    if (plusEventEnabled.read() && !checkTimer("eventGoing") && eventGirl.girl_id && !eventGirl.is_mythic
        && isEventGoing(eventGirl, choice)) {
        log("Event troll fight");
        return eventGirl.troll_id!;
    }

    const isBattleOn = trollBattleEnabled.read();
    if (isBattleOn && isTrollWithGirlsWanted()) {
        const troll = chooseTrollWithGirls(choice);
        if (troll === undefined || troll > 0 || raids.length === 0) return troll;
        log("No troll with girls, checking love raids as fallback.");
        const raid = chooseRaid(!isPreview);
        if (raid) log(`Love raid fallback: fighting troll ${raid.trollId} for raid girl ${raid.id_girl}.`);
        return raid?.trollId ?? NO_TROLL;
    }
    const raid = raids.length > 0 ? chooseRaid(!isPreview) : undefined;
    if (raid) return raid.trollId;
    if (!isBattleOn) return NO_TROLL;

    const selected = selectedTroll.read();
    if (selected > 0 && selected < FIRST_WITH_GIRLS) {
        log("Custom troll fight.");
        return selected;
    }
    log("Last troll fight: " + lastTroll);
    return lastTroll;
}

/** Forgets the girl of an event that is over; the next reason counts then. */
function isEventGoing(girl: StoredEventGirl, { isPreview, log }: Choice): boolean {
    if (isEventActive(girl.event_id)) return true;
    if (!isPreview) clearEventData(girl.event_id);
    log("Event troll completed, clear event and get new troll ID");
    return false;
}

/** undefined when neither the page nor the storage has the counts. */
function chooseTrollWithGirls({ lastTroll, isPreview, log }: Choice): number | undefined {
    // Counted anew whenever the page has a list: a girl won since would
    // otherwise keep her troll chosen, and the love raids waiting (#1780).
    const counted = countGirlsLeft();
    if (counted.length > 0 && !isPreview) girlsLeftByTroll.write(counted);
    const girlsLeft = counted.length > 0 ? counted : girlsLeftByTroll.read() ?? [];
    if (girlsLeft.length === 0) return fetchGirlList({ isPreview, log });

    const isWanted = (left: number | null, index: number) =>
        left !== null && left > 0 && isTrollAvailable(index + 1, lastTroll);
    const index = selectedTroll.read() === FIRST_WITH_GIRLS
        ? girlsLeft.findIndex(isWanted)
        : girlsLeft.findLastIndex(isWanted);
    if (index === -1) log(`No available troll has girls (last available: ${lastTroll}), no valid troll target.`);
    return index + 1;
}

/** Goes to the waifu page for the list; NO_TROLL when that page has just had none. */
function fetchGirlList({ isPreview, log }: Pick<Choice, "isPreview" | "log">): number | undefined {
    const waifuPage = ConfigHelper.getHHScriptVars("pagesIDWaifu");
    if (getPage() === waifuPage) {
        // Going there again would only reload it, every four seconds. The timer
        // holds the way back from the home page: without it the script went back
        // and forth every 14 seconds.
        log("The waifu page gave no usable girl list either; no troll target for now.");
        if (!isPreview) setTimer(NO_LIST_TIMER, NO_LIST_SECONDS);
        return NO_TROLL;
    }
    if (!checkTimer(NO_LIST_TIMER)) {
        log("The waifu page gave no usable girl list a moment ago; not going back before its timer runs out.");
        return NO_TROLL;
    }
    log("Need girls list, going to Waifu page to get them");
    if (!isPreview) {
        autoLoopEnabled.write(false);
        gotoPage(waifuPage);
    }
    return undefined;
}

function isKnownTroll(trollId: number): boolean {
    return Object.hasOwn(ConfigHelper.getHHScriptVars("trollzList"), trollId) || isSideTroll(trollId);
}
