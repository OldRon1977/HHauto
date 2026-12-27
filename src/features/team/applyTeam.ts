// applyTeam.ts -- saves a proposed team into the slot of the open edit-team page.

import { randomInterval } from "../../core/random";
import { safeReload } from "../../game/PageNavigationService";
import { findAvailableGirl, readAvailableGirls, saveTeam } from "../../game/teamPage";
import { fieldedTeamTheme, themeFromElementCounts } from "../../mechanics/teamTheme";

/**
 * Saves the team and reloads, so that the hexagons show it, and "Stuff Team"
 * and the gear block work on the girls that will actually fight.
 */
export function applyTeam(ids: number[], onDone: (isSaved: boolean, message: string) => void): void {
    saveTeam(ids, (isSaved, message) => {
        onDone(isSaved, message);
        if (!isSaved) return;
        keepTheme(ids);
        safeReload(randomInterval(800, 1200));
    });
}

/**
 * The gear tools on the market page need the theme of the fielded team
 * (docs/reference/equipment-resonance.md, section 5); that page has no team
 * data of its own.
 */
function keepTheme(ids: number[]): void {
    const available = readAvailableGirls() ?? [];
    const counts: Record<string, number> = {};
    for (const id of ids) {
        const girl = findAvailableGirl(available, id);
        const element = (girl?.element_data?.type || girl?.element) as string | undefined;
        if (element) counts[element] = (counts[element] || 0) + 1;
    }
    fieldedTeamTheme.write(themeFromElementCounts(counts));
}
