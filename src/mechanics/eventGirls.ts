// eventGirls.ts -- which girls of an event the player wants to fight for.
//
// Declares the settings behind it and the girls the event pages named. They
// stand here and not in a feature because the troll and champion fights and
// the boosters depend on them as well; the settings are still read by their
// keys there. app/stateSetup.ts loads this file, so that they are
// registered whoever else imports it.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import type { State } from "../core/state/defineState";
import { booleanType, isRecord, jsonType, listType } from "../core/state/stateTypes";
import type { StoredEventGirl } from "../game/EventGirl";
import type { KKEventGirl } from "../game/types/KKEventGirl";
import { isStillWorthFighting } from "./girlSkins.pure";

/** Whether the regular events are played. */
export const plusEventEnabled = defineState({
    key: "Setting_plusEvent",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** Whether the mythic event is played. */
export const mythicEventEnabled = defineState({
    key: "Setting_plusEventMythic",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** Whether the mythic event holds a paranoia rest off, and its next wave ends one. */
export const mythicBypassesRest = defineState({
    key: "Setting_autoTrollMythicByPassParanoia",
    kind: "setting",
    type: booleanType,
    default: false,
    menu: {},
});

/** Whether to go on fighting for the skins of a girl already won, in events and love raids. */
export const girlSkinsEnabled = defineState({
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
    menu: { pattern: "([1-2][0-9]|[1-9])(;([1-2][0-9]|[1-9]))*" },
});

// Only the outer shape is checked. The fields can be missing: troll_id is not
// stored for a girl at a champion, nor champ_id for one at a troll.
const girlType = jsonType((value): value is StoredEventGirl => isRecord(value));
const girlListType = jsonType((value): value is StoredEventGirl[] =>
    Array.isArray(value) && value.every(isRecord));

const trollGirls = defineState({ key: "Temp_eventsGirlz", kind: "cache", type: girlListType });
const championGirls = defineState({ key: "Temp_autoChampsEventGirls", kind: "cache", type: girlListType });
const girlToFight = defineState({ key: "Temp_eventGirl", kind: "cache", type: girlType });
const mythicGirlToFight = defineState({ key: "Temp_eventMythicGirl", kind: "cache", type: girlType });

/** The two girls the troll fights aim at, for a caller that changes or drops them. */
export const girlsToFight: readonly State<StoredEventGirl | undefined>[] = [mythicGirlToFight, girlToFight];

/**
 * Whether there is still something to win with this girl: herself, or a skin
 * the player wants. A girl you already own can still owe you one (#1842).
 */
export function isEventGirlWanted(girl: KKEventGirl): boolean {
    return isStillWorthFighting(girl.shards, girlSkinsEnabled.read(), girl);
}

/** The girl of a regular event to fight for. Without one an object without fields: check girl_id. */
export function readEventGirl(): StoredEventGirl {
    return girlToFight.read() ?? {} as StoredEventGirl;
}

/** The same for the mythic event. */
export function readMythicEventGirl(): StoredEventGirl {
    return mythicGirlToFight.read() ?? {} as StoredEventGirl;
}

/** Make her the girl to fight for, of the mythic or of the regular event. */
export function storeEventGirl(girl: StoredEventGirl): void {
    logHHAuto("ET: " + Number(girl.troll_id));
    (girl.is_mythic ? mythicGirlToFight : girlToFight).write(girl);
}

/** Every girl to be won at a troll, the most important one first. */
export function readEventTrollGirls(): StoredEventGirl[] {
    return trollGirls.read() ?? [];
}

/**
 * The mythic girls first, then the others, each in the player's order of the
 * trolls. A girl at a troll the player left out is dropped, a mythic one is not.
 */
export function sortByTrollOrder(girls: StoredEventGirl[]): StoredEventGirl[] {
    const order = eventTrollOrder.read();
    const rank = (girl: StoredEventGirl) => order.indexOf(String(girl.troll_id)) - (girl.is_mythic ? order.length : 0);
    return girls
        .filter((girl) => girl.is_mythic || order.includes(String(girl.troll_id)))
        .sort((a, b) => rank(a) - rank(b));
}

export function storeEventTrollGirls(girls: StoredEventGirl[]): void {
    trollGirls.write(girls);
}

/** Every girl to be won at a champion. */
export function readEventChampionGirls(): StoredEventGirl[] {
    return championGirls.read() ?? [];
}

export function storeEventChampionGirls(girls: StoredEventGirl[]): void {
    championGirls.write(girls);
}

export function forgetEventGirls(): void {
    for (const state of [trollGirls, championGirls, girlToFight, mythicGirlToFight]) state.clear();
}

/** Forget the girls of every event that isOver names. */
export function dropEventGirls(isOver: (eventId: string) => boolean): void {
    for (const list of [championGirls, trollGirls]) {
        const left = (list.read() ?? []).filter((girl) => !isOver(girl.event_id));
        if (left.length === 0) list.clear();
        else list.write(left);
    }
    for (const slot of girlsToFight) {
        const girl = slot.read();
        if (girl && isOver(girl.event_id)) slot.clear();
    }
}
