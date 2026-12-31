// teamGearGirls.ts -- The girls of the edit-team page as the team gear plan
// takes them (teamGearPlan.ts).
//
// Used by: app/teamSelection.ts

import { logHHAuto } from '../core/log/log';
import type { GirlGearItem } from '../game/girlArmor';
import { findAvailableGirl, readAvailableGirls, readEditTeamGirlIds } from '../game/teamPage';
import type { TeamGearGirl } from './teamGearPlan';

/**
 * The hexagon girls in team order, leader first, with what they wear and
 * the three resonance axes -- availableGirls carries all of it (measured).
 */
export function readTeamGirlsWithGear(): TeamGearGirl[] {
    const available = readAvailableGirls();
    if (!available) {
        logHHAuto('Error: availableGirls not found on the edit team page, cancel action');
        return [];
    }
    return readEditTeamGirlIds().map(id => {
        const g = findAvailableGirl(available, id);
        return {
            id_girl: id, name: String(g?.name ?? id),
            class: g?.class, element: g?.element, figure: g?.figure,
            armor: Array.isArray(g?.armor) ? g.armor as GirlGearItem[] : [],
        } as TeamGearGirl;
    });
}

/** The order of "Star gear": more stars first, then the higher level, then the lower id. */
export interface StarOrderEntry {
    id_girl: number;
    stars: number;
    level: number;
}

export function sortByStars<T extends StarOrderEntry>(girls: T[]): T[] {
    return [...girls].sort((a, b) => b.stars - a.stars || b.level - a.level || a.id_girl - b.id_girl);
}

/**
 * Every owned girl with what she wears, best girl first: the planner gives the
 * strongest items to the first girls of the list, so this is "best items to
 * the best girls".
 */
export function readAllGirlsWithGear(): TeamGearGirl[] {
    const available = readAvailableGirls();
    if (!available) {
        logHHAuto('Error: availableGirls not found on the edit team page, cancel action');
        return [];
    }
    const ordered = sortByStars(available.map((g) => ({
        id_girl: Number(g.id_girl),
        stars: Number(g.nb_grades) || 0,
        level: Number(g.level) || 0,
        girl: g,
    })));
    return ordered.map(({ id_girl, girl: g }) => ({
        id_girl, name: String(g.name ?? id_girl),
        class: g.class, element: g.element, figure: g.figure,
        armor: Array.isArray(g.armor) ? g.armor as GirlGearItem[] : [],
    }) as TeamGearGirl);
}

/** Every girl outside the hexagons who wears gear, with what she wears. */
export function readOtherGirlsWithGear(): TeamGearGirl[] {
    const available = readAvailableGirls();
    if (!available) return [];
    const inTeam = new Set(readEditTeamGirlIds());
    return available
        .filter(a => !inTeam.has(Number(a.id_girl)) && Array.isArray(a.armor) && a.armor.length > 0)
        .map(g => ({
            id_girl: Number(g.id_girl), name: String(g.name ?? g.id_girl),
            class: g.class, element: g.element, figure: g.figure, armor: g.armor,
        }) as TeamGearGirl);
}
