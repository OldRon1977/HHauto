// block.ts -- when the block of the quests starts, and what a run of it does.
// The rules are in README.md.

import { nowMs } from "../../core/clock";
import type { FeatureBlock } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { checkTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { HeroHelper, readEnergy } from "../../game/HeroHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { SIDE_QUESTS_PAGE } from "../../game/questPage";
import { blockPlannedSpending, isSpendingBlocked, readPlannedSpending } from "../../mechanics/paranoiaSpendings";
import {
    isAnyQuestEnabled, isQuestBattleWanted, questEnabled, questRequirement, questThreshold, sideQuestsEnabled,
} from "../../mechanics/questNeeds";
import { trollBattleEnabled } from "../../mechanics/trolls";
import { NO_MONEY_TIMER, takeQuestStep } from "./act";
import { chooseQuestAction, PLAYER_STEPS } from "./decide";
import type { QuestAction } from "./decide";
import { isMainQuestDue, isSideQuestDue } from "./pause";

type TakeFightStep = () => Promise<boolean>;

/** As long as the block pauses between two runs, so that a step is never late. */
const RECHECK_MS = 2_000;
let idleUntilMs = 0;

/** @param takeFightStep Fights the battle a step demands while the troll battles are off. */
export function createBlock(takeFightStep: TakeFightStep): FeatureBlock {
    return {
        id: "handleQuest",
        minIntervalMs: RECHECK_MS,
        name: "Time to play the quests.",
        action: "quest",
        requiresCompetition: true,
        isReady: isQuestReady,
        execute: (context) => playQuest(context, takeFightStep),
    };
}

const isOnQuestPage = ({ currentPage }: AutoLoopContext) =>
    currentPage === ConfigHelper.getHHScriptVars("pagesIDQuest") || currentPage === SIDE_QUESTS_PAGE;

/**
 * Whether there is something to do. A block that starts only to find out that
 * the quest waits fills the log, 5,411 times in 4.7 hours. On the quest page it
 * always starts: the run leaves the page.
 */
function isQuestReady(context: AutoLoopContext): boolean {
    if (ConfigHelper.getHHScriptVars("isEnabledQuest", false) !== true || !isAnyQuestEnabled()) return false;
    if (nowMs() < idleUntilMs) return false;
    if (isOnQuestPage(context)) return true;
    const action = chooseAction(context);
    if (action !== "wait" && action !== "waitForOthers" && action !== "leaveBattleToTrolls") return true;
    if (action === "waitForOthers") letRestStart();
    idleUntilMs = nowMs() + RECHECK_MS;
    return false;
}

function chooseAction({ currentPower }: AutoLoopContext): QuestAction {
    const need = questRequirement.read();
    return chooseQuestAction(need, {
        energy: readEnergy("quest"),
        threshold: questThreshold.read(),
        plannedSpending: readPlannedSpending("quest"),
        money: HeroHelper.getMoney(),
        isMoneyTrusted: checkTimer(NO_MONEY_TIMER),
        fightEnergy: currentPower,
        // Asking can end a pause, so only when the answer counts.
        isQuestDue: need === "none" && (isMainQuestDue() || isSideQuestDue()),
        hasTrolls: Boolean(ConfigHelper.getHHScriptVars("isEnabledTrollBattle", false)),
        isBattleMarked: isQuestBattleWanted.read() === true,
        isTrollBattleOn: trollBattleEnabled.read(),
    });
}

async function playQuest(context: AutoLoopContext, takeFightStep: TakeFightStep): Promise<boolean> {
    const need = questRequirement.read();
    switch (chooseAction(context)) {
        case "takeStep":
            if (need !== "none") {
                logHHAuto(`Continuing quest, it has what it needed: ${need}.`);
                questRequirement.write("none");
            }
            return takeQuestStep() || leaveQuestPage(context);
        case "wait":
            return leaveQuestPage(context);
        case "waitForOthers":
            letRestStart();
            return leaveQuestPage(context);
        case "prepareBattle":
            return prepareBattle(takeFightStep);
        case "leaveBattleToTrolls":
            return false;
        case "askPlayer":
            letRestStart();
            switchQuestsOff(PLAYER_STEPS.get(need));
            questRequirement.write("none");
            return false;
        case "dropNeed":
            letRestStart();
            logHHAuto(`Invalid quest requirement, dropping it: ${need}`);
            questRequirement.write("none");
            return leaveQuestPage(context);
        case "reportNeed":
            letRestStart();
            logHHAuto(`Invalid quest requirement: ${need}`);
            return false;
    }
}

/** The rest does not wait for quest energy that cannot be spent. */
function letRestStart(): void {
    if (isSpendingBlocked("quest")) return;
    blockPlannedSpending("quest");
    logHHAuto(`Quest waiting: ${questRequirement.read()}`);
}

/** On the quest page the other blocks, the salary for one, would never get their turn. */
function leaveQuestPage(context: AutoLoopContext): boolean {
    if (!isOnQuestPage(context)) return false;
    logHHAuto("Nothing to do on the quest page, returning home.");
    return gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

/** The mark is taken off on the battle page, once the fight is over. */
async function prepareBattle(takeFightStep: TakeFightStep): Promise<boolean> {
    if (isQuestBattleWanted.read() !== true) {
        logHHAuto("Quest requires a battle, saving one for it.");
        isQuestBattleWanted.write(true);
    }
    return trollBattleEnabled.read() ? false : takeFightStep();
}

function switchQuestsOff(reason: string | undefined): void {
    for (const [checkboxId, setting] of [["autoQuest", questEnabled], ["autoSideQuest", sideQuestsEnabled]] as const) {
        if (!setting.read()) continue;
        logHHAuto(`${checkboxId} disabled: ${reason}. Please go on by hand on the quest page.`);
        findById(checkboxId).prop("checked", false);
        setting.write(false);
    }
}
