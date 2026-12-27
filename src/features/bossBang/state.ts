// state.ts -- the stored values of the Boss Bang.

import { defineState } from "../../core/state/defineState";
import { booleanType, numberType } from "../../core/state/stateTypes";

export const bossBangEnabled = defineState({
    key: "Setting_bossBangEvent",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The team to fight with first, 1 to 5 (calculateTeamOrder). */
export const firstTeam = defineState({
    key: "Setting_bossBangMinTeam",
    kind: "setting",
    type: numberType,
    default: 5,
    menu: { pattern: "[1-5]" },
});

/**
 * When the script opened the team page (ms epoch). Stored, so that a reload of
 * the team page still knows it.
 */
export const teamPageOpenedAtMs = defineState({
    key: "Temp_bossBangTeamBuild",
    kind: "session",
    type: numberType,
});
