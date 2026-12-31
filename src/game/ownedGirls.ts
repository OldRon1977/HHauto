// ownedGirls.ts -- the request for the girls of the harem list.
//
// get_girls_list is the list behind the harem, 24 girls per request, asked
// with the owned filter. With that filter the game reports one page too few,
// and a page past the end repeats the last one (measured).

import { callGame } from './ajax';
import { logHHAuto } from '../core/log/log';

/** The fields of a list entry the script reads. */
export interface OwnedGirl { id_girl?: unknown; carac1?: unknown; carac2?: unknown; carac3?: unknown }

/** One page of the list. Null without an answer; an answer without a list is empty. */
export async function requestOwnedGirls(page: number): Promise<OwnedGirl[] | null> {
    const answer = await callGame<{ girls_list?: OwnedGirl[] }>(
        { action: 'get_girls_list', page, 'filters[shards][]': 100 }, 15000,
        (err) => logHHAuto('Owned girls: get_girls_list failed: ' + err));
    if (!answer) return null;
    return Array.isArray(answer.girls_list) ? answer.girls_list : [];
}
