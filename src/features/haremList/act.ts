// act.ts -- starts a run over the listed girls and opens a girl's page.

import { logHHAuto } from "../../core/log/log";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { readFilteredGirlIds, readOpenedGirlId } from "../../game/haremPage";
import { HeroHelper } from "../../game/HeroHelper";
import { gotoPage } from "../../game/PageNavigationService";
import {
    markToolAction, toolAction, toolGirlIds, toolGoesToEnd, toolMode, toolMoneyAtStart, toolPaysLastGrade,
    type ToolAction,
} from "../../mechanics/haremToolRun";
import type { RunOptions } from "./state";

export function startListRun(action: ToolAction, { goesToEnd = false, paysLastGrade = false }: RunOptions = {}): void {
    // Only ever written as true: without the choice nothing is stored.
    if (goesToEnd) toolGoesToEnd.write(true);
    const girlIds = readFilteredGirlIds();

    // Without a girl the script stays on the page, but the run is noted all the same.
    if (girlIds.length > 0) {
        logHHAuto("Go to " + girlIds[0]);
        gotoPage('/girl/' + girlIds[0], { resource: action });
        autoLoopEnabled.write(false);
        logHHAuto("setting autoloop to false");
    }
    toolAction.write(action);
    toolMode.write('list');
    if (!(toolMoneyAtStart.read() > 0)) {
        logHHAuto('set money to ' + HeroHelper.getMoney());
        toolMoneyAtStart.write(HeroHelper.getMoney());
    }
    if (paysLastGrade) toolPaysLastGrade.write(true);
    toolGirlIds.write(girlIds);
    markToolAction();
}

/** Goes to the page of the girl that is open at the time of the call. */
export function openGirlPage(): void {
    gotoPage('/girl/' + readOpenedGirlId(), { resource: 'experience' });
}
