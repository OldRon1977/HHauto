// act.ts -- one run: reads the list when there is no start list, then starts
// the places of it.

import { logHHAuto } from "../../core/log/log";
import type { BlockResult } from "../../core/scheduler/ModuleHandlerDescriptor";
import { ConfigHelper } from "../../game/ConfigHelper";
import { gotoPage } from "../../game/PageNavigationService";
import { collectPlaces } from "./collect";
import { startPlace } from "./start";
import { placeFilter, placesToStart, removeFromStartList } from "./state";

function dropPlacesOutsideFilter(filter: string[]): void {
    for (const pop of placesToStart.read() ?? []) {
        if (filter.includes(String(pop))) continue;
        logHHAuto('PoP is no longer in list :' + pop + ' removing it from start list.');
        removeFromStartList(pop);
    }
}

/** Takes the listed places in the order of the filter until one is busy. */
async function startListedPlaces(filter: string[]): Promise<boolean> {
    const toStart = placesToStart.read() ?? [];
    for (const index of filter) {
        if (!toStart.includes(Number(index))) continue;
        logHHAuto('Time to do PowerPlace' + index + '.');
        if (await startPlace(index)) return true;
    }
    return false;
}

export async function runPlacesOfPower(): Promise<BlockResult> {
    // Only no list at all is collected; an empty one means everything is started.
    if (placesToStart.read() === undefined) {
        logHHAuto('Go and collect pop');
        if (await collectPlaces()) {
            return true;
        }
    }
    const filter = placeFilter.read();
    dropPlacesOutsideFilter(filter);
    if (await startListedPlaces(filter)) return true;

    if ((placesToStart.read() ?? []).length > 0) return false;
    placesToStart.clear();
    // Nothing left to start: the walk home is the end of this block, not a step
    // of it, so the slot is given up (ADR-010).
    return gotoPage(ConfigHelper.getHHScriptVars('pagesIDHome')) ? "releaseSlot" : false;
}
