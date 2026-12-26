// levels.ts -- raises the level of the girl on the page.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { findMaxOutAllButton } from "../../game/girlPage";
import { readGirlOnPage } from "../../game/pageData";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";
import { awakenOrEndRun } from "./awakening";
import { maxOut, maxOutAll } from "./maxOut";
import { openTab } from "./tabs";

/** No girl goes higher, whatever the level of the player. */
export const LAST_LEVEL = 750;

/** To the last level the books and gems allow. */
export async function raiseAllLevels(): Promise<void> {
    const girl = readGirlOnPage()!;
    await openTab('experience');
    if (findMaxOutAllButton('experience').length > 0) {
        await maxOutAll('experience', girl);
    } else {
        logHHAuto("Girl level is already maxed out");
    }
}

/** To her cap and over it; the page that loads then goes on from there. */
export async function raiseToNextAwakening(tab: string, girl: KKHaremGirl): Promise<void> {
    await maxOut(tab, girl);
    setTimeout(() => awakenOrEndRun(girl), randomInterval(1500, 2500));
}
