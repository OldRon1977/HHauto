// nextQuest.ts -- the way to the next quest, and into a newly released world.

import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { fetchQuestOfWorld, readMainQuestId, readMainQuestState, readOpenPath, SIDE_QUESTS_URL } from "../../game/questPage";
import { isMainQuestDue, isSideQuestDue, pauseMainQuests } from "./pause";
import { nextWorldQuest } from "./state";

export function readMainQuestUrl(): string {
    const quest = readMainQuestId();
    const newQuest = nextWorldQuest.read() ?? 0;
    if (newQuest > 0) {
        if (!(Number(quest) >= newQuest)) return `/quest/${newQuest}`;
        // The game has caught up with the new world.
        nextWorldQuest.clear();
    }
    return `/quest/${quest}`;
}

export function goToNextQuestOrHome(): boolean {
    if (isMainQuestDue()) return gotoPage(readMainQuestUrl());
    if (isSideQuestDue()) return gotoPage(SIDE_QUESTS_URL);
    return gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

/** The world whose quests are all done, 0 while the game names a quest. */
export function readFinishedWorld(): number {
    return Number(readMainQuestState()?.current_url.match(/^\/world\/(\d+)/)?.[1] ?? 0);
}

let isLookingForWorld = false;

/** Goes to the next world, or pauses the main quests when it is not released. The page stays until then. */
export async function lookForNextWorld(finishedWorld: number): Promise<void> {
    if (isLookingForWorld) return;
    isLookingForWorld = true;
    const world = finishedWorld + 1;
    logHHAuto(`Main quests of world ${finishedWorld} are done, looking for world ${world}.`);
    try {
        const quest = await fetchQuestOfWorld(world);
        // The quest this page already shows, finished, is no way on.
        if (quest > 0 && readOpenPath() !== `/quest/${quest}`) {
            logHHAuto(`World ${world} is released, going to quest ${quest}.`);
            nextWorldQuest.write(quest);
            gotoPage(`/quest/${quest}`);
        } else {
            pauseMainQuests();
            goToNextQuestOrHome();
        }
    } finally {
        isLookingForWorld = false;
    }
}
