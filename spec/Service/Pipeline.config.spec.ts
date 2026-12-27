// Pipeline.config.spec.ts -- Unit tests for the pipeline configuration.
//
// Tests cover: handler ordering invariants, precondition and step
// behaviour, and the issue regressions each block carries.

// Mock all external dependencies that Pipeline.config.ts imports
jest.mock('../../src/mechanics/eventVisit', () => ({
  visitEvent: jest.fn().mockResolvedValue(false),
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
    autoMission: 'Setting_autoMission',
    plusEventMythic: 'Setting_plusEventMythic',
  },
  TK: {
    autoLoop: 'Temp_autoLoop',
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

  describe('handleShop (3.2.G.a)', () => {
    it('runs after handleEventParsing and before handleLeague', () => {
      const idxParsing = pipeline.findIndex(h => h.name === 'handleEventParsing');
      const idxShop = pipeline.findIndex(h => h.name === 'handleShop');
      const idxLeague = pipeline.findIndex(h => h.name === 'handleLeague');
      expect(idxParsing).toBeLessThan(idxShop);
      expect(idxShop).toBeLessThan(idxLeague);
    });
  });

  // What handleGenericBattle does on these pages is in
  // spec/app/battlePages.spec.ts, that handleTrollBattle leaves them to it in
  // spec/features/troll/block.spec.ts.
  describe('battle-result page guard (issue #1740)', () => {
    it('handleTrollBattle runs before handleGenericBattle in the pipeline', () => {
      const idxTroll = pipeline.findIndex(h => h.name === 'handleTrollBattle');
      const idxGeneric = pipeline.findIndex(h => h.name === 'handleGenericBattle');
      expect(idxTroll).toBeGreaterThanOrEqual(0);
      expect(idxGeneric).toBeGreaterThan(idxTroll);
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
