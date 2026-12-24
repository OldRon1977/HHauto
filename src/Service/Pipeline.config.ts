// Pipeline.config.ts -- Every action the script takes, as handler entries
// for the block pipeline.
//
// Defines the handler configuration types and one entry per action. The
// position in the `pipeline` array below is the default order (first element
// runs first); the player can reorder the blocks in the Block Order popup,
// within the constraints BlockPipeline declares.
//
// Used by: BlockPipeline.ts (adapts these entries into Blocks)
import { LeagueHelper } from "../Module/League";
import { EventModule } from "../Module/Events/EventModule";
import { Shop } from "../Module/Shop";
import { Booster } from "../Module/Booster";
import { LoveRaidManager } from "../Module/Events/LoveRaidManager";
import { Contest } from "../Module/Contest";
import { Missions } from "../Module/Missions";
import { Champion } from "../Module/Champion";
import { ClubChampion } from "../Module/ClubChampion";
import { SeasonalEvent } from "../Module/Events/Seasonal";
import { Bundles } from "../Module/Bundles";
import { DailyGoals } from "../Module/DailyGoals";
import { Labyrinth } from "../Module/Labyrinth";
import { LabyrinthAuto } from "../Module/LabyrinthAuto";
import { Harem } from "../Module/harem/Harem";
import { HaremSalary } from "../Module/harem/HaremSalary";
import { PlaceOfPower } from "../Module/PlaceOfPower";
import { GenericBattle } from "../Module/GenericBattle";
import { Troll } from "../Module/Troll";
import { Pachinko } from "../Module/Pachinko";
import { QuestHelper } from "../Module/Quest";
import { Season } from "../Module/Events/Season";
import { SultryMysteries } from "../Module/Events/SultryMysteries";
import { PentaDrill } from "../Module/PentaDrill";
import { Pantheon } from "../Module/Pantheon";
import { PathOfValue } from "../Module/Events/PathOfValue";
import { PathOfGlory } from "../Module/Events/PathOfGlory";
import { BossBang } from "../Module/Events/BossBang";
import { ConfigHelper } from "../Helper/ConfigHelper";
import { getHHVars } from "../Helper/HHHelper";
import { getStoredValue, setStoredValue, getStoredJSON, deleteStoredValue } from "../Helper/StorageHelper";
import { checkTimer, checkTimerMustExist, setTimer, getTimer, getSecondsLeft } from "../Helper/TimerHelper";
import { getLimitTimeBeforeEnd } from "../Helper/TimeHelper";
import { nowMs } from "../core/clock";
import { randomInterval } from "../core/random";
import { AdsService } from "./AdsService";
import { ParanoiaService } from "./ParanoiaService";
import { gotoPage } from "./PageNavigationService";
import { safeReload } from "./PageNavigationService";
import { getHHAjax } from "../Utils/Utils";
import { EventGirl } from "../model/EventGirl";
import { LoveRaid } from "../model/LoveRaid";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { logHHAuto } from "../Utils/LogUtils";
import { AutoLoopContext } from "./AutoLoopContext";
import { ModuleHandlerDescriptor } from "../model/IModule";
import { shouldRunStandardHandler } from "./AutoLoop.pure";
import { wouldFightWithPower } from "./AutoLoopActions";

/**
 * How a handler was meant to respond to higher-priority interrupts
 * ('always' / 'never'). BlockPipeline.toBlock does not carry it over, so the
 * block scheduler never sees it.
 */
type InterruptPolicy = 'always' | 'never';

/**
 * Result of a single pipeline step execution.
 */
type StepResult =
  // repeat: explicit slot-hold -- the scheduler re-runs the SAME step instead
  // of completing the run (passed through by BlockPipeline.applySlotHold,
  // issue #1796). Used where ctx.busy is not set but the block's session
  // must continue (league navigation, season inter-fight pause).
  // done: the step is finished and the run must complete, even though the
  // handler navigated (which the slot-hold rule would otherwise read as
  // "keep going"). Used where going home IS the end of the work.
  | { ok: true; repeat?: boolean; done?: boolean }
  | { ok: false; reason: string; retryable: boolean };

/**
 * A single step in a handler's execution chain.
 */
interface ChainStep {
  /** Human-readable step name for logging/debugging */
  name: string;
  /** Async function that performs the step. Receives the shared AutoLoop context. */
  fn: (ctx: AutoLoopContext) => Promise<StepResult>;
  /** Per-step timeout in ms. Handed on to the Block; the block scheduler does not read it. */
  timeoutMs?: number;
}

/**
 * Complete configuration for a pipeline handler.
 *
 * Execution order is determined by the position of this handler inside the
 * `pipeline` array. To reorder handlers, move the entry within that array.
 */
export interface HandlerConfig {
  /** Unique handler name (used as key in state maps) */
  name: string;
  /** Minimum milliseconds between two runs of this handler */
  minIntervalMs: number;
  /** Uninterruptible chain. BlockPipeline.toBlock does not carry it over, so it has no effect. */
  atomic: boolean;
  /** Response to HARD interrupts. Not carried over to the Block either; no effect. */
  interruptible: InterruptPolicy;
  /** Skip this handler if precondition returns false. Receives the shared AutoLoop context. */
  precondition: (ctx: AutoLoopContext) => boolean;
  /** Ordered list of steps to execute */
  steps: ChainStep[];
  /** Cleanup on a failed step. Not carried over to the Block; no effect. */
  onFailure?: (ctx: AutoLoopContext, failedStep: string, reason: string) => Promise<void>;
  /** Max total ms for the chain. Handed on to the Block; the block scheduler does not read it. */
  totalTimeoutMs?: number;
}

/**
 * True when the bot is currently on a quest or side-quest page. Used to let
 * navigating handlers (e.g. handleMissions) yield so they do not pull the bot
 * away from a quest mid-completion -- handleQuest needs several reload cycles
 * to act, and lastActionPerformed is reset on the idle tick in between
 * (AutoLoop), so it cannot protect the quest on its own.
 */
function isOnQuestPage(ctx: AutoLoopContext): boolean {
  return ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDQuest')
    || ctx.currentPage === 'side-quests';
}

/**
 * Build a HandlerConfig from a ModuleHandlerDescriptor -- the uniform
 * `name + action + isReady + execute` shape of the simple modules.
 *
 * The returned config is single-step. Its precondition is shouldRunStandardHandler
 * (AutoLoop.pure.ts):
 *   ctx.busy guard -> autoLoop guard -> competition guard -> lastActionPerformed
 *   guard -> isReady guard; the step then executes and sets ctx.busy /
 *   ctx.lastActionPerformed.
 *
 * The `lastActionPerformed` gate stays as the descriptor-level continuation:
 * the slot-hold rule does the same job with less machinery
 * (docs/decisions/ADR-006-nothing-bundled-nothing-split.md).
 */
function fromDescriptor(
  descriptor: ModuleHandlerDescriptor,
  opts: { minIntervalMs: number; atomic?: boolean; handlerName?: string; extraPrecondition?: (ctx: AutoLoopContext) => boolean },
): HandlerConfig {
  const atomic = opts.atomic ?? false;
  // The HandlerConfig.name becomes the block id: the key in
  // TK.pipelineLastRunAt, the cooldown and focus maps and the Block Order
  // list, and the name in the scheduler's log lines. Keep it short and
  // identifier-like (e.g. 'handleMissions'). It must NOT collide with the
  // descriptor.name, which is a user-facing log message ('Time to do
  // missions.'). The user message is logged inside step.fn via descriptor.name.
  // If opts.handlerName is omitted we fall back to descriptor.action so older
  // call sites keep a stable, dot-free key.
  const handlerName = opts.handlerName ?? descriptor.action;
  return {
    name: handlerName,
    minIntervalMs: opts.minIntervalMs,
    atomic,
    interruptible: atomic ? 'never' : 'always',
    precondition: (ctx) => {
      // Optional handler-specific gate evaluated BEFORE the standard guard.
      // Used e.g. to make navigating handlers yield while the bot is mid-way
      // through another module's multi-reload action (issue: handleMissions
      // navigating away from the quest page kept restarting handleQuest).
      if (opts.extraPrecondition && !opts.extraPrecondition(ctx)) return false;
      return shouldRunStandardHandler({
        ctxBusy: ctx.busy,
        autoLoopActive: getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) === "true",
        competitionActive: ctx.canCollectCompetitionActive,
        lastActionPerformed: ctx.lastActionPerformed,
        requiresAutoLoop: descriptor.requiresAutoLoop,
        requiresCompetition: descriptor.requiresCompetition,
        handlerAction: descriptor.action,
        isReady: descriptor.isReady(),
      });
    },
    steps: [{
      name: descriptor.action,
      fn: async (ctx): Promise<StepResult> => {
        try {
          logHHAuto(descriptor.name);
          const result = await descriptor.execute();
          ctx.busy = typeof result === 'boolean' ? result : true;
          ctx.lastActionPerformed = descriptor.action;
          return { ok: true };
        } catch (err) {
          return { ok: false, reason: String(err), retryable: true };
        }
      },
    }],
  };
}

// ---------------------------------------------------------------------------
//  Handler: handleEventParsing
//  Wraps: EventModule.parseEventPage()
// ---------------------------------------------------------------------------

/**
 * Event ids the home-page scan (parsePageForEventId, stored on ctx.eventIDs)
 * found but that are NOT yet in the registry. These are freshly started
 * events on their first visit: getStaleEventIDs() is registry-only and would
 * miss them, so without this the event page is never visited and event-parse
 * side effects (e.g. eventMythicGoing for the mythic fight) never run until
 * the user opens the page manually. Once parsed, the entry is registered and
 * the normal stale path takes over.
 */
function getEventIDsToVisit(ctx: AutoLoopContext): string[] {
  const ids = ctx.eventIDs || [];
  if (ids.length === 0) return [];
  try {
    const storedList = getStoredValue(HHStoredVarPrefixKey + TK.eventsList);
    const eventList = storedList ? JSON.parse(storedList) : {};
    return ids.filter(id => !Object.prototype.hasOwnProperty.call(eventList, id));
  } catch {
    // Unreadable registry: treat every discovered id as needing a visit.
    return ids;
  }
}

const handleEventParsing: HandlerConfig = {
  name: 'handleEventParsing',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    // Events feature must be enabled
    if (ConfigHelper.getHHScriptVars('isEnabledEvents', false) !== true) return false;

    // Suppress event-page navigation while handleTrollBattle is waiting
    // for an energy refill on a path that needs the same event data
    // (issue #1700, #1708). Re-evaluating the event page every tick in
    // that state collided with handleLeague and produced the ping-pong
    // loop between event.html and leagues.html.
    if (getStoredValue(HHStoredVarPrefixKey + TK.trollWaitForEnergy) === 'true') return false;

    // Trigger if at least one stale registry event exists, OR if the
    // home-page scan (EventModule.parsePageForEventId -> ctx.eventIDs)
    // found an enabled event that is not yet in the registry. The latter
    // is the FIRST visit of a freshly started event: it has no registry
    // entry yet, so getStaleEventIDs() (registry-only) returns nothing and
    // the event page would never be visited -- which is exactly why a
    // live mythic event did not start fighting until the user opened the
    // event page manually (it sets eventMythicGoing, the timer the mythic
    // fight in handleTrollBattle gates on). ctx.eventIDs only contains
    // ids for which EventModule.checkEvent() is true (enabled + stale or
    // brand-new), so once parsed the entry lands in the registry and the
    // normal stale mechanism takes over -- no per-tick ping-pong.
    if (getStaleEventIDs().length > 0) return true;
    return getEventIDsToVisit(ctx).length > 0;
  },
  steps: [
    {
      name: 'parseEvents',
      fn: async (ctx): Promise<StepResult> => {
        try {
          // precondition + fn must agree on the selection: parsing any
          // non-stale event would leave the original stale event untouched,
          // so the precondition would keep firing on the next tick (issue
          // #1673). Prefer a stale registry event; fall back to a freshly
          // discovered (not-yet-registered) event id from the home-page scan.
          const staleIDs = getStaleEventIDs();
          const target = staleIDs.length > 0 ? staleIDs[0] : getEventIDsToVisit(ctx)[0];
          if (!target) {
            return { ok: true }; // nothing to parse
          }
          await EventModule.parseEventPage(target);
          return { ok: true };
        } catch (err) {
          return { ok: false, reason: String(err), retryable: true };
        }
      },
      timeoutMs: 15_000,
    },
  ],
  totalTimeoutMs: 20_000,
};

/**
 * Return the IDs of all unfinished events whose `next_refresh` is missing,
 * non-finite, or already in the past, plus a mythic event whose next wave is
 * due: the girl is back on her troll then, and next_refresh can still be an
 * hour away. Exported for direct unit testing in Pipeline.config.spec.ts.
 *
 * Only the mythic wave timer counts here. MythicEvent.parse clears it on every
 * visit, so it cannot call for a second one. The collect and shop timers that
 * EventModule.checkEvent also looks at stay expired while their setting is
 * off, and would reload the event page on every tick.
 *
 * On an unexpected storage shape this returns a single sentinel ID, so the
 * caller still triggers a parse cycle.
 *
 * Expired-event side effect: entries whose `seconds_before_end` is in the
 * past are events the game does not host any more. parseEventPage cannot refresh
 * them (the in-game tab has been replaced by a successor or removed
 * entirely), so they would stay stale forever and drive
 * handleEventParsing into a permanent reload loop (#1738).
 * pruneExpiredEvents() removes them from the registry
 * BEFORE this filter runs so the loop terminates and storage stays
 * bounded.
 */
export function getStaleEventIDs(now: number = nowMs()): string[] {
  try {
    const storedList = getStoredValue(HHStoredVarPrefixKey + TK.eventsList);
    const eventList = storedList ? JSON.parse(storedList) : {};
    pruneExpiredEvents(eventList, now);
    const mythicWaveDue = getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === 'true'
      && checkTimerMustExist('eventMythicNextWave');
    return Object.keys(eventList).filter(id => {
      const ev = eventList[id];
      if (!ev || ev.isCompleted) return false;
      if (ev.isMythic && mythicWaveDue) return true;
      const nextRefresh = Number(ev.next_refresh);
      return !Number.isFinite(nextRefresh) || nextRefresh <= now;
    });
  } catch {
    // Unexpected storage shape: pretend a parse is needed so we don't
    // accidentally skip a refresh cycle. The actual parseEventPage call
    // tolerates an empty/garbage tab via its own "global" fallback.
    return ['__parse_error__'];
  }
}

/**
 * Drop event registry entries whose game-side end has already passed
 * (`seconds_before_end <= now`). Such entries cannot be refreshed by
 * parseEventPage (the in-game tab is gone), so leaving them in the
 * registry would keep handleEventParsing.precondition firing forever
 * (issue #1738).
 *
 * Mutates the input map AND persists the pruned shape so the next
 * read sees the cleaned state. Exported for direct unit testing in
 * Pipeline.config.spec.ts.
 *
 * Defensive: an entry without `seconds_before_end`, or with a
 * non-finite value, is left in place. parseEventPage handles those
 * via its existing "ERROR: No event Id found" path on the next visit.
 */
export function pruneExpiredEvents(eventList: Record<string, any>, now: number): void {
  let mutated = false;
  for (const id of Object.keys(eventList)) {
    const ev = eventList[id];
    if (!ev) continue;
    const end = Number(ev.seconds_before_end);
    if (Number.isFinite(end) && end <= now) {
      delete eventList[id];
      mutated = true;
    }
  }
  if (mutated) {
    if (Object.keys(eventList).length === 0) {
      deleteStoredValue(HHStoredVarPrefixKey + TK.eventsList);
    } else {
      setStoredValue(HHStoredVarPrefixKey + TK.eventsList, JSON.stringify(eventList));
    }
  }
}

// ---------------------------------------------------------------------------
//  Handler: handleLeague
//  Wraps: LeagueHelper.isTimeToFight() + LeagueHelper.doLeagueBattle()
// ---------------------------------------------------------------------------

const handleLeague: HandlerConfig = {
  name: 'handleLeague',
  // Aligned with the short setTimer('nextLeaguesTime') value used in
  // LeagueHelper.doLeagueBattle when energy remains after a batch.
  // A larger block cool-down would silently extend the gap and
  // defeat the purpose of the short setTimer (the user wants the bot
  // to chain through all 15 battles, like a human emptying the league
  // tab in one sitting).
  minIntervalMs: 2_000,
  atomic: true,
  interruptible: 'never',
  precondition: (ctx) => {
    // Trigger logic in full -- every gate here, none left inside step.fn:
    //
    //   1. League auto-mode active and feature enabled at all?
    //   2. Bot not currently mid-action on a different module (the
    //      lastActionPerformed guard, kept out of step.fn so the chain does
    //      not fire just to log a skip).
    //   3. Either ready to fight (energy + threshold + booster check) OR
    //      the cool-down timer has expired and the pInfo display still needs
    //      a default timer value -- without it pInfo stays on 'No timer',
    //      because every setTimer path sits behind a fight.
    //
    // handleLeague is deliberately NOT gated on trollWaitForEnergy (#1708):
    // league uses challenge tokens, which have nothing to do with troll
    // combativity. LeagueHelper.isTimeToFight() already checks challenge
    // energy and minIntervalMs caps re-entry, so gating on the troll pool
    // would block league fights the user has the energy for.
    // handleEventParsing is gated separately -- at a 2 s cadence it is the
    // one that drives the ping-pong (#1700).
    if (!LeagueHelper.isAutoLeagueActivated()) return false;
    const lastAction = ctx.lastActionPerformed;
    if (lastAction !== 'none' && lastAction !== 'league') return false;
    return LeagueHelper.isTimeToFight() || checkTimer('nextLeaguesTime');
  },
  steps: [
    {
      name: 'doLeagueBattleOrTimer',
      fn: async (ctx): Promise<StepResult> => {
        try {
          if (LeagueHelper.isTimeToFight()) {
            LeagueHelper.doLeagueBattle();
            ctx.lastActionPerformed = 'league';
            // Slot-hold (issue #1796): doLeagueBattle arms nextLeaguesTime on
            // every stop decision (no power, no valid targets, demote guard,
            // league end). No timer armed means the league session continues
            // (a navigation home->leaderboard is under way) -- keep the run so
            // no other block interleaves. checkTimer() is true while NO timer
            // is pending.
            //
            // But NOT on the league-battle result page: there doLeagueBattle is
            // a no-op that arms no timer, so checkTimer stays true and the hold
            // would repeat forever, starving handleGenericBattle (later in the
            // pipeline) which parses the result and navigates on -- the script
            // then freezes on the result panel after one fight (#1796).
            // handleSeason excludes its own battle page for the same reason.
            if (checkTimer('nextLeaguesTime')
                && ctx.currentPage !== ConfigHelper.getHHScriptVars('pagesIDLeagueBattle')) {
              return { ok: true, repeat: true };
            }
            return { ok: true };
          }
          // Fight not possible right now (energy below threshold,
          // booster missing, etc.). Refresh the cool-down timer so the
          // pInfo display can show the next refresh time instead of
          // 'No timer'. Default fallback when the game has not yet
          // reported a next_refresh_ts is the same 15-17 min window
          // doLeagueBattle uses for similar idle paths.
          const next_refresh = Number(getHHVars('Hero.energies.challenge.next_refresh_ts'));
          if (Number.isFinite(next_refresh) && next_refresh > 0) {
            setTimer('nextLeaguesTime', randomInterval(next_refresh + 10, next_refresh + 180));
          } else {
            setTimer('nextLeaguesTime', randomInterval(15 * 60, 17 * 60));
          }
          return { ok: true };
        } catch (err) {
          return { ok: false, reason: String(err), retryable: true };
        }
      },
      timeoutMs: 25_000,
    },
  ],
  onFailure: async (_ctx, failedStep: string, reason: string): Promise<void> => {
    logHHAuto('[Pipeline] handleLeague failed at ' + failedStep + ': ' + reason);
  },
  totalTimeoutMs: 30_000,
};

// ---------------------------------------------------------------------------
//  Handler: handleShop
//  Logs and updates the shop only when the inner trigger matches: either the shop cool-down timer has elapsed, or the
//  cached character level is below the current hero level, which signals a
//  level-up that should refresh the shop offers.
// ---------------------------------------------------------------------------

const handleShop: HandlerConfig = {
  name: 'handleShop',
  // Cool-down for the pipeline scheduler. The Shop module also keeps its
  // own internal nextShopTime timer; both must elapse before a real shop
  // navigation happens. 5_000 ms keeps the handler responsive without
  // burning a tick slot every second.
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledShop', false) !== true) return false;
    if (!Shop.isTimeToCheckShop()) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'shop') return false;
    // The inner trigger belongs in the precondition, not in the step: the
    // scheduler logs "Starting" and bumps the cool-down on every step.fn call,
    // even a silent one, which turns a precondition-true / inner-false
    // combination into a 5-second spam loop for as long as
    // Shop.isTimeToCheckShop() stays true (the updateMarket and
    // needBoosterStatusFromStore flags persist until the shop is scraped).
    // Initialise the cached level on the first call; without it the
    // level-vs-stored comparison below always fires on a fresh install.
    if (getStoredValue(HHStoredVarPrefixKey + TK.charLevel) === undefined) {
      setStoredValue(HHStoredVarPrefixKey + TK.charLevel, 0);
    }
    const timerReady = checkTimer('nextShopTime');
    const levelChanged = getStoredValue(HHStoredVarPrefixKey + TK.charLevel) < getHHVars('Hero.infos.level');
    if (!timerReady && !levelChanged) return false;
    return true;
  },
  steps: [{
    name: 'updateShop',
    fn: async (ctx) => {
      try {
        logHHAuto('Time to check shop.');
        const result = Shop.updateShop();
        ctx.busy = result === true;
        ctx.lastActionPerformed = 'shop';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

// ---------------------------------------------------------------------------
//  Handler: handleAutoEquipBoosters
//  Auto-equips legendary boosters when slots are empty/expired and the user
//  opted in, and fills free mythic slots from the priority list.
// ---------------------------------------------------------------------------

const handleAutoEquipBoosters: HandlerConfig = {
  name: 'handleAutoEquipBoosters',
  // Boosters can expire mid-session; keep the scheduler cool-down short so
  // the next eligible tick reacts quickly. The internal Booster timer (and
  // the boosterStatus freshness stamp) handles longer waits.
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    // Runs when either the normal-slot auto-equip is on, or the mythic-slot
    // priority list is non-empty (both handled by autoEquipBoosters).
    const normalOn = getStoredValue(HHStoredVarPrefixKey + SK.autoEquipBoosters) === 'true';
    const mythicOn = Booster.parseMythicBoosterList().length > 0;
    if (!normalOn && !mythicOn) return false;
    if (!checkTimer('nextAutoEquipBoosterTime')) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    // No lastActionPerformed gate here: equipping does not navigate.
    return true;
  },
  steps: [{
    name: 'autoEquipBoosters',
    fn: async (ctx) => {
      try {
        const equipped = await Booster.autoEquipBoosters();
        if (equipped) {
          ctx.busy = true;
          ctx.lastActionPerformed = 'autoEquipBoosters';
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

// ---------------------------------------------------------------------------
//  Handlers built with fromDescriptor.
//  Each one is a one-step wrapper around a ModuleHandlerDescriptor. isReady
//  captures both the outer and the inner trigger: split between precondition
//  and step.fn, the block would start a run whose step then does nothing.
//  Each carries a minIntervalMs sized to the module's tick frequency.
// ---------------------------------------------------------------------------

const handleLoveRaid = fromDescriptor({
  name: "Time to go and check raids.",
  action: "loveraid",
  requiresCompetition: true,
  isReady: () => LoveRaidManager.isAnyActivated() && checkTimer('nextLoveRaidTime'),
  execute: () => LoveRaidManager.parse(),
}, { minIntervalMs: 5_000, handlerName: "handleLoveRaid" });

const handleContest = fromDescriptor({
  name: "Time to get contest rewards.",
  action: "contest",
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledContest", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoContest) === "true"
    && (checkTimer('nextContestCollectTime') || unsafeWindow.has_contests_datas || Contest.getClaimsButton().length > 0),
  execute: () => Contest.run(),
}, { minIntervalMs: 5_000, handlerName: "handleContest" });

const handleMissions = fromDescriptor({
  name: "Time to do missions.",
  action: "mission",
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledMission", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoMission) === "true"
    && checkTimer('nextMissionTime'),
  execute: () => Missions.run(),
}, {
  minIntervalMs: 5_000,
  handlerName: "handleMissions",
  // Yield while the bot is on a quest page and auto-quest is enabled.
  // handleMissions sits early in the pipeline and would otherwise navigate
  // missions<-quest every other tick, restarting handleQuest before it can
  // act (the quest needs multiple reloads; lastActionPerformed='quest' is
  // reset on the idle tick in between). Only blocks when there is a quest to
  // do -- if auto-quest is off, missions runs normally even on a quest page.
  extraPrecondition: (ctx) => {
    if (!isOnQuestPage(ctx)) return true;
    const autoQuest = getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) === 'true';
    const autoSideQuest = ConfigHelper.getHHScriptVars('isEnabledSideQuest', false)
      && getStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest) === 'true';
    return !(autoQuest || autoSideQuest);
  },
});

// Reward-ad clicker (issue #1746). Home-page only; clicks a whitelisted
// "Try it now" tile, closes the ad tab it opens and confirms "Get the reward".
// runAdCycle arms nextAdsTime on every exit path, so the isReady checkTimer
// gate rate-limits re-entry -- no unbounded retry. Returns true when it acted,
// so the applySlotHold wrapper (BlockPipeline.toBlock) keeps the slot for the
// single-step cycle before releasing it once the timer is armed.
//
// The block sits in the low-cost/high-yield group near the front of the
// pipeline: a reward ad is a few kobans for one click and the game usually
// offers it once a day, so it must not wait behind the long battle blocks.
// From the tail of the pipeline an ad waits minutes for its click: a long
// block such as handleLabyrinth holds the slot across every page change and
// releases it only on "nothing left to do", and the block scheduler never
// preempts a running block.
//
// hasAdWork() is what makes the early position safe: the block claims a slot
// only when a visible ad button (or our own pending reward confirm) is on the
// page, instead of interrupting a running block on every Home tick to log
// "no reward ad on the page".
const handleKobanAds = fromDescriptor({
  name: "Time to check reward ads.",
  action: "ads",
  isReady: () => AdsService.isAdClickActivated() && checkTimer('nextAdsTime'),
  execute: () => AdsService.runAdCycle(),
}, {
  minIntervalMs: 5_000,
  handlerName: "handleKobanAds",
  // The reward-ad tiles live on the Home page only, and only an ad that is
  // actually there is worth a slot.
  extraPrecondition: (ctx) => ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDHome')
    && AdsService.hasAdWork(),
});

const handleChampion = fromDescriptor({
  name: "Time to check on champions!",
  action: "champion",
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledChamps", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoChamps) === "true"
    && checkTimer('nextChampionTime'),
  execute: () => Champion.doChampionStuff(),
}, { minIntervalMs: 5_000, handlerName: "handleChampion" });

const handleClubChampion = fromDescriptor({
  name: "Time to check on club champion!",
  action: "clubChampion",
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledClubChamp", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoClubChamp) === "true"
    && checkTimer('nextClubChampionTime'),
  execute: () => ClubChampion.doClubChampionStuff(),
}, { minIntervalMs: 5_000, handlerName: "handleClubChampion" });

const handleSeasonalFreeCard = fromDescriptor({
  name: "Time to go and check SeasonalEvent to buy free card.",
  action: "seasonal",
  requiresCompetition: true,
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledSeasonalEvent", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonalBuyFreeCard) === "true"
    && checkTimer('nextSeasonalCardCollectTime'),
  execute: () => SeasonalEvent.goAndCollectFreeCard(),
}, { minIntervalMs: 5_000, handlerName: "handleSeasonalFreeCard" });

const handleSeasonalRankCollect = fromDescriptor({
  name: "Time to go and check SeasonalEvent for collecting rank reward.",
  action: "seasonal",
  requiresCompetition: true,
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledSeasonalEvent", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonalEventCollect) === "true"
    && checkTimer('nextMegaEventRankCollectTime'),
  execute: () => SeasonalEvent.goAndCollectMegaEventRankRewards(),
}, { minIntervalMs: 5_000, handlerName: "handleSeasonalRankCollect" });

const handleFreeBundles = fromDescriptor({
  name: "Time to go and check Free Bundles for collecting reward.",
  action: "bundle",
  requiresCompetition: true,
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledFreeBundles", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoFreeBundlesCollect) === "true"
    && checkTimer('nextFreeBundlesCollectTime'),
  execute: () => { Bundles.goAndCollectFreeBundles(); },
}, { minIntervalMs: 5_000, handlerName: "handleFreeBundles" });

const handleDailyGoals = fromDescriptor({
  name: "Time to go and check daily Goals for collecting reward.",
  action: "dailyGoals",
  requiresCompetition: true,
  isReady: () => ConfigHelper.getHHScriptVars("isEnabledDailyGoals", false)
    && getStoredValue(HHStoredVarPrefixKey + SK.autoDailyGoalsCollect) === "true"
    && checkTimer('nextDailyGoalsCollectTime'),
  execute: () => DailyGoals.goAndCollect(),
}, { minIntervalMs: 5_000, handlerName: "handleDailyGoals" });

const handleLabyrinth = fromDescriptor({
  name: "Time to check on labyrinth.",
  action: "labyrinth",
  requiresCompetition: true,
  isReady: () => getStoredValue(HHStoredVarPrefixKey + SK.autoLabyrinth) === "true"
    && Labyrinth.isEnabled()
    && checkTimer('nextLabyrinthTime'),
  execute: () => (new LabyrinthAuto).run(),
}, { minIntervalMs: 5_000, handlerName: "handleLabyrinth" });

// ---------------------------------------------------------------------------
//  Handlers that do not fit the fromDescriptor shape. Each one
//  keeps its full logic in step.fn, with all gates in the precondition.
//
//  handleMythicWave is deliberately absent. Its only effect was setting
//  ctx.lastActionPerformed = "troll" in the same tick to grant
//  handleTrollBattle a slot reservation. The scheduler picks one handler per
//  tick, so the reservation has no destination -- and handleTrollBattle's own
//  gate already accepts lastActionPerformed = "none" anyway.
// ---------------------------------------------------------------------------

const handleHaremSize: HandlerConfig = {
  name: 'handleHaremSize',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    // Below the ten-girl gate the count is a decision -- PlaceOfPower.isEnabled
    // and PathOfAttraction.isEnabled read it -- and a young account crosses it
    // in hours, while nothing else on the run's path carries the girl list.
    // Measured 2026-09-09: the cached count held 3 for a whole session while
    // the account owned 13, and the weekly timer would have kept both features
    // shut for a week. Above the gate the number decides nothing, so the weekly
    // walk to the waifu page stands.
    const cachedGirls = getStoredJSON(HHStoredVarPrefixKey + TK.HaremSize, { count: 0 }).count || 0;
    const haremSizeExpiry = cachedGirls < ConfigHelper.getHHScriptVars('HaremSizeGate')
      ? ConfigHelper.getHHScriptVars('HaremSizeGateExpirationSecs')
      : ConfigHelper.getHHScriptVars('HaremMaxSizeExpirationSecs');
    if (!Harem.HaremSizeNeedsRefresh(haremSizeExpiry)) return false;
    if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDWaifu')) return false;
    if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDEditTeam')) return false;
    if (ctx.lastActionPerformed !== 'none') return false;
    return true;
  },
  steps: [{
    name: 'gotoWaifu',
    fn: async (ctx) => {
      try {
        ctx.busy = gotoPage(ConfigHelper.getHHScriptVars('pagesIDWaifu'));
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handlePlaceOfPower: HandlerConfig = {
  name: 'handlePlaceOfPower',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (!PlaceOfPower.isActivated()) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pop') return false;
    const popToStart = getStoredJSON(HHStoredVarPrefixKey + TK.PopToStart, []);
    if (popToStart.length === 0 && !checkTimer('minPowerPlacesTime')) return false;
    return true;
  },
  steps: [{
    name: 'doPoP',
    fn: async (ctx) => {
      try {
        let popToStart = getStoredJSON(HHStoredVarPrefixKey + TK.PopToStart, []);
        const popToStartExist = getStoredValue(HHStoredVarPrefixKey + TK.PopToStart) ? true : false;
        if (!popToStartExist) {
          logHHAuto('Go and collect pop');
          ctx.busy = await PlaceOfPower.collectAndUpdate();
        }
        const indexes = (getStoredValue(HHStoredVarPrefixKey + SK.autoPowerPlacesIndexFilter) as string).split(';');
        popToStart = getStoredJSON(HHStoredVarPrefixKey + TK.PopToStart, []);
        for (const pop of popToStart) {
          if (ctx.busy === false && !indexes.includes(String(pop))) {
            logHHAuto('PoP is no longer in list :' + pop + ' removing it from start list.');
            PlaceOfPower.removePopFromPopToStart(pop);
          }
        }
        popToStart = getStoredJSON(HHStoredVarPrefixKey + TK.PopToStart, []);
        for (const index of indexes) {
          if (ctx.busy === false && (popToStart as number[]).includes(Number(index))) {
            logHHAuto('Time to do PowerPlace' + index + '.');
            ctx.busy = await PlaceOfPower.doPowerPlacesStuff(index);
            ctx.lastActionPerformed = 'pop';
          }
        }
        if (ctx.busy === false) {
          popToStart = getStoredJSON(HHStoredVarPrefixKey + TK.PopToStart, []);
          if (popToStart.length === 0) {
            deleteStoredValue(HHStoredVarPrefixKey + TK.PopToStart);
            ctx.busy = gotoPage(ConfigHelper.getHHScriptVars('pagesIDHome'));
            // Nothing left to start: the walk home is the end of this block,
            // not a step of it. Say so, or the slot-hold rule holds the run
            // and the next tick throws it away.
            return { ok: true, done: true };
          }
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

/**
 * Battle-result pages handled by handleGenericBattle (GenericBattle.doBattle).
 * On these pages the post-fight reward popup must be parsed
 * (RewardHelper.ObserveAndGetGirlRewards) so girl/raid shard progress is written
 * back to storage. handleTrollBattle runs earlier in the pipeline and has no
 * page guard, so it must explicitly yield these pages -- otherwise doBossBattle()
 * navigates away ("Navigating to chosen Troll") before the reward is read, the
 * raid girl's shard count never reaches 100, and getRaidToFight never clears the
 * selector: an endless troll fight loop on an already-won raid girl (issue #1740).
 */
function isGenericBattleResultPage(currentPage: string): boolean {
  const battlePages = [
    ConfigHelper.getHHScriptVars('pagesIDLeagueBattle'),
    ConfigHelper.getHHScriptVars('pagesIDTrollBattle'),
    ConfigHelper.getHHScriptVars('pagesIDSeasonBattle'),
    // pvp-arena: the page the game shows season fights on since July 2026.
    ConfigHelper.getHHScriptVars('pagesIDPvpArena'),
    ConfigHelper.getHHScriptVars('pagesIDPentaDrillBattle'),
    ConfigHelper.getHHScriptVars('pagesIDPantheonBattle'),
    ConfigHelper.getHHScriptVars('pagesIDLabyrinthBattle'),
  ];
  return battlePages.includes(currentPage);
}

const handleGenericBattle: HandlerConfig = {
  name: 'handleGenericBattle',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    return isGenericBattleResultPage(ctx.currentPage);
  },
  steps: [{
    name: 'doBattle',
    fn: async (ctx) => {
      try {
        ctx.busy = true;
        GenericBattle.doBattle();
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

/**
 * What handleTrollBattle would do this tick: fight, or nothing. Reads the
 * settings, the energy, the event and raid girls; writes nothing. Used by the
 * precondition, so an idle block is not started at all, and again by the step,
 * which acts on a fresh answer.
 */
interface TrollDecision {
  shouldFight: boolean;
  /** No fight only for lack of energy: what the wait-marker records. */
  waitForEnergy: boolean;
  threshold: number;
  runThreshold: number;
  humanLikeRun: boolean;
  /** Says in the log why fights are not bought, where buying them is on. */
  logRefusedPurchase: () => void;
}

function decideTrollFight(ctx: AutoLoopContext): TrollDecision {
  const threshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollThreshold)) || 0;
  const runThreshold = Number(getStoredValue(HHStoredVarPrefixKey + SK.autoTrollRunThreshold)) || 0;
  const humanLikeRun = getStoredValue(HHStoredVarPrefixKey + TK.TrollHumanLikeRun) === 'true';
  const energyAboveThreshold = humanLikeRun && ctx.currentPower > threshold || ctx.currentPower > Math.max(threshold, runThreshold - 1);
  const eventGirl: EventGirl = EventModule.getEventGirl();
  const eventMythicGirl: EventGirl = EventModule.getEventMythicGirl();
  const allTrollRaids = LoveRaidManager.isAnyActivated() ? LoveRaidManager.getTrollRaids() : [];
  const raidStarsFiltered = LoveRaidManager.filterByRaidStars(allTrollRaids);
  const raidStarsRaid: LoveRaid = LoveRaidManager.getRaidStarsRaidToFight(raidStarsFiltered) as LoveRaid;
  const loveRaid: LoveRaid = LoveRaidManager.isActivated()
    ? LoveRaidManager.getRaidToFight(allTrollRaids)
    : undefined as any;

  const shouldFight =
    (
      getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === 'true'
      && ctx.currentPower >= Number(getStoredValue(HHStoredVarPrefixKey + TK.battlePowerRequired))
      && ctx.currentPower > 0
      && (energyAboveThreshold || getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest) === 'true')
    )
    || (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === 'true' && ctx.currentPower > 0 && ParanoiaService.checkParanoiaSpendings('fight') > 0)
    || (
      (eventMythicGirl.girl_id && eventMythicGirl.is_mythic && getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === 'true')
      && (ctx.currentPower > 0 || Troll.canBuyFight(eventMythicGirl, false).canBuy)
    )
    || (
      (raidStarsRaid?.id_girl)
      && (
        getStoredValue(HHStoredVarPrefixKey + SK.autoTrollLoveRaidByPassThreshold) === 'true'
          ? (ctx.currentPower > 0 || Troll.canBuyFightForRaid(raidStarsRaid, false).canBuy)
          : (energyAboveThreshold || Troll.canBuyFightForRaid(raidStarsRaid, false).canBuy)
      )
    )
    || (
      (eventGirl.girl_id && !eventGirl.is_mythic && getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === 'true')
      && (energyAboveThreshold || Troll.canBuyFight(eventGirl, false).canBuy)
    )
    || (
      (LoveRaidManager.isActivated() && loveRaid?.id_girl)
      && (
        getStoredValue(HHStoredVarPrefixKey + SK.autoTrollLoveRaidByPassThreshold) === 'true'
          ? (ctx.currentPower > 0 || Troll.canBuyFightForRaid(loveRaid, false).canBuy)
          : (energyAboveThreshold || Troll.canBuyFightForRaid(loveRaid, false).canBuy)
      )
    );


  const waitForEnergy = !shouldFight && ctx.currentPower === 0
    && wouldFightWithPower(eventGirl, eventMythicGirl, raidStarsRaid, loveRaid);
  const logRefusedPurchase = () => {
    if (eventMythicGirl.girl_id) Troll.canBuyFight(eventMythicGirl);
    if (eventGirl.girl_id) Troll.canBuyFight(eventGirl);
    if (raidStarsRaid?.id_girl) Troll.canBuyFightForRaid(raidStarsRaid);
    if (loveRaid?.id_girl && loveRaid.id_girl !== raidStarsRaid?.id_girl) Troll.canBuyFightForRaid(loveRaid);
  };
  return { shouldFight: Boolean(shouldFight), waitForEnergy, threshold, runThreshold, humanLikeRun, logRefusedPurchase };
}

/**
 * The idle half of handleTrollBattle: record the wait-marker and end a
 * human-like run. Writes only what changed -- the precondition calls this on
 * every tick the block stays idle.
 */
function applyIdleTrollMarkers(decision: TrollDecision): void {
  const marker = decision.waitForEnergy ? 'true' : 'false';
  if (getStoredValue(HHStoredVarPrefixKey + TK.trollWaitForEnergy) !== marker) {
    setStoredValue(HHStoredVarPrefixKey + TK.trollWaitForEnergy, marker);
    if (decision.waitForEnergy) {
      logHHAuto('Troll fight pending: waiting for energy refill.');
      decision.logRefusedPurchase();
    }
  }
  if (getStoredValue(HHStoredVarPrefixKey + TK.TrollHumanLikeRun) === 'true') {
    setStoredValue(HHStoredVarPrefixKey + TK.TrollHumanLikeRun, 'false');
  }
}

// An idle answer is kept for the block's minIntervalMs, so the decision is not
// recomputed more often than the block used to run; a fight is never delayed.
const TROLL_IDLE_RECHECK_MS = 4_000;
let trollIdleUntil = 0;

/** Tests only: forget the cached idle answer. */
export function _resetTrollIdleCacheForTests(): void { trollIdleUntil = 0; }

const handleTrollBattle: HandlerConfig = {
  name: 'handleTrollBattle',
  // The precondition asks whether there is a fight to do (decideTrollFight)
  // and keeps the block from starting when there is not. Before, the block
  // started every 4 s on a live session only to find the energy below the
  // threshold and no event or raid girl: about 9,000 idle runs in twelve
  // hours, two thirds of the debug log, measured on two user logs. The idle
  // side effects (wait-marker, end of a human-like run) are written by the
  // precondition instead (applyIdleTrollMarkers).
  minIntervalMs: 4_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (!Troll.isTrollFightActivated()) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    // Yield battle-result pages to handleGenericBattle so the post-fight reward
    // popup is parsed and raid girl shards are written back (issue #1740).
    if (isGenericBattleResultPage(ctx.currentPage)) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'troll' && ctx.lastActionPerformed !== 'quest') return false;
    if (nowMs() < trollIdleUntil) return false;
    const decision = decideTrollFight(ctx);
    if (!decision.shouldFight) {
      applyIdleTrollMarkers(decision);
      trollIdleUntil = nowMs() + TROLL_IDLE_RECHECK_MS;
      return false;
    }
    return true;
  },
  steps: [{
    name: 'trollBattleOrWait',
    fn: async (ctx) => {
      try {
        // Always clear the troll wait-marker up-front (issue #1708 / #1700).
        // Only the wait-branch below sets it back to "true" when this tick
        // decides to wait for an energy refill. Doing the clear unconditionally
        // avoids a stale marker when the user disables auto-troll mid-wait.
        setStoredValue(HHStoredVarPrefixKey + TK.trollWaitForEnergy, 'false');

        const decision = decideTrollFight(ctx);
        const { shouldFight, threshold, runThreshold, humanLikeRun } = decision;

        if (shouldFight) {
          logHHAuto('Troll:', { threshold: threshold, runThreshold: runThreshold, TrollHumanLikeRun: humanLikeRun });
          setStoredValue(HHStoredVarPrefixKey + TK.battlePowerRequired, '0');
          ctx.busy = true;
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) !== 'true' || (getStoredValue(HHStoredVarPrefixKey + TK.questRequirement) as string)[0] !== 'P') {
            ctx.busy = await Troll.doBossBattle();
            if (ctx.busy) ctx.lastActionPerformed = 'troll';
          } else if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === 'true') {
            logHHAuto('AutoBattle disabled for power collection for AutoQuest.');
            (document.getElementById('autoTrollBattle') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle, 'false');
            ctx.busy = false;
          } else {
            ctx.busy = await Troll.doBossBattle();
            if (ctx.busy) ctx.lastActionPerformed = 'troll';
          }
        } else {
          applyIdleTrollMarkers(decision);
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};


const handlePachinko: HandlerConfig = {
  name: 'handlePachinko',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.autoFreePachinko) !== 'true') return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pachinko') return false;
    const myth = ConfigHelper.getHHScriptVars('isEnabledMythicPachinko', false) && checkTimer('nextPachinko2Time');
    const great = ConfigHelper.getHHScriptVars('isEnabledGreatPachinko', false) && checkTimer('nextPachinkoTime');
    const equip = ConfigHelper.getHHScriptVars('isEnabledEquipmentPachinko', false) && checkTimer('nextPachinkoEquipTime');
    return myth || great || equip;
  },
  steps: [{
    name: 'fetchPachinko',
    fn: async (ctx) => {
      try {
        if (ctx.busy === false && ConfigHelper.getHHScriptVars('isEnabledMythicPachinko', false) && checkTimer('nextPachinko2Time')) {
          logHHAuto('Time to fetch Mythic Pachinko.');
          ctx.busy = await Pachinko.getMythicPachinko();
          ctx.lastActionPerformed = 'pachinko';
        }
        if (ctx.busy === false && ConfigHelper.getHHScriptVars('isEnabledGreatPachinko', false) && checkTimer('nextPachinkoTime')) {
          logHHAuto('Time to fetch Great Pachinko.');
          ctx.busy = await Pachinko.getGreatPachinko();
          ctx.lastActionPerformed = 'pachinko';
        }
        if (ctx.busy === false && ConfigHelper.getHHScriptVars('isEnabledEquipmentPachinko', false) && checkTimer('nextPachinkoEquipTime')) {
          logHHAuto('Time to fetch Equipment Pachinko.');
          ctx.busy = await Pachinko.getEquipmentPachinko();
          ctx.lastActionPerformed = 'pachinko';
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

/**
 * Why handleQuest would do nothing this tick, or null when the step has work
 * (#1904 follow-up). Mirrors the step's branches without acting: a quest
 * waiting for energy, money or battle power, or with nothing to do, is idle
 * -- unless the bot stands on the quest page, which the step leaves. The
 * one-shot branches (unknown button, battle error, outfit, an invalid or
 * missing requirement, the first save-a-battle note) always count as work.
 * `blocked` is what the step records in paranoiaQuestBlocked.
 *
 * MAINTENANCE -- KEEP IN SYNC WITH handleQuest's step: a branch that gains an
 * action must return null here, or the step never runs for it.
 */
function questIdle(ctx: AutoLoopContext): { blocked: boolean } | null {
  const onQuestPage = ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDQuest') || ctx.currentPage === 'side-quests';
  if (onQuestPage) return null;
  const saveQuest = getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest);
  if (saveQuest === undefined) return null;
  const req = getStoredValue(HHStoredVarPrefixKey + TK.questRequirement);
  if (typeof req !== 'string' || req === '') return null;
  if (req === 'battle') {
    if (!ConfigHelper.getHHScriptVars('isEnabledTrollBattle', false)) return { blocked: false };
    if (saveQuest === 'false') return null;
    if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) !== 'true') return null;
    return { blocked: false };   // handleTrollBattle fights it
  }
  if (req[0] === '$') {
    const needed = Number(req.substr(1));
    if (isNaN(needed)) return null;
    if (checkTimer(QuestHelper.NO_MONEY_TIMER) && needed < (getHHVars('Hero.currencies.soft_currency') as number)) return null;
    return { blocked: true };
  }
  if (req[0] === '*') {
    const needed = Number(req.substr(1));
    const current = QuestHelper.getEnergy();
    if (needed > current) return { blocked: true };
    const aboveThreshold = Number(current) > Number(getStoredValue(HHStoredVarPrefixKey + SK.autoQuestThreshold));
    return aboveThreshold || ParanoiaService.checkParanoiaSpendings('quest') > 0 ? null : { blocked: false };
  }
  if (req[0] === 'P') {
    return ctx.currentPower < Number(req.substr(1)) ? { blocked: true } : null;
  }
  if (req === 'none') {
    if ((QuestHelper.isMainQuestDue() || QuestHelper.isSideQuestDue())
        && (QuestHelper.getEnergy() > Number(getStoredValue(HHStoredVarPrefixKey + SK.autoQuestThreshold))
            || ParanoiaService.checkParanoiaSpendings('quest') > 0)) return null;
    return { blocked: false };
  }
  return null;
}

// As with the troll block: an idle answer is kept for the block's minInterval.
const QUEST_IDLE_RECHECK_MS = 2_000;
let questIdleUntil = 0;

/** Tests only: forget the cached idle answer. */
export function _resetQuestIdleCacheForTests(): void { questIdleUntil = 0; }

const handleQuest: HandlerConfig = {
  name: 'handleQuest',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledQuest', false) !== true) return false;
    const autoQuest = getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) === 'true';
    const autoSideQuest = ConfigHelper.getHHScriptVars('isEnabledSideQuest', false)
      && getStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest) === 'true';
    if (!autoQuest && !autoSideQuest) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'quest') return false;
    // A quest that waits for energy, money or battle power does not start the
    // block. Before, it started every 2-3 s and did nothing: 5,411 times in
    // 4.7 hours in one user log. The waiting branches' marker is written here.
    if (nowMs() < questIdleUntil) return false;
    const idle = questIdle(ctx);
    if (idle !== null) {
      if (idle.blocked && getStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked) !== 'true') {
        setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
        logHHAuto('Quest waiting: ' + getStoredValue(HHStoredVarPrefixKey + TK.questRequirement));
      }
      questIdleUntil = nowMs() + QUEST_IDLE_RECHECK_MS;
      return false;
    }
    return true;
  },
  steps: [{
    name: 'doQuest',
    fn: async (ctx) => {
      try {
        if (getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest) === undefined) {
          setStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest, 'false');
        }
        const questRequirement = getStoredValue(HHStoredVarPrefixKey + TK.questRequirement) as string;
        // The resource-wait branches below ('*', '$', 'P') set ctx.busy=false
        // without navigating. Without this the bot strands on /quest.html and
        // handleQuest ticks empty every ~2s while other modules (salary, ...)
        // never run. Route home so the normal loop resumes; auto-quest navigates
        // back once the resource is available. The 'none' branch keeps its own
        // equivalent guard; the manual-action branches (unknownQuestButton /
        // outfit / errorInAutoBattle) intentionally stay on the quest screen and
        // must NOT call this.
        const routeHomeIfWaitingOnQuest = () => {
          const onQuestPage = ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDQuest') || ctx.currentPage === 'side-quests';
          if (!ctx.busy && onQuestPage) {
            logHHAuto('Quest waiting for resources, returning home.');
            ctx.busy = gotoPage(ConfigHelper.getHHScriptVars('pagesIDHome'));
          }
        };
        if (questRequirement === 'battle') {
          if (ConfigHelper.getHHScriptVars('isEnabledTrollBattle', false)) {
            if (getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest) === 'false') {
              logHHAuto('Quest requires battle.');
              logHHAuto('prepare to save one battle for quest');
              setStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest, 'true');
            }
            // With autoTrollBattle off, handleTrollBattle never fights -- every
            // branch of its shouldFight is gated on that switch. This call is
            // the only one that runs the quest's battle, so it has to survive
            // the flag being set: gating it on autoTrollBattleSaveQuest ===
            // 'false' made it a one-shot, and a fight that did not happen
            // (no energy, a target that could not be resolved) left the quest
            // waiting on a battle nobody would start again. The flag is
            // cleared by GenericBattle once the fight has been fought.
            if (getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) !== 'true') {
              ctx.busy = await Troll.doBossBattle();
            }
          }
        } else if (questRequirement[0] === '$') {
          // A step the game refused for money arms QuestHelper.NO_MONEY_TIMER.
          // The balance that let that click through is the reading this check
          // would trust again, so the back-off has to run out first.
          if (checkTimer(QuestHelper.NO_MONEY_TIMER)
              && Number(questRequirement.substr(1)) < (getHHVars('Hero.currencies.soft_currency') as number)) {
            logHHAuto('Continuing quest, required money obtained.');
            setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
            ctx.busy = QuestHelper.run();
          } else {
            setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
            if (isNaN(Number(questRequirement.substr(1)))) {
              logHHAuto(questRequirement);
              setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
              logHHAuto('Invalid money in session storage quest requirement !');
            }
            ctx.busy = false;
          }
          routeHomeIfWaitingOnQuest();
        } else if (questRequirement[0] === '*') {
          const energyNeeded = Number(questRequirement.substr(1));
          const energyCurrent = QuestHelper.getEnergy();
          if (energyNeeded <= energyCurrent) {
            if (Number(energyCurrent) > Number(getStoredValue(HHStoredVarPrefixKey + SK.autoQuestThreshold)) || ParanoiaService.checkParanoiaSpendings('quest') > 0) {
              logHHAuto('Continuing quest, required energy obtained.');
              setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
              ctx.busy = QuestHelper.run();
            } else {
              ctx.busy = false;
            }
          } else {
            setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
            ctx.busy = false;
          }
          routeHomeIfWaitingOnQuest();
        } else if (questRequirement[0] === 'P') {
          const neededPower = Number(questRequirement.substr(1));
          if (ctx.currentPower < neededPower) {
            logHHAuto('Quest requires ' + neededPower + ' Battle Power for advancement. Waiting...');
            ctx.busy = false;
            setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
          } else {
            logHHAuto('Battle Power obtained, resuming quest...');
            setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
            ctx.busy = QuestHelper.run();
          }
          routeHomeIfWaitingOnQuest();
        } else if (questRequirement === 'unknownQuestButton') {
          setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) === 'true') {
            logHHAuto('AutoQuest disabled.HHAuto_Setting_AutoQuest cannot be performed due to unknown quest button. Please manually proceed the current quest screen.');
            (document.getElementById('autoQuest') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoQuest, 'false');
          }
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest) === 'true') {
            logHHAuto('AutoQuest disabled.HHAuto_Setting_autoSideQuest cannot be performed due to unknown quest button. Please manually proceed the current quest screen.');
            (document.getElementById('autoSideQuest') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest, 'false');
          }
          setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
          ctx.busy = false;
        } else if (questRequirement === 'errorInAutoBattle') {
          setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) === 'true') {
            logHHAuto('AutoQuest disabled.HHAuto_Setting_AutoQuest cannot be performed due errors in AutoBattle. Please manually proceed the current quest screen.');
            (document.getElementById('autoQuest') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoQuest, 'false');
          }
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest) === 'true') {
            logHHAuto('AutoQuest disabled.HHAuto_Setting_autoSideQuest cannot be performed due errors in AutoBattle. Please manually proceed the current quest screen.');
            (document.getElementById('autoSideQuest') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest, 'false');
          }
          setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
          ctx.busy = false;
        } else if (questRequirement === 'outfit') {
          // Quest step requires an outfit change (Quest.ts writes the
          // 'outfit' marker). Without this branch the marker falls through
          // to the catch-all 'Invalid quest requirement' branch every tick,
          // is never reset, and the bot loops on outfit-gated quests with
          // auto-quest still on and no hint in the pInfo.
          //
          // Mirror the unknownQuestButton path: disable autoQuest /
          // autoSideQuest, log a user-actionable message, reset the
          // marker, set paranoiaQuestBlocked so other handlers know not
          // to wait for quest progress.
          setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoQuest) === 'true') {
            logHHAuto('AutoQuest disabled. The current quest step requires an outfit change. Please manually proceed the current quest screen.');
            (document.getElementById('autoQuest') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoQuest, 'false');
          }
          if (getStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest) === 'true') {
            logHHAuto('AutoQuest disabled. The current side-quest step requires an outfit change. Please manually proceed the current quest screen.');
            (document.getElementById('autoSideQuest') as HTMLInputElement).checked = false;
            setStoredValue(HHStoredVarPrefixKey + SK.autoSideQuest, 'false');
          }
          setStoredValue(HHStoredVarPrefixKey + TK.questRequirement, 'none');
          ctx.busy = false;
        } else if (questRequirement === 'none') {
          // Main and side quests pause apart: the end of one kind does not
          // hold the other (#1909).
          if (QuestHelper.isMainQuestDue() || QuestHelper.isSideQuestDue()) {
            if (QuestHelper.getEnergy() > Number(getStoredValue(HHStoredVarPrefixKey + SK.autoQuestThreshold)) || ParanoiaService.checkParanoiaSpendings('quest') > 0) {
              ctx.busy = QuestHelper.run();
            }
          }
          // Idle/home guard: when there is nothing left to do on the quest
          // page (energy below threshold, or the main/side attempt timers
          // are still running) the handler above does nothing and the bot
          // is stranded on /quest.html -- handleQuest keeps ticking empty
          // every ~2s while other modules (e.g. salary) never run because
          // the bot never navigates away. If we did not act and we are on
          // the quest page, route back home so the normal loop resumes.
          const onQuestPage = ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDQuest') || ctx.currentPage === 'side-quests';
          if (!ctx.busy && onQuestPage) {
            logHHAuto('Nothing to do on quest page, returning home.');
            ctx.busy = gotoPage(ConfigHelper.getHHScriptVars('pagesIDHome'));
          }
        } else {
          setStoredValue(HHStoredVarPrefixKey + TK.paranoiaQuestBlocked, 'true');
          logHHAuto('Invalid quest requirement : ' + questRequirement);
          ctx.busy = false;
        }
        if (ctx.busy) ctx.lastActionPerformed = 'quest';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

// True while Season.run's short inter-fight pause is running: after launching
// a fight it arms nextSeasonTime with ~5s (see Season.run "Going to crush"
// path). The genuine session-stop timers are 15-35 minutes, so anything this
// short is a pause BETWEEN fights of one session, not a session end.
// Used for the slot-hold below (issue #1796).
function seasonInterFightPause(): boolean {
  const left = getSecondsLeft('nextSeasonTime');
  return left > 0 && left <= 15;
}

const handleSeason: HandlerConfig = {
  name: 'handleSeason',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledSeason', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.autoSeason) !== 'true') return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'season') return false;
    // The inter-fight pause keeps the block eligible so a held run survives
    // the ~5s between two fights (issue #1796: releasing here opened a
    // one-tick window in which other blocks navigated away mid-session).
    if (!Season.isTimeToFight() && !checkTimer('nextSeasonTime') && !seasonInterFightPause()) return false;
    return true;
  },
  steps: [{
    name: 'seasonBattleOrTimer',
    fn: async (ctx) => {
      try {
        if (Season.isTimeToFight()) {
          logHHAuto('Time to fight in Season.');
          ctx.busy = await Season.run();
          ctx.lastActionPerformed = 'season';
          // Slot-hold (issue #1796): a fight was launched -- keep the run so
          // the season session continues fight after fight. The continuation
          // re-checks the precondition; a genuine session end (energy below
          // threshold, max tier, no opponent) arms a long timer and falls
          // through to run completion below.
          if (ctx.busy) return { ok: true, repeat: true };
        } else if (seasonInterFightPause()
            && ctx.currentPage !== ConfigHelper.getHHScriptVars('pagesIDSeasonBattle')
            && ctx.currentPage !== ConfigHelper.getHHScriptVars('pagesIDPvpArena')) {
          // Wait in-slot through the short pause between two fights instead
          // of completing the run: completion starts the 2s minInterval
          // cool-down, and that one-tick window is exactly where other
          // blocks interleave (#1796). On the battle page the
          // slot is NOT held so the battle-result handling keeps its turn.
          ctx.lastActionPerformed = 'season';
          return { ok: true, repeat: true };
        } else if (checkTimer('nextSeasonTime')) {
          if (getStoredValue(HHStoredVarPrefixKey + TK.SeasonHumanLikeRun) === 'true') {
            setStoredValue(HHStoredVarPrefixKey + TK.SeasonHumanLikeRun, 'false');
          }
          if (Season.isBlockedOnlyByMissingBooster()) {
            // handleAutoEquipBoosters fixes a missing booster within a couple
            // of minutes, so arming the same
            // 15-17 min "wait for energy" timer here just throws away
            // fight time. Retry soon instead.
            logHHAuto('Season blocked only by missing booster, retrying shortly.');
            setTimer('nextSeasonTime', randomInterval(60, 120));
          } else if (getHHVars('Hero.energies.kiss.next_refresh_ts') === 0) {
            setTimer('nextSeasonTime', randomInterval(15 * 60, 17 * 60));
          } else {
            const next_refresh = getHHVars('Hero.energies.kiss.next_refresh_ts');
            setTimer('nextSeasonTime', randomInterval(next_refresh + 10, next_refresh + 180));
          }
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handlePentaDrill: HandlerConfig = {
  name: 'handlePentaDrill',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledPentaDrill', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.autoPentaDrill) !== 'true') return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pentaDrill') return false;
    if (!PentaDrill.isTimeToFight() && !checkTimer('nextPentaDrillTime')) return false;
    return true;
  },
  steps: [{
    name: 'pentaDrillBattleOrTimer',
    fn: async (ctx) => {
      try {
        if (PentaDrill.isTimeToFight()) {
          logHHAuto('Time to fight in PentaDrill.');
          PentaDrill.run();
          ctx.busy = true;
          ctx.lastActionPerformed = 'pentaDrill';
        } else if (checkTimer('nextPentaDrillTime')) {
          if (getStoredValue(HHStoredVarPrefixKey + TK.PentaDrillHumanLikeRun) === 'true') {
            setStoredValue(HHStoredVarPrefixKey + TK.PentaDrillHumanLikeRun, 'false');
          }
          if (getHHVars('Hero.energies.drill.next_refresh_ts') === 0) {
            setTimer('nextPentaDrillTime', randomInterval(15 * 60, 17 * 60));
          } else {
            const next_refresh = getHHVars('Hero.energies.drill.next_refresh_ts');
            setTimer('nextPentaDrillTime', randomInterval(next_refresh + 10, next_refresh + 180));
          }
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handlePantheon: HandlerConfig = {
  name: 'handlePantheon',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    const autoPantheon = getStoredValue(HHStoredVarPrefixKey + SK.autoPantheon) === 'true';
    const dailyPantheon = DailyGoals.isPantheonDailyGoal();
    if (!autoPantheon && !dailyPantheon) return false;
    if (!Pantheon.isEnabled()) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pantheon') return false;
    if (!Pantheon.isTimeToFight() && !checkTimer('nextPantheonTime')) return false;
    return true;
  },
  steps: [{
    name: 'pantheonBattleOrTimer',
    fn: async (ctx) => {
      try {
        if (Pantheon.isTimeToFight()) {
          logHHAuto('Time to do Pantheon.');
          Pantheon.run();
          ctx.busy = true;
          ctx.lastActionPerformed = 'pantheon';
        } else if (checkTimer('nextPantheonTime')) {
          if (getStoredValue(HHStoredVarPrefixKey + TK.PantheonHumanLikeRun) === 'true') {
            setStoredValue(HHStoredVarPrefixKey + TK.PantheonHumanLikeRun, 'false');
          }
          if (getHHVars('Hero.energies.worship.next_refresh_ts') === 0) {
            setTimer('nextPantheonTime', randomInterval(15 * 60, 17 * 60));
          } else {
            const next_refresh = getHHVars('Hero.energies.worship.next_refresh_ts');
            setTimer('nextPantheonTime', randomInterval(next_refresh + 10, next_refresh + 180));
          }
          ctx.lastActionPerformed = 'none';
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleChampionTicket: HandlerConfig = {
  name: 'handleChampionTicket',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledChamps', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.autoChampsUseEne) !== 'true') return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!ctx.canCollectCompetitionActive) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'champion') return false;
    const energy = QuestHelper.getEnergy();
    const ticketPrice = ConfigHelper.getHHScriptVars('CHAMP_TICKET_PRICE') as number;
    if (energy < ticketPrice) return false;
    if (energy <= Number(getStoredValue(HHStoredVarPrefixKey + SK.autoQuestThreshold))) return false;
    return true;
  },
  steps: [{
    name: 'buyChampionTicket',
    fn: async (ctx) => {
      try {
        // Avoid getHero() import: it lives in HeroHelper.ts which imports autoLoop,
        // closing a Module->Service->Module cycle.
        // unsafeWindow.shared?.Hero is the same object getHero() returns.
        const Hero = (unsafeWindow as { shared?: { Hero?: { updates: (data: Record<string, unknown>) => void } } }).shared?.Hero;
        if (!Hero) return { ok: false, reason: 'Hero unavailable', retryable: true };
        function buyTicket() {
          const params = {
            action: 'champion_buy_ticket',
            currency: 'energy_quest',
            amount: '1',
          };
          logHHAuto('Buying ticket with energy');
          getHHAjax()!(params, function (data: { hero_changes: Record<string, unknown> }) {
            Hero!.updates(data.hero_changes);
            // Route the post-purchase reload through safeReload so any
            // in-flight game AJAX gets to finish before the URL change.
            safeReload();
          });
        }
        // Set autoLoop=false BEFORE the setTimeout window so concurrent
        // AutoLoop ticks during the 800-1600ms wait cannot start a second
        // champion_buy_ticket AJAX. The safeReload() inside the AJAX
        // callback later sets autoLoop=false a second time -- the
        // second write is idempotent and serves the separate purpose of
        // suppressing ticks during the reload itself.
        setStoredValue(HHStoredVarPrefixKey + TK.autoLoop, 'false');
        logHHAuto('setting autoloop to false');
        ctx.busy = true;
        setTimeout(buyTicket, randomInterval(800, 1600));
        ctx.lastActionPerformed = 'champion';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleSeasonCollect: HandlerConfig = {
  name: 'handleSeasonCollect',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledSeason', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'season') return false;
    const collectGate = checkTimer('nextSeasonCollectTime')
      && getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonCollect) === 'true'
      && ctx.canCollectCompetitionActive;
    const collectAllGate = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonCollectAll) === 'true'
      && checkTimer('nextSeasonCollectAllTime')
      && (getTimer('SeasonRemainingTime') === -1 || getSecondsLeft('SeasonRemainingTime') < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
  },
  steps: [{
    name: 'collectSeason',
    fn: async (ctx) => {
      try {
        logHHAuto('Time to go and check Season for collecting reward.');
        ctx.busy = Season.goAndCollect();
        ctx.lastActionPerformed = 'season';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handlePentaDrillCollect: HandlerConfig = {
  name: 'handlePentaDrillCollect',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledPentaDrill', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pentaDrill') return false;
    const collectGate = checkTimer('nextPentaDrillCollectTime')
      && getStoredValue(HHStoredVarPrefixKey + SK.autoPentaDrillCollect) === 'true'
      && ctx.canCollectCompetitionActive;
    const collectAllGate = getStoredValue(HHStoredVarPrefixKey + SK.autoPentaDrillCollectAll) === 'true'
      && checkTimer('nextPentaDrillCollectAllTime')
      && (getTimer('pentaDrillRemainingTime') === -1 || getSecondsLeft('pentaDrillRemainingTime') < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
  },
  steps: [{
    name: 'collectPentaDrill',
    fn: async (ctx) => {
      try {
        logHHAuto('Time to go and check PentaDrill for collecting reward.');
        ctx.busy = PentaDrill.goAndCollect();
        ctx.lastActionPerformed = 'pentaDrill';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleSeasonalEventCollect: HandlerConfig = {
  name: 'handleSeasonalEventCollect',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledSeasonalEvent', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'seasonal') return false;
    const collectGate = checkTimer('nextSeasonalEventCollectTime')
      && getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonalEventCollect) === 'true'
      && ctx.canCollectCompetitionActive;
    const collectAllGate = getStoredValue(HHStoredVarPrefixKey + SK.autoSeasonalEventCollectAll) === 'true'
      && checkTimer('nextSeasonalEventCollectAllTime')
      && (getTimer('SeasonalEventRemainingTime') === -1 || getSecondsLeft('SeasonalEventRemainingTime') < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
  },
  steps: [{
    name: 'collectSeasonalEvent',
    fn: async (ctx) => {
      try {
        logHHAuto('Time to go and check SeasonalEvent for collecting reward.');
        ctx.busy = SeasonalEvent.goAndCollect();
        ctx.lastActionPerformed = 'seasonal';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handlePoVCollect: HandlerConfig = {
  name: 'handlePoVCollect',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!PathOfValue.isEnabled()) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pov') return false;
    const collectGate = checkTimer('nextPoVCollectTime')
      && getStoredValue(HHStoredVarPrefixKey + SK.autoPoVCollect) === 'true'
      && ctx.canCollectCompetitionActive;
    const collectAllGate = getStoredValue(HHStoredVarPrefixKey + SK.autoPoVCollectAll) === 'true'
      && checkTimer('nextPoVCollectAllTime')
      && (getTimer('PoVRemainingTime') === -1 || getSecondsLeft('PoVRemainingTime') < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
  },
  steps: [{
    name: 'collectPoV',
    fn: async (ctx) => {
      try {
        logHHAuto('Time to go and check Path of Valor for collecting reward.');
        ctx.busy = PathOfValue.goAndCollect();
        ctx.lastActionPerformed = 'pov';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handlePoGCollect: HandlerConfig = {
  name: 'handlePoGCollect',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!PathOfGlory.isEnabled()) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'pog') return false;
    const collectGate = checkTimer('nextPoGCollectTime')
      && getStoredValue(HHStoredVarPrefixKey + SK.autoPoGCollect) === 'true'
      && ctx.canCollectCompetitionActive;
    const collectAllGate = getStoredValue(HHStoredVarPrefixKey + SK.autoPoGCollectAll) === 'true'
      && checkTimer('nextPoGCollectAllTime')
      && (getTimer('PoGRemainingTime') === -1 || getSecondsLeft('PoGRemainingTime') < getLimitTimeBeforeEnd());
    return collectGate || collectAllGate;
  },
  steps: [{
    name: 'collectPoG',
    fn: async (ctx) => {
      try {
        logHHAuto('Time to go and check Path of Glory for collecting reward.');
        ctx.busy = PathOfGlory.goAndCollect();
        ctx.lastActionPerformed = 'pog';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleSalary: HandlerConfig = {
  name: 'handleSalary',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledSalary', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.autoSalary) !== 'true') return false;
    if (ctx.currentPage !== ConfigHelper.getHHScriptVars('pagesIDHome')) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.paranoia) === 'true' && checkTimer('paranoiaSwitch')) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'salary') return false;
    if (!checkTimer('nextSalaryTime')) return false;
    return true;
  },
  steps: [{
    name: 'getSalary',
    fn: async (ctx) => {
      try {
        ctx.busy = await HaremSalary.getSalary();
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleBossBangParse: HandlerConfig = {
  name: 'handleBossBangParse',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledBossBangEvent', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + SK.bossBangEvent) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'event') return false;
    const onEvent = ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDEvent');
    const hasParseTarget = ctx.bossBangEventIDs.length > 0 && !onEvent;
    // An open Boss Bang tab the event list does not know yet. Only the Boss
    // Bang tab: '#boss_bang .completed-event' counts 0 on every other event
    // tab as well.
    let unparsedOnTab = false;
    if (BossBang.isOnEventTab()) {
      const shownId = EventModule.getDisplayedIdEventPage(false);
      const eventList = getStoredJSON<Record<string, unknown>>(HHStoredVarPrefixKey + TK.eventsList, {});
      unparsedOnTab = shownId !== '' && !Object.prototype.hasOwnProperty.call(eventList, shownId);
    }
    return hasParseTarget || unparsedOnTab;
  },
  steps: [{
    name: 'parseBossBang',
    fn: async (ctx) => {
      try {
        logHHAuto('Going to parse boss bang event.');
        ctx.busy = await EventModule.parseEventPage(ctx.bossBangEventIDs[0]);
        ctx.lastActionPerformed = 'event';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

/**
 * Auto-Mystery: work the Sultry Mysteries grid.
 *
 * Its own block rather than a tail call inside SultryMysteries.parse, so it
 * shows up in the Block Order UI and can be prioritised like every other
 * feature. Riding on handleEventParsing also meant a fresh click chain was
 * started on every tick that re-parsed the event page.
 *
 * The event id comes from the event registry that handleEventParsing fills,
 * so this block runs after it in the default order (and needs it to have run
 * at least once, which the registry entry expresses on its own).
 */
const handleSultryMysteries: HandlerConfig = {
  name: 'handleSultryMysteries',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (!SultryMysteries.isAutoOpenEnabled()) return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'sultryMysteries') return false;
    if (!checkTimer('eventSultryMysteryAutoOpen')) return false;
    // Already working the board: keep the slot so nothing navigates away
    // between two opened squares.
    if (SultryMysteries.autoOpenRunning) return true;
    return EventModule.getEventIDsByType('sultryMysteries').length > 0;
  },
  steps: [{
    name: 'autoMystery',
    fn: async (ctx) => {
      try {
        const eventID = EventModule.getEventIDsByType('sultryMysteries')[0];
        if (!eventID) return { ok: true, done: true };
        ctx.busy = SultryMysteries.autoOpenGrid(eventID);
        ctx.lastActionPerformed = 'sultryMysteries';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleBossBangFight: HandlerConfig = {
  name: 'handleBossBangFight',
  minIntervalMs: 5_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ConfigHelper.getHHScriptVars('isEnabledBossBangEvent', false) !== true) return false;
    if (getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) !== 'true') return false;
    if (ctx.lastActionPerformed !== 'none' && ctx.lastActionPerformed !== 'bossBang') return false;
    // Boss Bang runs build -> fight -> claim (BossBang.ts). Each step leaves
    // the slot held (busy -> repeat), and this re-check runs after every
    // reload, so it has to say yes on every page of a running event.
    const onTab = BossBang.isOnEventTab();
    // Claiming is gated on the feature only, not on the fight setting or the
    // back-off timer: a user may have switched fighting off by then, and the
    // chests are lost with the event.
    if (onTab && ($(BossBang.PROGRESS_REWARD_SELECTOR).length > 0 || $(BossBang.REWARD_POPUP_OK_SELECTOR).length > 0)) return true;
    if (getStoredValue(HHStoredVarPrefixKey + SK.bossBangEvent) !== 'true') return false;
    // The battle page fights on load; its result popup leads back to the event.
    if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDBossBang')) return true;
    // The team page only when this block opened it: a player building a team
    // there by hand must not have it validated for them.
    if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDAddBossBangTeam')) return BossBang.isBuildingTeam();
    if (!checkTimer('nextBossBangTime')) return false;
    if (onTab) {
      const step = BossBang.nextStep();
      // A finished event once more, so the step can mark it completed;
      // otherwise the event list keeps sending the run back here.
      return step === 'build' || step === 'fight' || !BossBang.isMarkedCompleted(BossBang.targetEventID());
    }
    // From any other page: an event that is known and not finished. The home
    // widget list (ctx.bossBangEventIDs) only carries events that are due for
    // a re-parse, so it alone would leave a parsed event untouched for an hour.
    return ctx.bossBangEventIDs.length > 0 || EventModule.getEventIDsByType('bossBang').length > 0;
  },
  steps: [{
    name: 'fightBossBang',
    fn: async (ctx) => {
      try {
        const fightEnabled = getStoredValue(HHStoredVarPrefixKey + SK.bossBangEvent) === 'true';
        if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDBossBang')) {
          ctx.busy = await BossBang.battlePageStep();
        } else if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDAddBossBangTeam')) {
          ctx.busy = await BossBang.buildTeamStep();
        } else if (BossBang.isOnEventTab()) {
          ctx.busy = await BossBang.workEventPage(fightEnabled);
        } else {
          ctx.busy = BossBang.goToEvent(BossBang.targetEventID(ctx.bossBangEventIDs[0]));
        }
        // busy -> applySlotHold repeats the run, so no other block navigates
        // away between two fights. The step leaves autoLoop on 'true';
        // flipping it would make BlockScheduler.tick discard the held run.
        ctx.lastActionPerformed = 'bossBang';
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

const handleGoHome: HandlerConfig = {
  name: 'handleGoHome',
  minIntervalMs: 2_000,
  atomic: false,
  interruptible: 'always',
  precondition: (ctx) => {
    if (ctx.busy) return false;
    if (ctx.currentPage === ConfigHelper.getHHScriptVars('pagesIDHome')) return false;
    const lastPageCalled = getStoredJSON(HHStoredVarPrefixKey + TK.LastPageCalled, { page: '', dateTime: 0 });
    if (ctx.currentPage !== lastPageCalled.page) return false;
    const cooldown = ConfigHelper.getHHScriptVars('minSecsBeforeGoHomeAfterActions') as number;
    if ((nowMs() - lastPageCalled.dateTime) <= cooldown * 1000) return false;
    return true;
  },
  steps: [{
    name: 'gotoHome',
    fn: async (ctx) => {
      try {
        logHHAuto('Back to home page at the end of actions');
        deleteStoredValue(HHStoredVarPrefixKey + TK.LastPageCalled);
        ctx.busy = gotoPage(ConfigHelper.getHHScriptVars('pagesIDHome'));
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: String(err), retryable: true };
      }
    },
  }],
};

// ---------------------------------------------------------------------------
//  Pipeline: ordered list of all handler configurations.
//
//  The position in this array is the default order: earlier elements run
//  first. The player can reorder the movable blocks in the Block Order popup
//  within the constraints of BlockPipeline; handleEventParsing and
//  handleGoHome stay pinned.
//
//  When no run holds the slot and no focused activity applies, the block
//  scheduler walks the effective order once per tick, picks the first ready
//  block (not disabled, cool-down and minInterval elapsed, precondition
//  true), and runs it.
//
//  Every action handler lives in this array; the scheduler is the sole driver.
//
//  Order is the agreed user-facing priority sequence: high-yield /
//  low-cost actions (salary, shop, missions) and resource collectors
//  before the long battle / quest / labyrinth blocks. handleEventParsing
//  is locked at slot 1 because it populates event/mythic-girl data that
//  later handlers (handleTrollBattle, the collect handlers) read.
//
//  Producer/consumer chain in the upper block (slots 2-5):
//   - slot 2 handleHaremSize: refreshes the TK.HaremSize cache (girl
//     count + timestamp) consumed by every battle handler's synergy
//     and team-power calculation.
//   - slot 3 handleSalary: cheap one-click action with no dependents,
//     parked here because it is essentially free.
//   - slot 4 handleShop: writes the storeContents / charLevel /
//     boosterStatus / boosterIdMap snapshot.
//   - slot 5 handleAutoEquipBoosters: reads the booster snapshot
//     produced by handleShop; a hard constraint in BlockPipeline keeps it
//     after handleShop in any order, so equip decisions see fresh inventory.
//
//  handleKobanAds follows that chain at slot 6: a reward ad is one click
//  for a few kobans and expires within a day, and its precondition
//  (AdsService.hasAdWork) is false unless an ad is on the page, so the
//  early slot costs two DOM queries per Home tick and nothing else.
//
//  handleGoHome is locked at the tail because it closes the tick on a
//  non-home page. handleGenericBattle is kept just before handleGoHome
//  as a catch-all when the bot has landed on any battle page.
// ---------------------------------------------------------------------------

export const pipeline: HandlerConfig[] = [
  // handleMythicWave is deliberately not listed: it was a slot reservation for
  // the classic handleTrollBattle path and has no effect here. The mythic girl
  // is fully covered by handleTrollBattle's activation paths.
  handleEventParsing,
  handleHaremSize,
  handleSalary,
  handleShop,
  handleAutoEquipBoosters,
  handleKobanAds,
  handleMissions,
  handlePachinko,
  handleSeasonalFreeCard,
  handleFreeBundles,
  handleSeasonCollect,
  handlePentaDrillCollect,
  handleSeasonalEventCollect,
  handleSeasonalRankCollect,
  handlePoVCollect,
  handlePoGCollect,
  handleContest,
  handleDailyGoals,
  handleChampionTicket,
  handlePlaceOfPower,
  handleClubChampion,
  handleChampion,
  handleLoveRaid,
  handleTrollBattle,
  handleBossBangParse,
  handleBossBangFight,
  handleSultryMysteries,
  handleLeague,
  handleSeason,
  handleQuest,
  handlePantheon,
  handlePentaDrill,
  handleLabyrinth,
  handleGenericBattle,
  handleGoHome,
];
