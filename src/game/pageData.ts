// pageData.ts
//
// Readers for the globals that single pages of the game provide.
//
// Every reader hands back the raw value unchanged, undefined included: such a
// global exists only on some pages. It is read when the reader is called, not
// when this file is loaded. Values reached by a dotted name are read by
// gameVars.ts. The types are declared in gameWindow.ts.
//
// Used by: the modules that read a page's own data (season, events, penta
//   drill, league, troll, contest, daily goals, labyrinth)

import type { HHEventData } from "./types/HHEventData";
import type { KKDailyGoal } from "./types/KKDailyGoal";
import type { KKPentaDrillOpponents } from "./types/KKPentaDrillOpponents";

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
 *  LoveRaidManager.readPageRaids. */
export function readLoveRaids(): unknown {
    return unsafeWindow.love_raids;
}

// Contests

export function readContestsTimer(): NonNullable<Window['contests_timer']> | undefined {
    return unsafeWindow.contests_timer;
}

// Daily goals

export function readDailyGoals(): KKDailyGoal[] | undefined {
    return unsafeWindow.daily_goals_list;
}

// Labyrinth

export function readGirlSquad(): NonNullable<Window['girl_squad']> | undefined {
    return unsafeWindow.girl_squad;
}
