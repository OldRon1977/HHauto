// teamCaracs.ts -- what the game is asked about a team.
//
// team_calculate_caracs is the request behind every girl swap on the edit-team
// page; it answers with the stats the game calculates for the team. The page
// also gives the battle type and the harem-wide synergy shares.

import { getHHVars } from './gameVars';
import { callGame } from './ajax';
import { logHHAuto } from '../core/log/log';
import type { ElementType } from './types/FighterTypes';

export interface TeamCaracs {
    ego: number;
    damage: number;
    defense: number;
    chance: number;
}

// Harem-wide share, fully built (100+ girls of that element). Used only
// when the live `synergies` payload is unavailable; it is a per-account
// value that the page normally hands us.
const HAREM_SYNERGY_FALLBACK: Record<ElementType, number> = {
    darkness: 0.07, light: 0.07, psychic: 0.07, stone: 0.07, sun: 0.07,
    fire: 0.35, nature: 0.10, water: 0.10,
};

/**
 * Harem-wide synergy share per element, read from the game's own
 * `synergies` payload on the edit-team page. Falls back to the
 * fully-built harem values when the page does not expose it.
 */
export function readHaremSynergies(): Record<ElementType, number> {
    const out = { ...HAREM_SYNERGY_FALLBACK };
    const live = getHHVars('synergies', false);
    if (!Array.isArray(live)) return out;
    for (const entry of live) {
        const type = entry?.element?.type as ElementType | undefined;
        if (!type || !(type in out)) continue;
        const harem = Number(entry.harem_bonus_multiplier);
        if (Number.isFinite(harem)) out[type] = harem;
    }
    return out;
}

/** Which battle type the current edit-team screen belongs to. */
export function readBattleType(): string {
    const fromPage = getHHVars('battle_type', false);
    if (typeof fromPage === 'string' && fromPage.length > 0) return fromPage;
    const fromUrl = new URLSearchParams(window.location.search).get('battle_type');
    return fromUrl || 'leagues';
}

/**
 * Ask the game to calculate one team's stats. Resolves null when hh_ajax
 * is missing or the call fails, so the caller can fall back.
 */
export function requestTeamCaracs(girlIds: number[], battleType: string): Promise<{ caracs: TeamCaracs; totalPower: number } | null> {
    type Answer = { caracs?: Record<string, unknown>; total_power?: unknown };
    return callGame<Answer>({
        action: 'team_calculate_caracs',
        girls: girlIds.map(String),
        battle_type: battleType,
    }, 15000, (err) => logHHAuto('Team caracs: team_calculate_caracs failed: ' + err))
        .then((data) => {
            if (!data || !data.caracs) return null;
            return {
                caracs: {
                    ego: Number(data.caracs.ego) || 0,
                    damage: Number(data.caracs.damage) || 0,
                    defense: Number(data.caracs.defense) || 0,
                    chance: Number(data.caracs.chance) || 0,
                },
                totalPower: Number(data.total_power) || 0,
            };
        });
}
