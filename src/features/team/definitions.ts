// definitions.ts -- the definition caracs of the girls, from storage and from
// the harem list (game/ownedGirls.ts).
//
// Every girl a page carries is kept, so a later calculation needs no request.
// A girl a complete read did not carry is stored as not found and not searched
// for again: the list can miss an owned girl (measured: one of 2,567), and the
// search for her read the whole list again after every reload.

import { logHHAuto } from '../../core/log/log';
import { OwnedGirl, requestOwnedGirls } from '../../game/ownedGirls';
import { pauseBetweenRequests } from '../../game/requestPause';
import type { Definition } from './baseStats';
import { girlDefinitions } from './state';

/** Pages of the harem list read at most in one go (24 girls each). */
const MAX_PAGES = 150;
const PAGE_DELAY_MS = 300;

type Stored = Record<string, Definition | null>;

/** Keeps the girls of a page not seen before; returns how many there were. */
function keepNewGirls(list: OwnedGirl[], seen: Set<string>, stored: Stored, missing: Set<number>): number {
    let fresh = 0;
    for (const g of list) {
        const id = String(g.id_girl ?? '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        fresh++;
        stored[id] = [Number(g.carac1) || 0, Number(g.carac2) || 0, Number(g.carac3) || 0];
        missing.delete(Number(id));
    }
    return fresh;
}

/**
 * Reads page by page until every missing girl is found, or two pages in a row
 * bring no girl not seen before (the end of the list). False when a page
 * stayed without an answer or the page limit was reached.
 */
async function readList(stored: Stored, missing: Set<number>, onPage?: (page: number) => void): Promise<boolean> {
    let page = 1;
    let staleInRow = 0;
    const seen = new Set<string>();
    while (missing.size > 0 && page <= MAX_PAGES && staleInRow < 2) {
        if (onPage) onPage(page);
        const list = await requestOwnedGirls(page);
        if (!list) return false;
        staleInRow = keepNewGirls(list, seen, stored, missing) === 0 ? staleInRow + 1 : 0;
        page++;
        await pauseBetweenRequests(PAGE_DELAY_MS);
    }
    return page <= MAX_PAGES;
}

/** Definitions for the given girls: from storage, the missing ones from the harem list. */
export async function loadDefinitions(ids: number[], onPage?: (page: number) => void): Promise<Map<number, Definition>> {
    const stored: Stored = { ...(girlDefinitions.read() ?? {}) };
    const missing = new Set(ids.filter(id => !(String(id) in stored)));
    if (missing.size > 0) {
        const isComplete = await readList(stored, missing, onPage);
        if (isComplete) for (const id of missing) stored[String(id)] = null;
        girlDefinitions.write(stored);
        if (missing.size > 0) logHHAuto(`Definitions: no definition for ${missing.size} girls, they keep their gear and skills in the calculation`);
    }
    const out = new Map<number, Definition>();
    for (const id of ids) {
        const def = stored[String(id)];
        if (def) out.set(id, def);
    }
    return out;
}
