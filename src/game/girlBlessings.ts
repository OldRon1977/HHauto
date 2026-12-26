// girlBlessings.ts -- the request for the blessings of the week.

import { getHHAjax } from "./ajax";

/** One blessing of the answer. The text is display text in the page language. */
export interface BlessingEntry {
    description?: string;
    starts_in?: number;
}

/** The answer to get_girls_blessings, as far as the script reads it. */
export interface BlessingsResponse {
    success?: boolean;
    active?: BlessingEntry[];
    /** The coming week. */
    upcoming?: BlessingEntry[];
}

/** Sends the request without a time limit. False when the game has no hh_ajax. */
export function requestGirlBlessings(onAnswer: (response: BlessingsResponse) => void): boolean {
    const ajax = getHHAjax();
    if (!ajax) return false;
    ajax({ action: 'get_girls_blessings' }, onAnswer);
    return true;
}
