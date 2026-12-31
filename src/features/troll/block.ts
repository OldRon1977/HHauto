// block.ts -- when the block of the troll fights starts, what a step of it does,
// and what it stores while there is no fight. The rules are in README.md.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import type { StoredEventGirl } from "../../game/EventGirl";
import { getHHVars } from "../../game/gameVars";
import { readEnergy } from "../../game/HeroHelper";
import type { TrollRaid } from "../../game/LoveRaid";
import { mythicEventEnabled, plusEventEnabled, readEventGirl, readMythicEventGirl } from "../../mechanics/eventGirls";
import { chooseEventFightPurchase, chooseRaidFightPurchase } from "../../mechanics/fightPurchase";
import { chooseRaid, chooseStarRaid, isAnyLoveRaidEnabled, isLoveRaidEnabled } from "../../mechanics/loveRaids";
import { readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import { isQuestBattleWanted, questEnabled, questRequirement } from "../../mechanics/questNeeds";
import { trollBattleEnabled } from "../../mechanics/trolls";
import { isFightDue, isOnlyEnergyMissing } from "./decide";
import type { FightConditions, WantedGirl } from "./decide";
import { takeFightStep } from "./fight";
import {
    fightRunThreshold, fightThreshold, isRunOngoing, isWaitingForEnergy, missingEnergy, raidIgnoresThreshold,
} from "./state";

/** As long as the block pauses between two runs, so that a fight is never late. */
export const RECHECK_MS = 4_000;
let idleUntilMs = 0;

/** The girls that are stored, wanted or not. */
interface Girls {
    mythicGirl: StoredEventGirl;
    eventGirl: StoredEventGirl;
    starRaid: TrollRaid | undefined;
    raid: TrollRaid | undefined;
}

/** Whether there can be a reason to fight at all. */
function isActivated(): boolean {
    return ConfigHelper.getHHScriptVars("isEnabledTrollBattle", false)
        && Number(getHHVars("Hero.infos.questing.id_world")) > 0
        && (trollBattleEnabled.read() || isQuestBattleWanted.read() === true || mythicEventEnabled.read()
            || plusEventEnabled.read() || isAnyLoveRaidEnabled());
}

/**
 * Whether there is a fight to do. While there is none this stores what the
 * others have to know: a block that starts only to find that out fills the log,
 * 9,000 times in twelve hours.
 */
export function isFightReady(): boolean {
    if (!isActivated()) {
        // Nobody else takes the mark back, and no event is visited while it is set.
        if (isWaitingForEnergy.read()) isWaitingForEnergy.write(false);
        return false;
    }
    if (nowMs() < idleUntilMs) return false;
    const girls = readGirls();
    const conditions = readConditions(girls);
    if (isFightDue(conditions)) return true;
    rest(conditions, girls);
    idleUntilMs = nowMs() + RECHECK_MS;
    return false;
}

/** Asks again: the block goes on from step to step without isFightReady. */
export async function fightOrRest(): Promise<boolean> {
    const girls = readGirls();
    const conditions = readConditions(girls);
    if (!isFightDue(conditions)) {
        rest(conditions, girls);
        return false;
    }

    const { threshold, runThreshold } = conditions;
    logHHAuto("Troll:", { threshold, runThreshold, TrollHumanLikeRun: conditions.isRunOngoing });
    isWaitingForEnergy.write(false);
    missingEnergy.write(0);
    if (trollBattleEnabled.read() && questEnabled.read() && questRequirement.read().startsWith("P")) {
        logHHAuto("AutoBattle disabled for power collection for AutoQuest.");
        findById("autoTrollBattle").prop("checked", false);
        trollBattleEnabled.write(false);
        return false;
    }
    return takeFightStep();
}

function readGirls(): Girls {
    return {
        mythicGirl: readMythicEventGirl(),
        eventGirl: readEventGirl(),
        starRaid: chooseStarRaid(),
        raid: isLoveRaidEnabled() ? chooseRaid() : undefined,
    };
}

function readConditions(girls: Girls): FightConditions {
    return {
        energy: readEnergy("fight"),
        threshold: fightThreshold.read(),
        runThreshold: fightRunThreshold.read(),
        isRunOngoing: isRunOngoing.read() === true,
        missingEnergy: missingEnergy.read(),
        isBattleOn: trollBattleEnabled.read(),
        isQuestBattleWanted: isQuestBattleWanted.read() === true,
        plannedSpending: readPlannedSpending("fight"),
        girls: findWantedGirls(girls),
    };
}

function findWantedGirls({ mythicGirl, eventGirl, starRaid, raid }: Girls): WantedGirl[] {
    const wanted: WantedGirl[] = [];
    if (mythicEventEnabled.read() && mythicGirl.girl_id && mythicGirl.is_mythic) {
        wanted.push({ mayUseKeptEnergy: true, canBuyFights: canBuyForEvent(mythicGirl) });
    }
    if (plusEventEnabled.read() && eventGirl.girl_id && !eventGirl.is_mythic) {
        wanted.push({ mayUseKeptEnergy: false, canBuyFights: canBuyForEvent(eventGirl) });
    }
    for (const candidate of [starRaid, raid]) {
        if (!candidate?.id_girl) continue;
        wanted.push({
            mayUseKeptEnergy: raidIgnoresThreshold.read(),
            canBuyFights: chooseRaidFightPurchase(candidate, false) !== undefined,
        });
    }
    return wanted;
}

const canBuyForEvent = (girl: StoredEventGirl) => chooseEventFightPurchase(girl, false) !== undefined;

/** Writes only what changes, because it runs again and again. */
function rest(conditions: FightConditions, girls: Girls): void {
    const isWaiting = isOnlyEnergyMissing(conditions);
    if (isWaitingForEnergy.read() !== isWaiting) {
        isWaitingForEnergy.write(isWaiting);
        if (isWaiting) {
            logHHAuto("Troll fight pending: waiting for energy refill.");
            logRefusedPurchases(girls);
        }
    }
    if (isRunOngoing.read()) isRunOngoing.write(false);
}

/** Asking for the purchase says in the log why there is none. */
function logRefusedPurchases({ mythicGirl, eventGirl, starRaid, raid }: Girls): void {
    for (const girl of [mythicGirl, eventGirl]) {
        if (girl.girl_id) chooseEventFightPurchase(girl);
    }
    if (starRaid?.id_girl) chooseRaidFightPurchase(starRaid);
    if (raid?.id_girl && raid.id_girl !== starRaid?.id_girl) chooseRaidFightPurchase(raid);
}
