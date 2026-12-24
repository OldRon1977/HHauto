// index.ts - HHAuto entry point
//
// This is the Tampermonkey userscript entry point. It augments the
// global Window interface with game-specific properties that the script
// reads from the page context (via unsafeWindow), wires the injected
// dependencies that keep the modules out of import cycles, and calls
// hardened_start() once.
//
// hardened_start() installs the AJAX tracker, answers a "Forbidden" page
// (no jQuery) with a backed-off reload, and otherwise hands over to start(),
// which waits for the game's hero data with a bounded retry and reload and
// then sets up the menu, timers and auto-loop.

import { hardened_start, setDefaults, showUnknownGamePopup } from "./Service/StartService";
import { autoLoop, setBlockTick, setSeasonTarget } from "./Service/AutoLoop";
import { SeasonTargetRun } from "./Module/Events/SeasonTargetRun";
import { getBlockScheduler, buildRegistryAndOrder } from "./Service/BlockPipeline";
import { setPipelineRegistryProvider } from "./Service/PipelineOrderService";
import { setPachinkoAutoLoopKick } from "./Module/Pachinko";
import { setHeroAutoLoopKick } from "./Helper/HeroHelper";
import { setAutoLoopKick } from "./Service/AutoLoopKick";
import { setSetDefaultsRef } from "./Helper/StorageHelper";
import { setMenuPorts } from "./Helper/menu/MenuPorts";
import { ConfigHelper, setOnUnknownHost } from "./game/ConfigHelper";
import { getTextForUI } from "./Helper/LanguageHelper";
import { getStorageItem, getStoredValue, setStoredValue } from "./core/storage/storage";
import { HHStoredVarPrefixKey, HHStoredVars } from "./config/HHStoredVars";
import { isDisplayedHHPopUp } from "./Utils/HHPopup";
import { logHHAuto } from "./core/log/log";
import { KKLoveRaid } from "./model/KK/KKLoveRaid";
import { KKPentaDrillOpponents } from "./model/KK/KKPentaDrillOpponents";
import { KKHero } from "./model/KK/KKHero";
import { KKDailyGoal } from "./model/KK/kkDailyGoal";
import type { KKTeamGirl } from "./model/KK/KKTeamGirl";
import type { KKHaremGirl } from "./model/KK/KKHaremGirl";
import type { HHEventData } from "./model/HHEvent";

declare global {
    interface Window {
        // Game globals injected by the page, read via unsafeWindow. These
        // declarations only inform the TS compiler; the shapes are the
        // minimal subset the script actually reads (WART-001). Globals the
        // script only passes through or truth-tests stay `unknown` -- widen
        // to a real interface when a new property access appears.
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
        harem: unknown;
        has_contests_datas?: unknown;
        // Raw season-arena fighter payload; only forwarded into
        // BDSMHelper.getBdsmPlayersData.
        hero_data?: unknown;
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
        hh_prices: Record<string, number>;
        HHTimers: unknown;
        is_cheat_click: unknown;
        league_tag: unknown;
        // Season-arena opponent array; consumers guard with Array.isArray.
        opponents: unknown;
        player_gems_amount?: Record<string, { amount: number } | undefined>;
        // First page of the market inventory. Only `armor` is read (by
        // EquipmentGear); the remaining pages come from market_get_armor.
        player_inventory?: { armor?: unknown[]; [key: string]: unknown };
        // Only on /mythic-equipment-upgrade.html and
        // /girl-equipment-upgrade.html: the item that page is raising.
        // EquipmentGear reads its id and level to drive the run.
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

// Inject the autoLoop kick into Pachinko so it can restart the loop after a
// run without a static Module->Service import, which would close an import cycle.
setPachinkoAutoLoopKick(autoLoop);
// Same pattern for HeroHelper's page-not-ready retry (ARCH-001: the static
// HeroHelper -> AutoLoop import sat in 154 baseline cycles).
setHeroAutoLoopKick(autoLoop);
// The shared seam for every module that switches autoLoop off for an action
// and has to start it again: seven such static Module -> Service/AutoLoop
// imports sat in 32 of the baseline cycles (measured 84 with them, 52
// without). Pachinko and HeroHelper keep their own setters above -- they are
// already wired and tested, and moving them here removes no cycle.
setAutoLoopKick(autoLoop);
// And for StorageHelper's settings-reset path (ARCH-001: the static
// StorageHelper -> StartService import sat in 127 baseline cycles).
setSetDefaultsRef(setDefaults);
// game/ is below the popup and does not import it.
setOnUnknownHost(showUnknownGamePopup);

// Inject the block-scheduler tick into AutoLoop from the boot path (instead of
// a static AutoLoop->BlockPipeline import) to avoid an import cycle, in which
// a cycle can hand a module an uninitialised binding at load.
setBlockTick((ctx) => getBlockScheduler().tick(ctx));
// The season target, the same way (SeasonTargetRun -> Season ->
// ParanoiaService -> AutoLoop would close a cycle).
setSeasonTarget(SeasonTargetRun);
// Wire the Block-Order popup's registry provider (avoids a static
// PipelineOrderService->BlockPipeline import cycle).
setPipelineRegistryProvider(buildRegistryAndOrder);

// Inject the SCC-bound helpers the menu modules need. The menu/* files read
// these from MenuPorts instead of importing them statically, which keeps them
// as graph leaves and out of the circular-dependency baseline (WART-002).
// Wrapped in a function so the
// HHStoredVarPrefixKey reference is not evaluated at module top level.
function wireMenuPorts() {
    setMenuPorts({
        getTextForUI,
        getHHScriptVars: (id: string) => ConfigHelper.getHHScriptVars(id),
        getStoredValue,
        getStorageItem,
        setStoredValue,
        HHStoredVars,
        storedVarPrefix: HHStoredVarPrefixKey,
        logHHAuto,
        setDefaults,
        isDisplayedHHPopUp,
    });
}
wireMenuPorts();

hardened_start();