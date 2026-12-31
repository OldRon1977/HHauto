// gameWindow.ts
//
// The game's globals on the page's window, read through unsafeWindow. Only
// types: nothing imports this file, tsconfig.json includes it, and it is not
// part of the built script.
//
// The shapes are the minimal subset the script actually reads (WART-001).
// Globals the script only passes through or truth-tests stay `unknown` --
// widen to a real interface when a new property access appears.

import type { FighterData } from "./types/FighterTypes";
import type { GameTables } from "./types/GameTables";
import type { HHEventData } from "./types/HHEventData";
import type { KKDailyGoal } from "./types/KKDailyGoal";
import type { KKHaremGirl } from "./types/KKHaremGirl";
import type { KKHero } from "./types/KKHero";
import type { KKLoveRaid } from "./types/KKLoveRaid";
import type { KKPentaDrillGirl } from "./types/KKPentaDrillGirl";
import type { KKPentaDrillOpponents } from "./types/KKPentaDrillOpponents";
import type { KKPentaDrillCandidate, KKPentaDrillTeam } from "./types/KKPentaDrillTeam";
import type { KKTeamGirl } from "./types/KKTeamGirl";

declare global {
    interface Window {
        championData: unknown;
        contests_timer?: {
            next_contest: number;
            duration: number;
            remaining_time: number;
            [key: string]: unknown;
        };
        Collect: unknown;
        current_tier_number?: number;
        daily_goals_list?: KKDailyGoal[];
        event_data?: HHEventData;
        current_event?: HHEventData;
        girl?: KKHaremGirl;
        // The game's display names for its codes, in the page language.
        GT?: GameTables;
        // The market page's slot builder.
        shop?: { MarketSlots?: new () => { buildItemHtml(item: unknown): string } };
        harem: unknown;
        has_contests_datas?: unknown;
        // Raw season-arena fighter payload; only forwarded into
        // createBattlePlayers (mechanics/battleSimulation.ts).
        hero_data?: FighterData & { current_season_mojo?: unknown };
        season_mojo_s?: unknown;
        shared?: {
            Hero?: KKHero;
            general?: {
                hh_ajax?: (...args: unknown[]) => unknown;
                is_cheat_click?: (...args: unknown[]) => unknown;
                [key: string]: unknown;
            };
            animations?: {
                loadingAnimation?: {
                    start: () => void;
                    stop: () => void;
                };
                [key: string]: unknown;
            };
            [key: string]: unknown;
        }
        hh_nutaku?: unknown;
        // Missing on the server's bare "Forbidden" page.
        jQuery?: unknown;
        // The game's texts in the page language.
        Phoenix?: {
            __: {
                DateTime: {
                    time_short_days: string;
                    time_short_hours: string;
                    time_short_min: string;
                    time_short_sec: string;
                };
            };
        };
        hh_prices?: Record<string, number>;
        HHTimers: unknown;
        is_cheat_click: unknown;
        league_tag: unknown;
        // Season-arena opponent array; consumers guard with Array.isArray.
        opponents: unknown;
        player_gems_amount?: Record<string, { amount: number } | undefined>;
        // First page of the market inventory. Only `armor` is read (by
        // heroArmor.ts); the remaining pages come from market_get_armor.
        player_inventory?: { armor?: unknown[]; [key: string]: unknown };
        // Only on /mythic-equipment-upgrade.html and
        // /girl-equipment-upgrade.html: the item that page is raising.
        // gearUpgradePage.ts reads its id and level for the upgrade runs.
        item_to_upgrade?: {
            id_member_armor?: number;
            // Worn items report only this one, and as a string.
            id_member_armor_equipped?: number | string;
            // The girls' page: the worn girl item.
            id_girl_armor_equipped?: number | string;
            level?: number;
            [key: string]: unknown;
        };
        season_sec_untill_event_end: number | undefined;
        seasonal_event_active: boolean;
        seasonal_time_remaining: number;
        mega_event_data: unknown;
        mega_event_theme?: string;
        penta_drill_data?: {
            cycle_data?: { seconds_until_event_end?: number; [key: string]: unknown };
            [key: string]: unknown;
        };
        // Penta drill pre-battle page: the teams of the player.
        hero_fighter?: { team?: { girls?: KKPentaDrillGirl[] }[] };
        // Penta drill arena: the player, and the teams.
        player_datas?: { team?: KKPentaDrillTeam[] };
        // Edit page of the penta drill teams.
        all_teams?: KKPentaDrillTeam[];
        availableGirls?: KKPentaDrillCandidate[];
        opponents_list: KKPentaDrillOpponents[] | undefined;
        mega_event_active: boolean;
        mega_event_time_remaining: number;
        server_now_ts?: number;
        id_girl?: number | string;
        girl_squad?: { remaining_ego_percent: number; [key: string]: unknown }[];
        teams_data: Record<string, {
            girls_ids: number[];
            girls: KKTeamGirl[];
            [key: string]: unknown;
        }>;
        //pop
        pop_list?: unknown[];
        pop_index?: number;
        love_raids: KKLoveRaid[] | undefined;
    }
}
