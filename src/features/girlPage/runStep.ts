// runStep.ts -- what the runs over several girls share on the page of one of them:
// her place among the others, the message with it, and the way to the next page.

import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { gotoPage } from "../../game/PageNavigationService";
import type { KKHaremGirl } from "../../game/types/KKHaremGirl";

/** The run as it goes on on the page of this girl. */
export interface RunStep {
    girl: KKHaremGirl;
    /** What the girls get, as stored. */
    action: string;
    getText: GetText;
    showMessage: (action: string, text: string, seconds: number) => void;
}

export interface GirlPlace {
    /** From 0; 0 also without any girls, -1 for a girl who is not among them. */
    index: number;
    /** Undefined for the last girl. */
    nextGirlId: string | number | undefined;
    /** How many come after her. */
    remaining: number;
    /** "2/7"; empty for the last girl. */
    progress: string;
}

export function findPlace<Id extends string | number>(girlIds: Id[], girlId: Id): GirlPlace {
    const index = girlIds.length > 0 ? girlIds.indexOf(girlId) : 0;
    if (index < 0 || index + 1 >= girlIds.length) {
        return { index, nextGirlId: undefined, remaining: 0, progress: '' };
    }
    return {
        index,
        nextGirlId: girlIds[index + 1],
        remaining: girlIds.length - index - 1,
        progress: `${index + 1}/${girlIds.length}`,
    };
}

/** About what the run still takes, this girl included. */
export function estimateSeconds(place: GirlPlace): number {
    return (place.remaining + 1) * 5;
}

export function showMaxingOut(step: RunStep, action: string, place: GirlPlace, progress = place.progress): void {
    step.showMessage(action, `${step.getText("giveMaxingOut")} ${step.girl.name} : ${progress}`, estimateSeconds(place));
}

/** False when she is the last one. */
export function goToNextGirl(place: GirlPlace, tab: string): boolean {
    if (place.nextGirlId === undefined) return false;
    logHHAuto(`Go to next girl (${place.nextGirlId}) remaining ${place.remaining} girls`);
    gotoPage('/girl/' + place.nextGirlId, { resource: tab }, randomInterval(1500, 2500));
    return true;
}

export function goBackToHarem(girl: KKHaremGirl): void {
    logHHAuto("No more girls, go back to harem list");
    gotoPage('/characters/' + girl.id_girl, {}, randomInterval(1500, 2500));
}
