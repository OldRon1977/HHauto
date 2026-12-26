// Pipeline.config.spec.ts -- Unit tests for the pipeline configuration.
//
// Tests cover: handler ordering invariants, precondition and step
// behaviour, and the issue regressions each block carries.

// Mock all external dependencies that Pipeline.config.ts imports
jest.mock('../../src/mechanics/eventVisit', () => ({
  visitEvent: jest.fn().mockResolvedValue(false),
}));

jest.mock('../../src/Module/Shop', () => ({
  Shop: {
    isTimeToCheckShop: jest.fn().mockReturnValue(false),
    updateShop: jest.fn().mockReturnValue(false),
  },
}));

jest.mock('../../src/Module/Booster', () => ({
  Booster: {
    autoEquipBoosters: jest.fn().mockResolvedValue(false),
    parseMythicBoosterList: jest.fn().mockReturnValue([]),
  },
}));

// The block of the feature is in spec/features/troll/block.spec.ts.
jest.mock('../../src/features/troll/feature', () => ({
  troll: {
    block: { id: 'handleTrollBattle', minIntervalMs: 0, name: '', action: 'troll', isReady: () => false, execute: () => false },
  },
}));

jest.mock('../../src/game/gameVars', () => ({
  getHHVars: jest.fn().mockReturnValue(100),
}));

jest.mock('../../src/core/timers/timers', () => ({
  checkTimer: jest.fn().mockReturnValue(false),
  checkTimerMustExist: jest.fn().mockReturnValue(false),
  setTimer: jest.fn(),
  getTimer: jest.fn().mockReturnValue(-1),
  getSecondsLeft: jest.fn().mockReturnValue(-1),
}));

jest.mock('../../src/game/ConfigHelper', () => ({
  ConfigHelper: {
    getHHScriptVars: jest.fn().mockReturnValue(true),
  },
}));

jest.mock('../../src/core/storage/storage', () => ({
  getStoredValue: jest.fn().mockReturnValue('[]'),
  setStoredValue: jest.fn(),
  deleteStoredValue: jest.fn(),
  // "nothing stored": hand the caller back its own default.
  getStoredJSON: jest.fn((_key: string, fallback: unknown) => fallback),
}));

jest.mock('../../src/config/HHStoredVars', () => ({
  HHStoredVarPrefixKey: 'HHAuto_',
}));

jest.mock('../../src/config/StorageKeys', () => ({
  SK: {
    master: 'master',
    autoEquipBoosters: 'Setting_autoEquipBoosters',
    autoQuest: 'Setting_autoQuest',
    autoQuestThreshold: 'Setting_autoQuestThreshold',
    autoSideQuest: 'Setting_autoSideQuest',
    autoMission: 'Setting_autoMission',
    autoTrollBattle: 'Setting_autoTrollBattle',
    plusEventMythic: 'Setting_plusEventMythic',
  },
  TK: {
    trollWaitForEnergy: 'Temp_trollWaitForEnergy',
    charLevel: 'Temp_charLevel',
    autoLoop: 'Temp_autoLoop',
    questRequirement: 'Temp_questRequirement',
    autoTrollBattleSaveQuest: 'Temp_autoTrollBattleSaveQuest',
  },
}));

jest.mock('../../src/core/log/log', () => ({
  logHHAuto: jest.fn(),
}));

jest.mock('../../src/game/PageNavigationService', () => ({
  gotoPage: jest.fn().mockReturnValue(true),
  safeReload: jest.fn(),
}));

import { pipeline } from '../../src/Service/Pipeline.config';
import { applySlotHold } from '../../src/Service/BlockPipeline';
import { getStoredValue, setStoredValue, deleteStoredValue } from '../../src/core/storage/storage';
import { AutoLoopContext } from '../../src/core/scheduler/AutoLoopContext';
const getStoredValueMock = getStoredValue as jest.Mock;
const setStoredValueMock = setStoredValue as jest.Mock;
const deleteStoredValueMock = deleteStoredValue as jest.Mock;

function makeCtx(overrides: Partial<AutoLoopContext> = {}): AutoLoopContext {
  return {
    busy: false,
    lastActionPerformed: 'none',
    currentPower: 0,
    canCollectCompetitionActive: false,
    eventIDs: [],
    bossBangEventIDs: [],
    currentPage: 'home.html',
    ...overrides,
  };
}

describe('Pipeline.config', () => {
  // Spec triage (2026-08): the config-shape block and the per-handler
  // property assertions ("exists in pipeline", "is atomic", "has
  // minIntervalMs of 2 seconds", "precondition returns boolean") were
  // removed. They asserted the literals Pipeline.config.ts defines, one
  // file over, and TypeScript already carries the shape -- this was
  // finding C-4 in the test strategy, parked in May for the next pipeline
  // change. The ordering invariants and the issue regressions stay.

  describe('pipeline array', () => {
    it('has no duplicate handler names', () => {
      const names = pipeline.map(h => h.name);
      const uniqueNames = new Set(names);
      expect(uniqueNames.size).toBe(names.length);
    });
  });

  describe('handleEventParsing', () => {
    it('runs before handleLeague (earlier index in pipeline)', () => {
      const idxParsing = pipeline.findIndex(h => h.name === 'handleEventParsing');
      const idxLeague = pipeline.findIndex(h => h.name === 'handleLeague');
      expect(idxParsing).toBeLessThan(idxLeague);
    });
  });

  describe('trollWaitForEnergy gate (issue #1700, #1708)', () => {
    afterEach(() => {
      getStoredValueMock.mockReset();
    });

    it('handleEventParsing precondition returns false when trollWaitForEnergy=true', () => {
      const handler = pipeline.find(h => h.name === 'handleEventParsing')!;
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_trollWaitForEnergy')) return 'true';
        if (key.endsWith('Temp_eventsList')) return JSON.stringify({
          ev1: { id: 'ev1', isCompleted: false, next_refresh: 0 },
        });
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('handleEventParsing precondition still triggers when trollWaitForEnergy=false', () => {
      const handler = pipeline.find(h => h.name === 'handleEventParsing')!;
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_trollWaitForEnergy')) return 'false';
        if (key.endsWith('Temp_eventsList')) return JSON.stringify({
          ev1: { id: 'ev1', isCompleted: false, next_refresh: 0 },
        });
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('handleEventParsing triggers on a freshly discovered event not yet in the registry (mythic first-visit)', () => {
      // Symptom 3: a live mythic event the bot never parsed has no registry
      // entry, so readStaleEventIds (registry-only) is empty. The home-page
      // scan still reports it on ctx.eventIDs, and the handler must visit it
      // so the mythic event is read and sets eventMythicGoing (the timer the
      // mythic fight gates on). Without the fix the page was only parsed
      // after a manual visit.
      const handler = pipeline.find(h => h.name === 'handleEventParsing')!;
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_trollWaitForEnergy')) return 'false';
        if (key.endsWith('Temp_eventsList')) return JSON.stringify({}); // empty registry
        return undefined;
      });
      expect(handler.precondition(makeCtx({ eventIDs: ['mythic_event_42'] }))).toBe(true);
    });

    it('handleEventParsing does NOT re-trigger via ctx.eventIDs for an already-registered fresh event', () => {
      // Once parsed, the event is in the registry. If it is not stale
      // (next_refresh in the future) and ctx.eventIDs still lists it, the
      // handler must not keep firing -- chooseEventToVisit skips ids
      // already present in the registry, so there is no per-tick ping-pong.
      const handler = pipeline.find(h => h.name === 'handleEventParsing')!;
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_trollWaitForEnergy')) return 'false';
        if (key.endsWith('Temp_eventsList')) return JSON.stringify({
          mythic_event_42: { id: 'mythic_event_42', isCompleted: false, next_refresh: 9_999_999_999_999 },
        });
        return undefined;
      });
      expect(handler.precondition(makeCtx({ eventIDs: ['mythic_event_42'] }))).toBe(false);
    });
  });

  describe('handleShop (3.2.G.a)', () => {
    const handler = pipeline.find(h => h.name === 'handleShop')!;
    const Shop = jest.requireMock('../../src/Module/Shop').Shop as { isTimeToCheckShop: jest.Mock; updateShop: jest.Mock };
    const ConfigHelperMock = jest.requireMock('../../src/game/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const TimersMock = jest.requireMock('../../src/core/timers/timers') as { checkTimer: jest.Mock };
    const gameVarsMock = jest.requireMock('../../src/game/gameVars') as { getHHVars: jest.Mock };

    afterEach(() => {
      getStoredValueMock.mockReset();
      Shop.isTimeToCheckShop.mockReturnValue(false);
      Shop.updateShop.mockReturnValue(false);
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
      TimersMock.checkTimer.mockReturnValue(false);
      gameVarsMock.getHHVars.mockReturnValue(100);
    });

    it('runs after handleEventParsing and before handleLeague', () => {
      const idxParsing = pipeline.findIndex(h => h.name === 'handleEventParsing');
      const idxShop = pipeline.findIndex(h => h.name === 'handleShop');
      const idxLeague = pipeline.findIndex(h => h.name === 'handleLeague');
      expect(idxParsing).toBeLessThan(idxShop);
      expect(idxShop).toBeLessThan(idxLeague);
    });

    it('precondition false when isEnabledShop is off', () => {
      ConfigHelperMock.getHHScriptVars.mockImplementation((k: string) => k !== 'isEnabledShop');
      Shop.isTimeToCheckShop.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false when Shop.isTimeToCheckShop returns false', () => {
      Shop.isTimeToCheckShop.mockReturnValue(false);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false when autoLoop is off', () => {
      Shop.isTimeToCheckShop.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'false' : undefined);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false when ctx.busy is true', () => {
      Shop.isTimeToCheckShop.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      expect(handler.precondition(makeCtx({ busy: true }))).toBe(false);
    });

    it('precondition false when lastActionPerformed is foreign', () => {
      Shop.isTimeToCheckShop.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      expect(handler.precondition(makeCtx({ lastActionPerformed: 'troll' }))).toBe(false);
    });

    it('precondition true when all gates pass', () => {
      Shop.isTimeToCheckShop.mockReturnValue(true);
      // The inner trigger (timer or level change) must be true as well,
      // otherwise the scheduler spams "Starting chain 'handleShop'" every 5s
      // without doing real work.
      TimersMock.checkTimer.mockReturnValue(true);
      gameVarsMock.getHHVars.mockReturnValue(100);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Temp_autoLoop')) return 'true';
        if (k.endsWith('Temp_charLevel')) return 100;
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('precondition false when neither nextShopTime elapsed nor hero level changed (prevents 5s scheduler spam)', () => {
      // Regression: with the inner timer/level checks in step.fn behind a
      // silent "ok: true" return, the scheduler logs "Starting"/"completed"
      // and bumps lastRunAt on every call -- dozens of starts for a couple of
      // real shop accesses. The inner trigger belongs in the precondition.
      Shop.isTimeToCheckShop.mockReturnValue(true);
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
      TimersMock.checkTimer.mockReturnValue(false);
      gameVarsMock.getHHVars.mockReturnValue(100);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Temp_autoLoop')) return 'true';
        if (k.endsWith('Temp_charLevel')) return 100;
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition true when nextShopTime elapsed', () => {
      Shop.isTimeToCheckShop.mockReturnValue(true);
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
      TimersMock.checkTimer.mockReturnValue(true);
      gameVarsMock.getHHVars.mockReturnValue(100);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Temp_autoLoop')) return 'true';
        if (k.endsWith('Temp_charLevel')) return 100;
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('precondition true when hero level above cached level (level-up trigger)', () => {
      Shop.isTimeToCheckShop.mockReturnValue(true);
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
      TimersMock.checkTimer.mockReturnValue(false);
      gameVarsMock.getHHVars.mockReturnValue(102);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Temp_autoLoop')) return 'true';
        if (k.endsWith('Temp_charLevel')) return 100;
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('step calls Shop.updateShop and persists ctx.busy from result', async () => {
      Shop.updateShop.mockReturnValue(true);
      const ctx = makeCtx();
      const result = await handler.steps[0].fn(ctx);
      expect(result.ok).toBe(true);
      expect(Shop.updateShop).toHaveBeenCalledTimes(1);
      expect(ctx.busy).toBe(true);
      expect(ctx.lastActionPerformed).toBe('shop');
    });
  });

  describe('handleAutoEquipBoosters (3.2.G.a)', () => {
    const handler = pipeline.find(h => h.name === 'handleAutoEquipBoosters')!;
    const Booster = jest.requireMock('../../src/Module/Booster').Booster as { autoEquipBoosters: jest.Mock };
    const TimersMock = jest.requireMock('../../src/core/timers/timers') as { checkTimer: jest.Mock };

    afterEach(() => {
      getStoredValueMock.mockReset();
      Booster.autoEquipBoosters.mockResolvedValue(false);
      TimersMock.checkTimer.mockReturnValue(false);
    });

    it('precondition false when autoEquipBoosters opt-in is off', () => {
      TimersMock.checkTimer.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false when nextAutoEquipBoosterTime is not yet elapsed', () => {
      TimersMock.checkTimer.mockReturnValue(false);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Setting_autoEquipBoosters')) return 'true';
        if (k.endsWith('Temp_autoLoop')) return 'true';
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition true when all gates pass', () => {
      TimersMock.checkTimer.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Setting_autoEquipBoosters')) return 'true';
        if (k.endsWith('Temp_autoLoop')) return 'true';
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('precondition is NOT gated on lastActionPerformed', () => {
      TimersMock.checkTimer.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Setting_autoEquipBoosters')) return 'true';
        if (k.endsWith('Temp_autoLoop')) return 'true';
        return undefined;
      });
      // The legacy handler has no lastActionPerformed gate. Preserve that.
      expect(handler.precondition(makeCtx({ lastActionPerformed: 'troll' }))).toBe(true);
    });

    it('step does not mutate ctx when Booster.autoEquipBoosters returns false', async () => {
      Booster.autoEquipBoosters.mockResolvedValue(false);
      const ctx = makeCtx();
      const result = await handler.steps[0].fn(ctx);
      expect(result.ok).toBe(true);
      expect(ctx.busy).toBe(false);
      expect(ctx.lastActionPerformed).toBe('none');
    });

    it('step sets ctx.busy and ctx.lastActionPerformed when equip succeeds', async () => {
      Booster.autoEquipBoosters.mockResolvedValue(true);
      const ctx = makeCtx();
      const result = await handler.steps[0].fn(ctx);
      expect(result.ok).toBe(true);
      expect(ctx.busy).toBe(true);
      expect(ctx.lastActionPerformed).toBe('autoEquipBoosters');
    });
  });

  // Measured 2026-09-09: the cached girl count held 3 for a whole session
  // while the account owned 13, and nothing on the run's path carries the
  // girl list -- only this handler walks to the waifu page. On the weekly
  // timer both Place of Power and Path of Attraction would have stayed shut
  // for a week on an account that had already earned them.
  describe('handleHaremSize refresh cadence', () => {
    const handler = pipeline.find(h => h.name === 'handleHaremSize')!;
    const ConfigHelperMock = jest.requireMock('../../src/game/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const HOUR = 60 * 60;
    const WEEK = 7 * 24 * HOUR;

    const cachedHarem = (count: number, ageSeconds: number) => {
      const stored = JSON.stringify({ count, count_date: Date.now() - ageSeconds * 1000 });
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_autoLoop')) return 'true';
        return key === 'HHAuto_Temp_HaremSize' ? stored : undefined;
      });
    };

    beforeEach(() => {
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => {
        if (key === 'HaremSizeGate') return 10;
        if (key === 'HaremSizeGateExpirationSecs') return HOUR;
        if (key === 'HaremMaxSizeExpirationSecs') return WEEK;
        return key;
      });
    });

    afterEach(() => {
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
      getStoredValueMock.mockReset();
    });

    it('refreshes hourly while the count is below the ten-girl gate', () => {
      cachedHarem(3, 2 * HOUR);
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('does not refresh again within that hour', () => {
      cachedHarem(3, 10 * 60);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('goes back to the weekly cadence once the gate is passed', () => {
      cachedHarem(13, 2 * HOUR);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('still refreshes a week-old count above the gate', () => {
      cachedHarem(13, 8 * 24 * HOUR);
      expect(handler.precondition(makeCtx())).toBe(true);
    });
  });

  describe('battle-result page guard (issue #1740)', () => {
    // handleGenericBattle reads the reward of a fight. That handleTrollBattle,
    // which comes before it, yields these pages is in
    // spec/features/troll/block.spec.ts.
    const genericHandler = pipeline.find(h => h.name === 'handleGenericBattle')!;
    const ConfigHelperMock = jest.requireMock('../../src/game/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

    beforeEach(() => {
      getStoredValueMock.mockReset();
      getStoredValueMock.mockImplementation((key: string) => key.endsWith('Temp_autoLoop') ? 'true' : undefined);
      // Make page-ID lookups echo the key so currentPage can match exactly.
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
    });

    afterEach(() => {
      getStoredValueMock.mockReset();
      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
    });

    it('handleTrollBattle runs before handleGenericBattle in the pipeline', () => {
      const idxTroll = pipeline.findIndex(h => h.name === 'handleTrollBattle');
      const idxGeneric = pipeline.findIndex(h => h.name === 'handleGenericBattle');
      expect(idxTroll).toBeGreaterThanOrEqual(0);
      expect(idxGeneric).toBeGreaterThan(idxTroll);
    });

    // pvp-arena: season fights end there since July 2026. A page missing in
    // this list is never left by the script.
    it.each([
      'pagesIDLeagueBattle',
      'pagesIDTrollBattle',
      'pagesIDSeasonBattle',
      'pagesIDPvpArena',
      'pagesIDPentaDrillBattle',
      'pagesIDPantheonBattle',
      'pagesIDLabyrinthBattle',
    ])('handleGenericBattle takes battle-result page %s', (page) => {
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: page });
      expect(genericHandler.precondition(ctx)).toBe(true);
    });
  });

  describe('handleMissions quest-page yield (issue: quest restart loop)', () => {
    const missionsHandler = pipeline.find(h => h.name === 'handleMissions')!;
    const ConfigHelperMock = jest.requireMock('../../src/game/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

    const checkTimerMock = jest.requireMock('../../src/core/timers/timers').checkTimer as jest.Mock;

    beforeEach(() => {
      getStoredValueMock.mockReset();
      // Echo page-id keys so currentPage can match pagesIDQuest exactly,
      // and return true for the boolean feature flags (isEnabledMission etc.).
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      // nextMissionTime expired so handleMissions.isReady() is satisfied;
      // the test then isolates the extraPrecondition quest-page gate.
      checkTimerMock.mockReturnValue(true);
    });

    afterEach(() => {
      getStoredValueMock.mockReset();
      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
      checkTimerMock.mockReturnValue(false);
    });

    it('yields (precondition false) on the quest page while autoQuest is on', () => {
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_autoLoop')) return 'true';
        if (key.endsWith('Setting_autoMission')) return 'true';
        if (key.endsWith('Setting_autoQuest')) return 'true';
        return undefined;
      });
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDQuest' });
      expect(missionsHandler.precondition(ctx)).toBe(false);
    });

    it('still runs on a non-quest page even with autoQuest on', () => {
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_autoLoop')) return 'true';
        if (key.endsWith('Setting_autoMission')) return 'true';
        if (key.endsWith('Setting_autoQuest')) return 'true';
        return undefined;
      });
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDHome' });
      expect(missionsHandler.precondition(ctx)).toBe(true);
    });

    it('still runs on the quest page when both auto-quest flags are off', () => {
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_autoLoop')) return 'true';
        if (key.endsWith('Setting_autoMission')) return 'true';
        if (key.endsWith('Setting_autoQuest')) return 'false';
        if (key.endsWith('Setting_autoSideQuest')) return 'false';
        return undefined;
      });
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDQuest' });
      expect(missionsHandler.precondition(ctx)).toBe(true);
    });
  });
  describe('fight-block slot-hold (issue #1796)', () => {
    // Regression for issue #1796: fight blocks completed their run after every
    // single fight; the minInterval cool-down that follows a completed run
    // opened a one-tick window in which another qualifying block navigated
    // away (observed live: league<->raid ping-pong with one full leaderboard
    // navigation per raid fight, quest ticks between season fights). The fix
    // returns repeat:true while a fight session is ongoing so the scheduler
    // keeps the slot (gate-hold-return, persisted across reloads).
    it('applySlotHold passes an explicit step repeat through even when busy is false', () => {
      expect(applySlotHold({ ok: true, repeat: true }, false)).toEqual({ ok: true, repeat: true });
    });

    it('applySlotHold still holds on busy and releases on idle', () => {
      expect(applySlotHold({ ok: true }, true)).toEqual({ ok: true, repeat: true });
      expect(applySlotHold({ ok: true }, false)).toEqual({ ok: true });
    });

    it('applySlotHold passes failures through untouched', () => {
      const fail = { ok: false as const, reason: 'x', retryable: true };
      expect(applySlotHold(fail, true)).toBe(fail);
    });
  });

  it('works the Sultry Mysteries grid after the event parser and before going home', () => {
    const idxParsing = pipeline.findIndex(h => h.name === 'handleEventParsing');
    const idxSM = pipeline.findIndex(h => h.name === 'handleSultryMysteries');
    const idxHome = pipeline.findIndex(h => h.name === 'handleGoHome');
    expect(idxParsing).toBeLessThan(idxSM);
    expect(idxSM).toBeLessThan(idxHome);
  });
});
