// pageData.ts
//
// Readers for the globals that single pages of the game provide.
//
// Every reader hands back the raw value unchanged, undefined included: such a
// global exists only on some pages. It is read when the reader is called, not
// when this file is loaded. Values looked up by a dotted name string are read
// by gameVars.ts. The types are declared in gameWindow.ts.
//
// Used by: the modules that read a page's own data (season, events, penta
//   drill, league, troll, contest, daily goals, labyrinth, game tables,
//   teams, gear and market, girl page), app/boot.ts, mechanics/nutakuFrame.ts

import type { GameTables } from "./types/GameTables";
import type { HHEventData } from "./types/HHEventData";
import type { KKDailyGoal } from "./types/KKDailyGoal";
import type { KKHaremGirl } from "./types/KKHaremGirl";
import type { KKPentaDrillGirl } from "./types/KKPentaDrillGirl";
import type { KKPentaDrillOpponents } from "./types/KKPentaDrillOpponents";
import type { KKPentaDrillCandidate, KKPentaDrillTeam } from "./types/KKPentaDrillTeam";

// The page itself. The start reads these before it knows that the game has
// loaded, so they must not throw on a page without any of its globals.

export function readJQuery(): unknown {
    return unsafeWindow.jQuery;
}

export function readNutakuData(): unknown {
    return unsafeWindow.hh_nutaku;
}

// Season and its arena

export function readSeasonSecondsLeft(): number | undefined {
    return unsafeWindow.season_sec_untill_event_end;
}

export function readArenaHero(): NonNullable<Window['hero_data']> | undefined {
    return unsafeWindow.hero_data;
}

export function readArenaOpponents(): unknown {
    return unsafeWindow.opponents;
}

export function readSeasonMojo(): unknown {
    return unsafeWindow.season_mojo_s;
}

// Seasonal and mega events

export function readSeasonalEvent(): {
    isEventActive: boolean | undefined;
    eventSecondsLeft: number | undefined;
    isMegaEventActive: boolean | undefined;
    megaEventSecondsLeft: number | undefined;
} {
    return {
        isEventActive: unsafeWindow.seasonal_event_active,
        eventSecondsLeft: unsafeWindow.seasonal_time_remaining,
        isMegaEventActive: unsafeWindow.mega_event_active,
        megaEventSecondsLeft: unsafeWindow.mega_event_time_remaining,
    };
}

// Penta Drill

export function readPentaDrillData(): NonNullable<Window['penta_drill_data']> | undefined {
    return unsafeWindow.penta_drill_data;
}

export function readPentaDrillOpponents(): KKPentaDrillOpponents[] | undefined {
    return unsafeWindow.opponents_list;
}

/** The player's teams on the pre-battle page, one after the other. */
export function readPentaDrillGirls(): KKPentaDrillGirl[] {
    return unsafeWindow.hero_fighter?.team?.flatMap(({ girls }) => girls ?? []) ?? [];
}

/** The player's teams in the arena. */
export function readPentaDrillArenaTeams(): KKPentaDrillTeam[] | undefined {
    return unsafeWindow.player_datas?.team;
}

/** The teams and all girls on the edit page. */
export function readPentaDrillEditPage(): { teams?: KKPentaDrillTeam[]; girls: KKPentaDrillCandidate[] } {
    return { teams: unsafeWindow.all_teams, girls: Object.values(unsafeWindow.availableGirls ?? {}) };
}

// League

export function readLeagueTier(): number | undefined {
    return unsafeWindow.current_tier_number;
}

// Energy recharge popups

export function readPrices(): Record<string, number> | undefined {
    return unsafeWindow.hh_prices;
}

// Events

export function readEventData(): HHEventData | undefined {
    return unsafeWindow.event_data;
}

export function readCurrentEvent(): HHEventData | undefined {
    return unsafeWindow.current_event;
}

// Love raids

/** unknown: the global is not the raid list on every page, see
 *  readPageRaids in loveRaidsPage.ts. */
export function readLoveRaids(): unknown {
    return unsafeWindow.love_raids;
}

// Contests

export function readContestsTimer(): NonNullable<Window['contests_timer']> | undefined {
    return unsafeWindow.contests_timer;
}

export function readHasContestsData(): unknown {
    return unsafeWindow.has_contests_datas;
}

// Daily goals

export function readDailyGoals(): KKDailyGoal[] | undefined {
    return unsafeWindow.daily_goals_list;
}

// Labyrinth

export function readGirlSquad(): NonNullable<Window['girl_squad']> | undefined {
    return unsafeWindow.girl_squad;
}

// Lookup tables of the game's display names

export function readGameTables(): GameTables | undefined {
    return unsafeWindow.GT;
}

// Teams

export function readTeams(): Window['teams_data'] | undefined {
    return unsafeWindow.teams_data;
}

// Gear and market

export function readArmorInventory(): unknown[] | undefined {
    return unsafeWindow.player_inventory?.armor;
}

export function readItemToUpgrade(): Window['item_to_upgrade'] {
    return unsafeWindow.item_to_upgrade;
}

// Girl page

export function readGirlOnPage(): KKHaremGirl | undefined {
    return unsafeWindow.girl;
}

export function readGirlIdOnPage(): number | string | undefined {
    return unsafeWindow.id_girl;
}

export function readGemsAmount(): Window['player_gems_amount'] {
    return unsafeWindow.player_gems_amount;
}

// Theme of the mega event

export function readMegaEventTheme(): string | undefined {
    return unsafeWindow.mega_event_theme;
}
