// Pipeline.config.ts -- Every action the script takes, as handler entries
// for the block pipeline.
//
// Defines the handler configuration types and one entry per action. The
// position in the `pipeline` array below is the default order (first element
// runs first); the player can reorder the blocks in the Block Order popup,
// within the constraints BlockPipeline declares.
//
// Used by: BlockPipeline.ts (adapts these entries into Blocks)
import { ads } from "../features/ads/feature";
import { league } from "../features/league/feature";
import { market } from "../features/market/feature";
import { boosters } from "../features/boosters/feature";
import { isBoosterStatusNeeded } from "../app/boosterStatus";
import { loveRaids } from "../features/loveRaids/feature";
import { bundles } from "../features/bundles/feature";
import { contest } from "../features/contest/feature";
import { missions } from "../features/missions/feature";
import { pantheon } from "../features/pantheon/feature";
import { champion } from "../features/champion/feature";
import { clubChampion } from "../features/clubChampion/feature";
import { seasonal } from "../features/seasonal/feature";
import { season } from "../features/season/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { isAnyQuestEnabled, questThreshold } from "../mechanics/questNeeds";
import { labyrinth } from "../features/labyrinth/feature";
import { salary } from "../features/salary/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import type { AppBlock } from "../app/AppBlock";
import { afterFight, isBattlePage } from "../app/battlePages";
import { eventParsing } from "../app/eventParsing";
import { goHome } from "../app/goHome";
import { haremSizeVisit } from "../app/haremSizeVisit";
import { pachinko } from "../features/pachinko/feature";
import { quest } from "../features/quest/feature";
import { troll } from "../features/troll/feature";
import { sultryMysteries } from "../features/sultryMysteries/feature";
import { pentaDrill } from "../features/pentaDrill/feature";
import { pathOfValor } from "../features/pathOfValor/feature";
import { pathOfGlory } from "../features/pathOfGlory/feature";
import { bossBang } from "../features/bossBang/feature";
import { ConfigHelper } from "../game/ConfigHelper";
import { readEnergy } from "../game/HeroHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import { getStoredValue } from "../core/storage/storage";
import { checkTimer } from "../core/timers/timers";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { logHHAuto } from "../core/log/log";
import type { FeatureBlock } from "../core/feature/defineFeature";
import { AutoLoopContext } from "../core/scheduler/AutoLoopContext";
import { ModuleHandlerDescriptor } from "../core/scheduler/ModuleHandlerDescriptor";
import { shouldRunStandardHandler } from "./AutoLoop.pure";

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
        continuesAfter: descriptor.continuesAfter,
        ignoresLastAction: descriptor.ignoresLastAction,
        isReady: () => descriptor.isReady(ctx),
      });
    },
    steps: [{
      name: descriptor.action,
      fn: async (ctx): Promise<StepResult> => {
        try {
          logHHAuto(descriptor.name);
          const result = await descriptor.execute(ctx,
            (labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"));
          ctx.busy = result === 'keepSlot' ? false : typeof result === 'boolean' ? result : true;
          if (result !== false || !descriptor.ignoresLastAction) ctx.lastActionPerformed = descriptor.action;
          if (result === 'keepSlot') return { ok: true, repeat: true };
          if (result === 'releaseSlot') return { ok: true, done: true };
          return { ok: true };
        } catch (err) {
          return { ok: false, reason: String(err), retryable: true };
        }
      },
    }],
  };
}

function fromFeature(block: FeatureBlock, extraPrecondition?: (ctx: AutoLoopContext) => boolean): HandlerConfig {
  return fromDescriptor(block, { minIntervalMs: block.minIntervalMs, handlerName: block.id, extraPrecondition });
}

function fromApp(block: AppBlock): HandlerConfig {
  return {
    name: block.id,
    minIntervalMs: block.minIntervalMs,
    atomic: false,
    interruptible: 'always',
    precondition: (ctx) =>
      (!block.requiresAutoLoop || getStoredValue(HHStoredVarPrefixKey + TK.autoLoop) === 'true') && block.isReady(ctx),
    steps: [{
      name: block.action,
      fn: async (ctx): Promise<StepResult> => {
        try {
          await block.execute(ctx);
          return { ok: true };
        } catch (err) {
          return { ok: false, reason: String(err), retryable: true };
        }
      },
    }],
  };
}

const handleEventParsing = fromApp(eventParsing);

const handleLeague = fromFeature(league.block);

// In paranoia mode the script acts only in a burst, that is while the timer
// "paranoiaSwitch" runs.
function isParanoiaRest(): boolean {
  return getStoredValue(HHStoredVarPrefixKey + SK.paranoia) === 'true' && checkTimer('paranoiaSwitch');
}

const handleShop = fromFeature(market.createBlock(isBoosterStatusNeeded), () => !isParanoiaRest());

const handleAutoEquipBoosters = fromFeature(boosters.block);

// ---------------------------------------------------------------------------
//  Handlers built with fromDescriptor.
//  Each one is a one-step wrapper around a ModuleHandlerDescriptor. isReady
//  captures both the outer and the inner trigger: split between precondition
//  and step.fn, the block would start a run whose step then does nothing.
//  Each carries a minIntervalMs sized to the module's tick frequency.
// ---------------------------------------------------------------------------

const handleLoveRaid = fromFeature(loveRaids.block);

const handleContest = fromFeature(contest.block);

// Yield while the bot is on a quest page and auto-quest is enabled.
// handleMissions sits early in the pipeline and would otherwise navigate
// missions<-quest every other tick, restarting handleQuest before it can
// act (the quest needs multiple reloads; lastActionPerformed='quest' is
// reset on the idle tick in between). Only blocks when there is a quest to
// do -- if auto-quest is off, missions runs normally even on a quest page.
// The condition stands here because a feature does not ask for the settings
// of another one.
const handleMissions = fromFeature(missions.block, (ctx) => !isOnQuestPage(ctx) || !isAnyQuestEnabled());

const handleKobanAds = fromFeature(ads.block);

const handleChampion = fromFeature(champion.blocks.fight);

const handleClubChampion = fromFeature(clubChampion.block);

const handleSeasonalFreeCard = fromFeature(seasonal.blocks.freeCard);

const handleSeasonalRankCollect = fromFeature(seasonal.blocks.rankRewards);

const handleFreeBundles = fromFeature(bundles.block);

const handleDailyGoals = fromFeature(dailyGoals.block);

const handleLabyrinth = fromFeature(labyrinth.block);

const handleHaremSize = fromApp(haremSizeVisit);

const handlePlaceOfPower = fromFeature(placeOfPower.block);

const handleGenericBattle = fromApp(afterFight);

// Comes before handleGenericBattle and has to leave it the pages after a fight
// (app/battlePages.ts, #1740).
const handleTrollBattle = fromFeature(troll.block, (ctx) => !isBattlePage(ctx.currentPage));

const handlePachinko = fromFeature(pachinko.block);

const handleQuest = fromFeature(quest.createBlock(troll.takeFightStep));

const handleSeason = fromFeature(season.blocks.fight);

const handlePentaDrill = fromFeature(pentaDrill.blocks.fight);

const handlePantheon = fromFeature(pantheon.block);

// The energy the player keeps for the quests is a setting of theirs.
const handleChampionTicket = fromFeature(champion.blocks.buyTicket, () =>
  readEnergy('quest') > questThreshold.read());

const handleSeasonCollect = fromFeature(season.blocks.collect);

const handlePentaDrillCollect = fromFeature(pentaDrill.blocks.collect);

const handleSeasonalEventCollect = fromFeature(seasonal.blocks.collect);

const handlePoVCollect = fromFeature(pathOfValor.block);

const handlePoGCollect = fromFeature(pathOfGlory.block);

const handleSalary = fromFeature(salary.block, () => !isParanoiaRest());

const handleBossBangParse = fromFeature(bossBang.blocks.read);

// A block of its own, not a tail of the event parser; it needs the entry that
// handleEventParsing stores and therefore stands after it in the order.
const handleSultryMysteries = fromFeature(sultryMysteries.block);

// While the event goes on the step is busy, and applySlotHold repeats the run.
const handleBossBangFight = fromFeature(bossBang.blocks.play);

const handleGoHome = fromApp(goHome);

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
//   - slot 2 handleHaremSize: refreshes the stored harem size (girl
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
//  for a few kobans and expires within a day, and the block is ready only
//  while an ad is on the page (features/ads/README.md).
//
//  handleGoHome is locked at the tail because it closes the tick on a
//  non-home page. handleGenericBattle is kept just before handleGoHome
//  as a catch-all when the bot has landed on any battle page.
// ---------------------------------------------------------------------------

export const pipeline: HandlerConfig[] = [
  // There is deliberately no block that names the troll as the last action when
  // a mythic wave is due, to reserve the slot for handleTrollBattle: only one
  // block runs per tick, so the reservation would reach nobody, and
  // handleTrollBattle starts for a mythic girl by itself.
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
