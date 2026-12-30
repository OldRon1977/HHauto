// teamTheme.ts -- the theme of the fielded team, which the hero's equipment
// resonates with.
//
// The team pages write it, the gear tools on the market read it.
//
// Declares the stored theme. app/stateSetup.ts loads this file, so that
// it is registered whoever else imports it.
import { defineState } from "../core/state/defineState";
import { nullableType, oneOfType } from "../core/state/stateTypes";
import type { ElementType } from "../game/types/FighterTypes";

/** "balanced" is a full theme, not the absence of one: items resonate on it
 *  with `identifier: null`. */
export type TeamTheme = ElementType | 'balanced';

const themeType = oneOfType<TeamTheme>(
    'balanced', 'fire', 'water', 'nature', 'stone',
    'sun', 'darkness', 'psychic', 'light',
);

/** localStorage, not session: team and market are separate visits and the
 *  theme has to survive the trip. null until a team was seen, and for a text
 *  that is no theme. */
export const fieldedTeamTheme = defineState<TeamTheme | null>({
    key: "Temp_teamTheme",
    kind: "persistent",
    type: nullableType(themeType),
    default: null,
});

/** Narrow an arbitrary value to a theme, or null when it is not one. Callers
 *  must treat null as "do nothing and log it" -- acting on a guessed theme is
 *  worse than not acting. */
function parseTheme(value: unknown): TeamTheme | null {
    return typeof value === 'string' ? themeType.parse(value) ?? null : null;
}

/**
 * Team theme from the element distribution of the fielded team. Three girls
 * of one element set the theme; anything else is Balanced.
 *
 * Caveat recorded in docs/reference/equipment-resonance.md: the 3-girl
 * threshold is measured for `theme_elements` / the domination bonus and is
 * only *plausible* for the resonance axis, not confirmed.
 */
export function themeFromElementCounts(counts: Record<string, number>): TeamTheme {
    let best: TeamTheme = 'balanced';
    let bestCount = 0;
    for (const [element, count] of Object.entries(counts)) {
        if (count >= 3 && count > bestCount) {
            best = element as ElementType;
            bestCount = count;
        }
    }
    return best;
}

/**
 * Theme of one `teams_data` entry, as the game itself reports it.
 *
 * Measured on `teams.html?battle_type=leagues`: an entry carries
 * `theme: "nature"` and `theme_elements: [{type: "nature", ...}]` outright,
 * so nothing has to be counted. Two things this has to keep apart:
 *
 *   - `theme: null` on a team that *has* girls is Balanced.
 *   - `theme: null` on an empty slot (`girls: []`, `id_team: null`) is not a
 *     theme at all -- 22 of the 30 entries on the test account look like
 *     that, and treating them as Balanced would hand the optimiser a theme
 *     for a team that does not exist.
 *
 * The girls in this payload carry `element: null`, so counting elements the
 * way features/team/applyTeam.ts does is not an option here.
 */
export function themeFromTeamData(team: unknown): TeamTheme | null {
    if (!team || typeof team !== 'object') return null;
    const data = team as { girls?: unknown; theme?: unknown; theme_elements?: { type?: unknown }[] };
    const girls = Array.isArray(data.girls) ? data.girls : [];
    if (girls.length === 0) return null;
    const declared = parseTheme(data.theme)
        ?? parseTheme(data?.theme_elements?.[0]?.type);
    return declared ?? 'balanced';
}
