// state.ts -- the setting of the pachinko feature.

import { defineState } from "../../core/state/defineState";
import { booleanType } from "../../core/state/stateTypes";
import { clearTimer } from "../../core/timers/timers";

export const freePachinkoEnabled = defineState({
    key: "Setting_autoFreePachinko",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {
        onNewValue: () => {
            clearTimer("nextPachinkoTime");
            clearTimer("nextPachinko2Time");
            clearTimer("nextPachinkoEquipTime");
        },
    },
});
