// read.ts -- the missions the page shows and their rewards.
//
// Nothing is written into the game's data here.

import { logHHAuto } from "../../core/log/log";
import {
    findMissions,
    findRewardSlots,
    isProgressBarHidden,
    readMissionData,
    readRewardItemData,
} from "../../game/missionsPage";
import type { MissionData } from "../../game/missionsPage";
import type { MissionReward, StartableMission } from "./decide";

export interface MissionsOnPage {
    startable: StartableMission[];
    running: MissionData | undefined;
    /** The page shows a mission as ended whose data still has time left. */
    hasEndedOnPage: boolean;
    /** A mission could not be read; startable and running hold those before it. */
    isIncomplete: boolean;
}

export function readRewards(mission: HTMLElement): MissionReward[] {
    const rewards: MissionReward[] = [];
    try {
        $.each(findRewardSlots(mission), (_index, slot) => {
            const reward: MissionReward = { classList: slot.classList, type: "item" };
            if (reward.classList.contains("slot_xp")) reward.type = "xp";
            else if (reward.classList.contains("slot_soft_currency")) reward.type = "money";
            else if (reward.classList.contains("slot_hard_currency")) reward.type = "koban";

            if (reward.type === "item") {
                try {
                    reward.data = readRewardItemData(slot);
                }
                catch (e) {
                    logHHAuto("Catched error : Couldn't parse item reward slot details : " + e);
                    logHHAuto(slot);
                    reward.type = "unknown";
                }
            }
            else {
                try {
                    // remove all non numbers and HTML tags
                    reward.data = Number(slot.innerHTML.replace(/<.*?>/g, '').replace(/\D/g, ''));
                }
                catch (e) {
                    logHHAuto("Catched error : Couldn't parse xp/money data : " + e);
                    logHHAuto(slot);
                }
            }
            rewards.push(reward);
        });
    } catch (error) {
        logHHAuto("Catched error : Couldn't parse rewards for missions : " + error);
    }
    return rewards;
}

export function readMissions(): MissionsOnPage {
    const result: MissionsOnPage = { startable: [], running: undefined, hasEndedOnPage: false, isIncomplete: false };
    let lastData: MissionData | undefined;
    const elements = findMissions();
    logHHAuto("Found " + elements.length + " missions to be parsed.");

    try {
        elements.each((_index, element) => {
            const data = readMissionData(element);
            lastData = data;
            if (data.remaining_time !== null) {
                // Started: running, or ended and not listed.
                if (data.remaining_time > 0) {
                    if (isProgressBarHidden(element)) {
                        result.hasEndedOnPage = true;
                    } else {
                        logHHAuto("Unfinished mission detected...(" + data.remaining_time + "sec. remaining)");
                        result.running = data;
                    }
                }
                return;
            }
            // Finished without a time left.
            if (data.remaining_cost === null) return;
            result.startable.push({ element, data, rewards: readRewards(element) });
        });
    } catch (error) {
        logHHAuto("Catched error : Couldn't parse missions (try again in 15min) : " + error);
        logHHAuto("Last mission parsed : " + JSON.stringify(lastData));
        result.isIncomplete = true;
    }
    return result;
}
