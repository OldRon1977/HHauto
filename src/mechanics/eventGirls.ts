// eventGirls.ts -- which girls of an event the player wants to fight for.
//
// Declares the settings behind it. They stand here and not in a feature because
// the troll fights and the boosters depend on them as well; those still read
// them by their keys. config/HHStoredVars.ts loads this file, so
// that they are registered whoever else imports it.
import { defineState } from "../core/state/defineState";
import { booleanType, listType } from "../core/state/stateTypes";
import type { KKEventGirl } from "../game/types/KKEventGirl";
import { isStillWorthFighting } from "./girlSkins.pure";

/** Whether the mythic event is played. */
export const mythicEventEnabled = defineState({
    key: "Setting_plusEventMythic",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

const girlSkinsEnabled = defineState({
    key: "Setting_plusGirlSkins",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** The ids of the trolls to fight for event girls, the most important one first. */
export const eventTrollOrder = defineState({
    key: "Setting_eventTrollOrder",
    kind: "setting",
    type: listType,
    default: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20"],
    menu: {},
});

/**
 * Whether there is still something to win with this girl: herself, or a skin
 * the player wants. A girl you already own can still owe you one (#1842).
 */
export function isEventGirlWanted(girl: KKEventGirl): boolean {
    return isStillWorthFighting(girl.shards, girlSkinsEnabled.read(), girl);
}
