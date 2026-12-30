// theme.ts -- which team theme the hero's equipment is matched against.

import { logHHAuto } from "../../core/log/log";
import { readTeams } from "../../game/pageData";
import { fieldedTeamTheme, themeFromTeamData } from "../../mechanics/teamTheme";
import type { TeamTheme } from "../../mechanics/teamTheme";

/**
 * The theme stored when a team was last fielded or seen on the team list.
 *
 * The fallback reads `teams_data`, which does not exist on the market page
 * (measured), so there it only fires if the game starts shipping it. null
 * means "do nothing and say so": acting on a guessed theme would equip the
 * wrong six items.
 */
export function resolveTheme(): TeamTheme | null {
    return fieldedTeamTheme.read() ?? readThemeFromTeamsData();
}

/**
 * Stores the theme of the team the game has selected for battle, straight out
 * of `teams_data`. Runs on the team list, where the script's own team tools do
 * not store one: a player who never presses their buttons still ends up with a
 * usable theme.
 */
export function recordTeamTheme(): void {
    const theme = readThemeFromTeamsData();
    if (!theme) return;
    if (fieldedTeamTheme.read() === theme) return;
    fieldedTeamTheme.write(theme);
    logHHAuto('Gear: team theme is "' + theme + '" (from teams_data); the gear buttons will match resonance against it.');
}

/** Prefers the team the game marks as fielded; falls back to the first
 *  team that actually holds girls. */
function readThemeFromTeamsData(): TeamTheme | null {
    const teams = readTeams();
    if (!teams || typeof teams !== 'object') return null;
    const entries = Object.values(teams) as ({ selected_for_battle_type?: unknown; girls?: unknown } | null)[];
    const fielded = entries.find(t => Array.isArray(t?.selected_for_battle_type)
        && t.selected_for_battle_type.length > 0);
    return themeFromTeamData(fielded)
        ?? themeFromTeamData(entries.find(t => Array.isArray(t?.girls) && t.girls.length > 0));
}
