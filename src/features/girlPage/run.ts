// run.ts -- goes on with the run of the harem tools on the page of a girl.

import type { GetText } from "../../core/feature/GetText";
import type { WorkPauseControl } from "../../core/feature/WorkPauseControl";
import { logHHAuto } from "../../core/log/log";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { HeroHelper } from "../../game/HeroHelper";
import { readGirlOnPage } from "../../game/pageData";
import { showToolMessage } from "../../mechanics/haremToolMessage";
import { endHaremToolRun, toolAction, toolMode, toolMoneyAtStart } from "../../mechanics/haremToolRun";
import { continueGirlRun } from "./girlRun";
import { continueListRun } from "./listRun";
import type { RunStep } from "./runStep";
import { continueTeamRun } from "./teamRun";

/** True while the run goes on; false without a run and once it has ended. */
export async function continueRun(getText: GetText, workPause: WorkPauseControl): Promise<boolean> {
    try {
        const action = toolAction.read();
        if (!action) return false;
        const girl = readGirlOnPage()!;
        const mode = toolMode.read();
        const moneyAtStart = toolMoneyAtStart.read();
        const cost = moneyAtStart > 0 ? moneyAtStart - HeroHelper.getMoney() : 0;

        logHHAuto(`run HaremGirl: ${girl.name} (${girl.id_girl}), level ${girl.level}, rarity: ${girl.rarity}`);
        autoLoopEnabled.write(false);
        logHHAuto("setting autoloop to false as action to be performed on girl");
        logHHAuto(`Action to be performed (mode: ${mode}) : give ${action}`);

        const step: RunStep = {
            girl,
            action,
            getText,
            showMessage: (given, text, seconds) => showToolMessage(getText, given, text, seconds, cost),
        };
        if (mode === 'girl') return await continueGirlRun(step);
        if (mode === 'list') return await continueListRun(step);
        if (mode === 'team') return await continueTeamRun(step, workPause);
        endHaremToolRun();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const errName = err instanceof Error ? err.name : 'Error';
        logHHAuto(`ERROR: Can't go on with the girl: ${errName}, ${message}`);
        console.error(message);
        endHaremToolRun();
    }
    return false;
}
