// Pipeline.config.spec.ts -- Unit tests for the pipeline configuration.
//
// Tests cover: handler ordering invariants, precondition and step
// behaviour, and the issue regressions each block carries.

// Mock all external dependencies that Pipeline.config.ts imports
jest.mock('../../src/Module/League', () => ({
  LeagueHelper: {
    isAutoLeagueActivated: jest.fn().mockReturnValue(true),
    isTimeToFight: jest.fn().mockReturnValue(true),
    doLeagueBattle: jest.fn(),
  },
}));

jest.mock('../../src/Module/Events/EventModule', () => ({
  EventModule: {
    parseEventPage: jest.fn().mockResolvedValue(false),
    getEventIDsByType: jest.fn().mockReturnValue([]),
    getEventGirl: jest.fn().mockReturnValue({}),
    getEventMythicGirl: jest.fn().mockReturnValue({}),
  },
}));

jest.mock('../../src/Module/Events/SultryMysteries', () => ({
  SultryMysteries: {
    isAutoOpenEnabled: jest.fn().mockReturnValue(false),
    autoOpenGrid: jest.fn().mockReturnValue(false),
    autoOpenRunning: false,
  },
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

jest.mock('../../src/Module/Quest', () => ({
  QuestHelper: {
    getEnergy: jest.fn().mockReturnValue(0),
    run: jest.fn(),
    NO_MONEY_TIMER: 'nextQuestMoneyAttempt',
    // Due as long as the pause timer has run out: the tests here drive the
    // pauses through the checkTimer mock. Quest.spec covers what else ends
    // a pause.
    isMainQuestDue: jest.fn(() => jest.requireMock('../../src/Helper/TimerHelper').checkTimer('nextMainQuestAttempt')),
    isSideQuestDue: jest.fn(() => jest.requireMock('../../src/Helper/TimerHelper').checkTimer('nextSideQuestAttempt')),
  },
}));

jest.mock('../../src/Service/ParanoiaService', () => ({
  ParanoiaService: {
    checkParanoiaSpendings: jest.fn().mockReturnValue(0),
  },
}));

jest.mock('../../src/Module/Troll', () => ({
  Troll: {
    doBossBattle: jest.fn().mockResolvedValue(false),
  },
}));

jest.mock('../../src/Helper/HHHelper', () => ({
  getHHVars: jest.fn().mockReturnValue(100),
}));

jest.mock('../../src/Helper/TimerHelper', () => ({
  checkTimer: jest.fn().mockReturnValue(false),
  checkTimerMustExist: jest.fn().mockReturnValue(false),
  setTimer: jest.fn(),
  getTimer: jest.fn().mockReturnValue(-1),
  getSecondsLeft: jest.fn().mockReturnValue(-1),
}));

jest.mock('../../src/Helper/ConfigHelper', () => ({
  ConfigHelper: {
    getHHScriptVars: jest.fn().mockReturnValue(true),
  },
}));

jest.mock('../../src/Helper/StorageHelper', () => ({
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
    bossBangEvent: 'Setting_bossBangEvent',
    plusEventMythic: 'Setting_plusEventMythic',
    bossBangMinTeam: 'Setting_bossBangMinTeam',
  },
  TK: {
    eventsList: 'Temp_eventsList',
    trollWaitForEnergy: 'Temp_trollWaitForEnergy',
    charLevel: 'Temp_charLevel',
    autoLoop: 'Temp_autoLoop',
    questRequirement: 'Temp_questRequirement',
    paranoiaQuestBlocked: 'Temp_paranoiaQuestBlocked',
    autoTrollBattleSaveQuest: 'Temp_autoTrollBattleSaveQuest',
    HaremSize: 'Temp_HaremSize',
    battlePowerRequired: 'Temp_battlePowerRequired',
    TrollHumanLikeRun: 'Temp_TrollHumanLikeRun',
    bossBangTeamBuild: 'Temp_bossBangTeamBuild',
  },
}));

jest.mock('../../src/Utils/LogUtils', () => ({
  logHHAuto: jest.fn(),
}));

jest.mock('../../src/Service/PageNavigationService', () => ({
  gotoPage: jest.fn().mockReturnValue(true),
  safeReload: jest.fn(),
}));

import { _resetQuestIdleCacheForTests, pipeline, getStaleEventIDs, pruneExpiredEvents } from '../../src/Service/Pipeline.config';
import { Season } from '../../src/Module/Events/Season';
import { applySlotHold } from '../../src/Service/BlockPipeline';
import { getStoredValue, setStoredValue, deleteStoredValue, getStoredJSON } from '../../src/Helper/StorageHelper';
import { AutoLoopContext } from '../../src/Service/AutoLoopContext';
const getStoredValueMock = getStoredValue as jest.Mock;
const setStoredValueMock = setStoredValue as jest.Mock;
const deleteStoredValueMock = deleteStoredValue as jest.Mock;
const getStoredJSONMock = getStoredJSON as jest.Mock;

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
      // entry, so getStaleEventIDs (registry-only) is empty. The home-page
      // scan still reports it on ctx.eventIDs, and the handler must visit it
      // so MythicEvent.parse runs and sets eventMythicGoing (the timer the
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
      // handler must not keep firing -- getEventIDsToVisit filters out ids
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

    it('handleLeague precondition is NOT blocked by trollWaitForEnergy=true', () => {
      // Issue #1708 follow-up: League uses challenge tokens, not troll
      // combativity. Gating it on trollWaitForEnergy kept league fights
      // from happening even though the user had challenge energy to spend.
      const handler = pipeline.find(h => h.name === 'handleLeague')!;
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_trollWaitForEnergy')) return 'true';
        return undefined;
      });
      // LeagueHelper.isAutoLeagueActivated and isTimeToFight default to true in
      // the file-level mock, so the precondition must return true even with
      // the troll wait flag set.
      expect(handler.precondition(makeCtx())).toBe(true);
    });
  });

  describe('handleShop (3.2.G.a)', () => {
    const handler = pipeline.find(h => h.name === 'handleShop')!;
    const Shop = jest.requireMock('../../src/Module/Shop').Shop as { isTimeToCheckShop: jest.Mock; updateShop: jest.Mock };
    const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const TimerHelperMock = jest.requireMock('../../src/Helper/TimerHelper') as { checkTimer: jest.Mock };
    const HHHelperMock = jest.requireMock('../../src/Helper/HHHelper') as { getHHVars: jest.Mock };

    afterEach(() => {
      getStoredValueMock.mockReset();
      Shop.isTimeToCheckShop.mockReturnValue(false);
      Shop.updateShop.mockReturnValue(false);
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
      TimerHelperMock.checkTimer.mockReturnValue(false);
      HHHelperMock.getHHVars.mockReturnValue(100);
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
      TimerHelperMock.checkTimer.mockReturnValue(true);
      HHHelperMock.getHHVars.mockReturnValue(100);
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
      TimerHelperMock.checkTimer.mockReturnValue(false);
      HHHelperMock.getHHVars.mockReturnValue(100);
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
      TimerHelperMock.checkTimer.mockReturnValue(true);
      HHHelperMock.getHHVars.mockReturnValue(100);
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
      TimerHelperMock.checkTimer.mockReturnValue(false);
      HHHelperMock.getHHVars.mockReturnValue(102);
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
    const TimerHelperMock = jest.requireMock('../../src/Helper/TimerHelper') as { checkTimer: jest.Mock };

    afterEach(() => {
      getStoredValueMock.mockReset();
      Booster.autoEquipBoosters.mockResolvedValue(false);
      TimerHelperMock.checkTimer.mockReturnValue(false);
    });

    it('precondition false when autoEquipBoosters opt-in is off', () => {
      TimerHelperMock.checkTimer.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false when nextAutoEquipBoosterTime is not yet elapsed', () => {
      TimerHelperMock.checkTimer.mockReturnValue(false);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Setting_autoEquipBoosters')) return 'true';
        if (k.endsWith('Temp_autoLoop')) return 'true';
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition true when all gates pass', () => {
      TimerHelperMock.checkTimer.mockReturnValue(true);
      getStoredValueMock.mockImplementation((k: string) => {
        if (k.endsWith('Setting_autoEquipBoosters')) return 'true';
        if (k.endsWith('Temp_autoLoop')) return 'true';
        return undefined;
      });
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('precondition is NOT gated on lastActionPerformed', () => {
      TimerHelperMock.checkTimer.mockReturnValue(true);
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

  describe('getStaleEventIDs (issue #1673)', () => {
    afterEach(() => {
      getStoredValueMock.mockReset();
    });

    it('returns empty list when storage is empty', () => {
      getStoredValueMock.mockReturnValue(undefined);
      expect(getStaleEventIDs(1000)).toEqual([]);
    });

    it('returns empty list when all events are fresh', () => {
      const eventList = {
        event_251: { id: 'event_251', isCompleted: false, next_refresh: 2000 },
        path_event_76: { id: 'path_event_76', isCompleted: false, next_refresh: 3000 },
      };
      getStoredValueMock.mockReturnValue(JSON.stringify(eventList));
      expect(getStaleEventIDs(1000)).toEqual([]);
    });

    describe('mythic wave due (#1962)', () => {
      const { checkTimerMustExist } = jest.requireMock('../../src/Helper/TimerHelper');
      const store = (plusEventMythic: string, mythic: object) => getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Setting_plusEventMythic')) return plusEventMythic;
        if (key.endsWith('Temp_eventsList')) return JSON.stringify({
          event_306: { id: 'event_306', isCompleted: false, next_refresh: 2000 },
          mythic_event_307: { id: 'mythic_event_307', isMythic: true, isCompleted: false, next_refresh: 2000, ...mythic },
        });
        return undefined;
      });
      beforeEach(() => checkTimerMustExist.mockImplementation((name: string) => name === 'eventMythicNextWave'));
      afterEach(() => checkTimerMustExist.mockReset().mockReturnValue(false));

      it('returns the mythic event although its next_refresh is ahead, and no other', () => {
        store('true', {});
        expect(getStaleEventIDs(1000)).toEqual(['mythic_event_307']);
      });

      it('waits while the wave timer runs', () => {
        checkTimerMustExist.mockReturnValue(false);
        store('true', {});
        expect(getStaleEventIDs(1000)).toEqual([]);
      });

      it('leaves a completed event and a switched-off +Mythic alone', () => {
        store('true', { isCompleted: true });
        expect(getStaleEventIDs(1000)).toEqual([]);
        store('false', {});
        expect(getStaleEventIDs(1000)).toEqual([]);
      });
    });

    it('skips completed events even if next_refresh is stale', () => {
      const eventList = {
        old_event: { id: 'old_event', isCompleted: true, next_refresh: 100 },
      };
      getStoredValueMock.mockReturnValue(JSON.stringify(eventList));
      expect(getStaleEventIDs(1000)).toEqual([]);
    });

    it('returns the stale event when fresh event is listed first (Issue #1673)', () => {
      // Reproduces issue #1673: event_251 (Plus event) was fresh, but a stale
      // path_event_76 (Path of Attraction) entry kept the precondition firing.
      // Without this fix, fn would parse event_251 (eventIDs[0]) and leave the
      // stale PoA entry untouched, looping forever.
      const eventList = {
        event_251: { id: 'event_251', isCompleted: false, next_refresh: 5000 },
        path_event_76: { id: 'path_event_76', isCompleted: false, next_refresh: 100 },
      };
      getStoredValueMock.mockReturnValue(JSON.stringify(eventList));
      expect(getStaleEventIDs(1000)).toEqual(['path_event_76']);
    });

    it('returns multiple stale events in insertion order', () => {
      const eventList = {
        a: { id: 'a', isCompleted: false, next_refresh: 100 },
        b: { id: 'b', isCompleted: false, next_refresh: 5000 },
        c: { id: 'c', isCompleted: false, next_refresh: 200 },
      };
      getStoredValueMock.mockReturnValue(JSON.stringify(eventList));
      expect(getStaleEventIDs(1000)).toEqual(['a', 'c']);
    });

    it('treats missing or non-finite next_refresh as stale', () => {
      const eventList = {
        no_refresh: { id: 'no_refresh', isCompleted: false },
        nan_refresh: { id: 'nan_refresh', isCompleted: false, next_refresh: 'oops' },
      };
      getStoredValueMock.mockReturnValue(JSON.stringify(eventList));
      expect(getStaleEventIDs(1000).sort()).toEqual(['nan_refresh', 'no_refresh']);
    });

    it('returns sentinel ID on malformed JSON to preserve fallback parse', () => {
      getStoredValueMock.mockReturnValue('not-json');
      const result = getStaleEventIDs(1000);
      expect(result).toEqual(['__parse_error__']);
    });
  });

  describe('expired-event cleanup (issue #1738)', () => {
    beforeEach(() => {
      getStoredValueMock.mockReset();
      setStoredValueMock.mockReset();
      deleteStoredValueMock.mockReset();
    });

    it('pruneExpiredEvents drops entries with seconds_before_end <= now and persists', () => {
      const now = 2_000_000;
      const eventList: Record<string, any> = {
        expired_event: { id: 'expired_event', seconds_before_end: 1_500_000, isCompleted: false },
        future_event: { id: 'future_event', seconds_before_end: 3_000_000, isCompleted: false },
      };
      pruneExpiredEvents(eventList, now);
      expect(eventList).toEqual({
        future_event: { id: 'future_event', seconds_before_end: 3_000_000, isCompleted: false },
      });
      expect(setStoredValueMock).toHaveBeenCalledTimes(1);
      expect(deleteStoredValueMock).not.toHaveBeenCalled();
    });

    it('pruneExpiredEvents deletes the storage key when every entry was expired', () => {
      const now = 2_000_000;
      const eventList: Record<string, any> = {
        expired_a: { id: 'expired_a', seconds_before_end: 1_000_000 },
        expired_b: { id: 'expired_b', seconds_before_end: 1_500_000 },
      };
      pruneExpiredEvents(eventList, now);
      expect(eventList).toEqual({});
      expect(deleteStoredValueMock).toHaveBeenCalledTimes(1);
      expect(setStoredValueMock).not.toHaveBeenCalled();
    });

    it('pruneExpiredEvents leaves entries without seconds_before_end alone', () => {
      const now = 2_000_000;
      const eventList: Record<string, any> = {
        partial_event: { id: 'partial_event', isCompleted: false },
        bad_value: { id: 'bad_value', seconds_before_end: 'not-a-number' },
      };
      pruneExpiredEvents(eventList, now);
      expect(eventList).toEqual({
        partial_event: { id: 'partial_event', isCompleted: false },
        bad_value: { id: 'bad_value', seconds_before_end: 'not-a-number' },
      });
      expect(setStoredValueMock).not.toHaveBeenCalled();
      expect(deleteStoredValueMock).not.toHaveBeenCalled();
    });

    it('pruneExpiredEvents is a no-op when no entry is expired', () => {
      const now = 2_000_000;
      const eventList: Record<string, any> = {
        future_event: { id: 'future_event', seconds_before_end: 3_000_000 },
      };
      pruneExpiredEvents(eventList, now);
      expect(setStoredValueMock).not.toHaveBeenCalled();
      expect(deleteStoredValueMock).not.toHaveBeenCalled();
    });

    it('getStaleEventIDs prunes expired entries before returning the stale list', () => {
      const now = 2_000_000;
      const eventList = {
        expired_event: { id: 'expired_event', seconds_before_end: 1_500_000, next_refresh: 100, isCompleted: false },
        stale_future_event: { id: 'stale_future_event', seconds_before_end: 3_000_000, next_refresh: 100, isCompleted: false },
      };
      getStoredValueMock.mockReturnValueOnce(JSON.stringify(eventList));
      const stale = getStaleEventIDs(now);
      expect(stale).toEqual(['stale_future_event']);
      // Persistence call from pruneExpiredEvents.
      expect(setStoredValueMock).toHaveBeenCalledTimes(1);
    });

    it('getStaleEventIDs does not include the expired event in the stale list (issue #1738 loop guard)', () => {
      const now = 2_000_000;
      const eventList = {
        // Mirrors the lively_scene_event_12 entry from the bug report.
        lively_scene_event_12: {
          id: 'lively_scene_event_12',
          seconds_before_end: 1_000_000,
          next_refresh: 1_500_000,
          isCompleted: false,
        },
      };
      getStoredValueMock.mockReturnValueOnce(JSON.stringify(eventList));
      const stale = getStaleEventIDs(now);
      expect(stale).toEqual([]);
      expect(deleteStoredValueMock).toHaveBeenCalledTimes(1);
    });
  });

  // Measured 2026-09-09: the cached girl count held 3 for a whole session
  // while the account owned 13, and nothing on the run's path carries the
  // girl list -- only this handler walks to the waifu page. On the weekly
  // timer both Place of Power and Path of Attraction would have stayed shut
  // for a week on an account that had already earned them.
  describe('handleHaremSize refresh cadence', () => {
    const handler = pipeline.find(h => h.name === 'handleHaremSize')!;
    const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const HOUR = 60 * 60;
    const WEEK = 7 * 24 * HOUR;

    const cachedHarem = (count: number, ageSeconds: number) => {
      getStoredJSONMock.mockImplementation((key: string, fallback: unknown) =>
        key.endsWith('Temp_HaremSize')
          ? { count, count_date: Date.now() - ageSeconds * 1000 }
          : fallback);
    };

    beforeEach(() => {
      getStoredValueMock.mockImplementation((key: string) =>
        key.endsWith('Temp_autoLoop') ? 'true' : undefined);
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => {
        if (key === 'HaremSizeGate') return 10;
        if (key === 'HaremSizeGateExpirationSecs') return HOUR;
        if (key === 'HaremMaxSizeExpirationSecs') return WEEK;
        return key;
      });
    });

    afterEach(() => {
      getStoredJSONMock.mockImplementation((_key: string, fallback: unknown) => fallback);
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

  describe('handleQuest', () => {
    const handler = pipeline.find(h => h.name === 'handleQuest')!;

    beforeEach(() => {
      getStoredValueMock.mockReset();
      setStoredValueMock.mockReset();
      deleteStoredValueMock.mockReset();
    });

    it('outfit marker disables autoQuest, resets the marker, and sets paranoiaQuestBlocked', async () => {
      // Storage reads return 'true' for autoQuest, 'false' for autoSideQuest,
      // 'false' for autoTrollBattleSaveQuest, 'outfit' for the marker.
      // Order matches the reads inside step.fn.
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return 'outfit';
        if (key.endsWith('Setting_autoQuest')) return 'true';
        if (key.endsWith('Setting_autoSideQuest')) return 'false';
        return undefined;
      });
      // Provide a stub DOM input so the autoQuest checkbox toggle does not
      // throw. The handler reads document.getElementById('autoQuest').
      const stubInput = { checked: true } as unknown as HTMLInputElement;
      jest.spyOn(document, 'getElementById').mockImplementation((id: string) =>
        id === 'autoQuest' || id === 'autoSideQuest' ? (stubInput as unknown as HTMLElement) : null
      );

      const ctx = makeCtx({ canCollectCompetitionActive: true });
      await handler.steps[0].fn(ctx);

      // Marker reset to 'none', autoQuest disabled, paranoiaQuestBlocked set.
      const writes = setStoredValueMock.mock.calls.map(c => [c[0], c[1]]);
      expect(writes).toContainEqual([
        expect.stringContaining('Temp_paranoiaQuestBlocked'),
        'true',
      ]);
      expect(writes).toContainEqual([
        expect.stringContaining('Setting_autoQuest'),
        'false',
      ]);
      expect(writes).toContainEqual([
        expect.stringContaining('Temp_questRequirement'),
        'none',
      ]);
      // ctx.busy stays false (no continuation).
      expect(ctx.busy).toBe(false);

      jest.restoreAllMocks();
    });

    it('outfit marker also disables autoSideQuest when it is enabled', async () => {
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return 'outfit';
        if (key.endsWith('Setting_autoQuest')) return 'false';
        if (key.endsWith('Setting_autoSideQuest')) return 'true';
        return undefined;
      });
      const stubInput = { checked: true } as unknown as HTMLInputElement;
      jest.spyOn(document, 'getElementById').mockImplementation((id: string) =>
        id === 'autoQuest' || id === 'autoSideQuest' ? (stubInput as unknown as HTMLElement) : null
      );

      const ctx = makeCtx({ canCollectCompetitionActive: true });
      await handler.steps[0].fn(ctx);

      const writes = setStoredValueMock.mock.calls.map(c => [c[0], c[1]]);
      expect(writes).toContainEqual([
        expect.stringContaining('Setting_autoSideQuest'),
        'false',
      ]);
      expect(writes).toContainEqual([
        expect.stringContaining('Temp_questRequirement'),
        'none',
      ]);

      jest.restoreAllMocks();
    });

    // Measured 2026-09-09 on a world-4 account with autoTrollBattle off: a
    // quest step demanded a battle, this branch armed
    // autoTrollBattleSaveQuest and fired once, the fight did not happen, and
    // the branch never ran again -- the marker it had just set was its own
    // gate. handleTrollBattle cannot pick it up either: every arm of its
    // shouldFight requires autoTrollBattle. Twelve minutes of empty ticks
    // followed.
    describe('a quest step that demands a battle, with troll farming off', () => {
        const TrollMock = jest.requireMock('../../src/Module/Troll').Troll as Record<string, jest.Mock>;

        const questWaitsOnBattle = (saveQuestFlag: string) => {
            getStoredValueMock.mockImplementation((key: string) => {
                if (key.endsWith('autoTrollBattleSaveQuest')) return saveQuestFlag;
                if (key.endsWith('Temp_questRequirement')) return 'battle';
                if (key.endsWith('Setting_autoTrollBattle')) return 'false';
                if (key.endsWith('Setting_autoQuest')) return 'true';
                return undefined;
            });
        };

        beforeEach(() => { TrollMock.doBossBattle.mockClear(); });

        it('arms the marker and fights on the first tick', async () => {
            questWaitsOnBattle('false');

            await handler.steps[0].fn(makeCtx({ canCollectCompetitionActive: true }));

            expect(setStoredValueMock.mock.calls.map(c => [c[0], c[1]])).toContainEqual([
                expect.stringContaining('autoTrollBattleSaveQuest'),
                'true',
            ]);
            expect(TrollMock.doBossBattle).toHaveBeenCalled();
        });

        it('keeps trying while the marker is armed and the fight has not happened', async () => {
            questWaitsOnBattle('true');

            await handler.steps[0].fn(makeCtx({ canCollectCompetitionActive: true }));

            expect(TrollMock.doBossBattle).toHaveBeenCalled();
        });

        it('leaves the fight to handleTrollBattle while troll farming is on', async () => {
            getStoredValueMock.mockImplementation((key: string) => {
                if (key.endsWith('autoTrollBattleSaveQuest')) return 'true';
                if (key.endsWith('Temp_questRequirement')) return 'battle';
                if (key.endsWith('Setting_autoTrollBattle')) return 'true';
                if (key.endsWith('Setting_autoQuest')) return 'true';
                return undefined;
            });

            await handler.steps[0].fn(makeCtx({ canCollectCompetitionActive: true }));

            expect(TrollMock.doBossBattle).not.toHaveBeenCalled();
        });
    });

    it('routes home when nothing to do on the quest page (questRequirement none, no energy)', async () => {
      // Regression: after spending quest energy the marker is reset to
      // 'none'. With energy below threshold and the attempt timers idle,
      // the handler does nothing and the bot is stranded on /quest.html,
      // ticking empty every ~2s while other modules never run. The idle
      // guard must route back home.
      const gotoPageMock = jest.requireMock('../../src/Service/PageNavigationService').gotoPage as jest.Mock;
      const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
      const QuestHelperMock = jest.requireMock('../../src/Module/Quest').QuestHelper as Record<string, jest.Mock>;
      const checkTimerMock = jest.requireMock('../../src/Helper/TimerHelper').checkTimer as jest.Mock;
      const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

      gotoPageMock.mockClear();
      // Echo page-id keys so currentPage can match pagesIDQuest exactly.
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      // Attempt timers idle so QuestHelper.run() is NOT triggered.
      checkTimerMock.mockReturnValue(false);
      QuestHelperMock.getEnergy.mockReturnValue(0);
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return 'none';
        return undefined;
      });

      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDQuest' });
      await handler.steps[0].fn(ctx);

      expect(gotoPageMock).toHaveBeenCalledWith('pagesIDHome');
      expect(QuestHelperMock.run).not.toHaveBeenCalled();

      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
      checkTimerMock.mockReturnValue(false);
      QuestHelperMock.getEnergy.mockReturnValue(0);
    });

    it('does NOT route home when not on the quest page (questRequirement none)', async () => {
      const gotoPageMock = jest.requireMock('../../src/Service/PageNavigationService').gotoPage as jest.Mock;
      const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
      const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

      gotoPageMock.mockClear();
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return 'none';
        return undefined;
      });

      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDHome' });
      await handler.steps[0].fn(ctx);

      expect(gotoPageMock).not.toHaveBeenCalled();

      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
    });

    it('routes home when waiting for quest energy on the quest page (questRequirement *23)', async () => {
      // Energy-wait interim guard: questRequirement '*23' with current energy
      // below the needed amount must route home instead of stranding the bot
      // on /quest.html (where handleQuest would tick empty every ~2s).
      const gotoPageMock = jest.requireMock('../../src/Service/PageNavigationService').gotoPage as jest.Mock;
      const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
      const QuestHelperMock = jest.requireMock('../../src/Module/Quest').QuestHelper as Record<string, jest.Mock>;
      const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

      gotoPageMock.mockClear();
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      QuestHelperMock.getEnergy.mockReturnValue(0); // below the 23 needed
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return '*23';
        return undefined;
      });

      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDQuest' });
      await handler.steps[0].fn(ctx);

      expect(gotoPageMock).toHaveBeenCalledWith('pagesIDHome');
      expect(QuestHelperMock.run).not.toHaveBeenCalled();

      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
      QuestHelperMock.getEnergy.mockReturnValue(0);
    });

    it('does NOT route home for the energy-wait state when off the quest page (questRequirement *23)', async () => {
      const gotoPageMock = jest.requireMock('../../src/Service/PageNavigationService').gotoPage as jest.Mock;
      const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
      const QuestHelperMock = jest.requireMock('../../src/Module/Quest').QuestHelper as Record<string, jest.Mock>;
      const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

      gotoPageMock.mockClear();
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      QuestHelperMock.getEnergy.mockReturnValue(0);
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return '*23';
        return undefined;
      });

      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDHome' });
      await handler.steps[0].fn(ctx);

      expect(gotoPageMock).not.toHaveBeenCalled();

      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
      QuestHelperMock.getEnergy.mockReturnValue(0);
    });

    // After the game refused a step for money, QuestHelper.run records the
    // step cost as '$<cost>' and arms NO_MONEY_TIMER. The balance that let the
    // refused click through is the reading this branch would trust again, so
    // it has to wait the back-off out before looking at the money at all.
    describe("the '$' branch after the game refused a step for money", () => {
      const gotoPageMock = () => jest.requireMock('../../src/Service/PageNavigationService').gotoPage as jest.Mock;
      const configMock = () => (jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock }).getHHScriptVars;
      const questMock = () => jest.requireMock('../../src/Module/Quest').QuestHelper as Record<string, jest.Mock>;
      const checkTimerMock = () => jest.requireMock('../../src/Helper/TimerHelper').checkTimer as jest.Mock;
      const getHHVarsMock = () => jest.requireMock('../../src/Helper/HHHelper').getHHVars as jest.Mock;

      function setup(opts: { backoffOver: boolean; money: number; page: string }): AutoLoopContext {
        gotoPageMock().mockClear();
        questMock().run.mockReset();
        questMock().run.mockReturnValue(true);
        checkTimerMock().mockClear();
        configMock().mockImplementation((key: string) => key);
        checkTimerMock().mockImplementation((name: string) => name === 'nextQuestMoneyAttempt' ? opts.backoffOver : false);
        getHHVarsMock().mockImplementation((path: string) => path === 'Hero.currencies.soft_currency' ? opts.money : 100);
        getStoredValueMock.mockImplementation((key: string) => {
          if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
          if (key.endsWith('Temp_questRequirement')) return '$12000';
          return undefined;
        });
        return makeCtx({ canCollectCompetitionActive: true, currentPage: opts.page });
      }

      afterEach(() => {
        configMock().mockImplementation(() => true);
        checkTimerMock().mockReturnValue(false);
        getHHVarsMock().mockReturnValue(100);
        questMock().run.mockReset();
      });

      it('stays away while the back-off runs, even when the balance reads high enough, and goes home', async () => {
        const ctx = setup({ backoffOver: false, money: 51926, page: 'pagesIDQuest' });

        await handler.steps[0].fn(ctx);

        expect(checkTimerMock()).toHaveBeenCalledWith('nextQuestMoneyAttempt');
        expect(questMock().run).not.toHaveBeenCalled();
        expect(gotoPageMock()).toHaveBeenCalledWith('pagesIDHome');
      });

      it('resumes once the back-off is over and the balance covers the step', async () => {
        const ctx = setup({ backoffOver: true, money: 51926, page: 'pagesIDHome' });

        await handler.steps[0].fn(ctx);

        expect(questMock().run).toHaveBeenCalled();
        expect(setStoredValueMock.mock.calls).toContainEqual([
          expect.stringContaining('Temp_questRequirement'), 'none',
        ]);
      });

      it('keeps waiting after the back-off while the balance is still short', async () => {
        const ctx = setup({ backoffOver: true, money: 5000, page: 'pagesIDHome' });

        await handler.steps[0].fn(ctx);

        expect(questMock().run).not.toHaveBeenCalled();
      });
    });

    it('derives busy from QuestHelper.run() so a failed nav does not starve later handlers (issue #1752)', async () => {
      // none-branch: handleQuest used to set ctx.busy=true optimistically before
      // QuestHelper.run(). When run() navigated to an unreachable URL (e.g.
      // /side-quests.html before #1751) the nav silently failed but busy stayed
      // true, blocking every handler after handleQuest (Pantheon/PentaDrill/
      // Labyrinth) -> their pInfo timers never set ("No timer"). busy must now
      // reflect run()'s actual navigation result.
      const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
      const QuestHelperMock = jest.requireMock('../../src/Module/Quest').QuestHelper as Record<string, jest.Mock>;
      const checkTimerMock = jest.requireMock('../../src/Helper/TimerHelper').checkTimer as jest.Mock;
      const ParanoiaServiceMock = jest.requireMock('../../src/Service/ParanoiaService').ParanoiaService as { checkParanoiaSpendings: jest.Mock };
      const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

      QuestHelperMock.run.mockReset();
      checkTimerMock.mockReturnValue(true);             // main/side attempt timers idle
      ParanoiaServiceMock.checkParanoiaSpendings.mockReturnValue(1); // satisfies the energy/paranoia gate
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('autoTrollBattleSaveQuest')) return 'false';
        if (key.endsWith('Temp_questRequirement')) return 'none';
        return undefined;
      });

      // Off the quest page so the idle-home guard does not fire; busy is purely run()'s result.
      QuestHelperMock.run.mockReturnValueOnce(false);
      const ctxFail = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDHome' });
      await handler.steps[0].fn(ctxFail);
      expect(QuestHelperMock.run).toHaveBeenCalled();
      expect(ctxFail.busy).toBe(false);

      QuestHelperMock.run.mockReturnValueOnce(true);
      const ctxOk = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDHome' });
      await handler.steps[0].fn(ctxOk);
      expect(ctxOk.busy).toBe(true);

      ConfigHelperMock.getHHScriptVars.mockImplementation(originalGetHHScriptVars ?? (() => true));
      QuestHelperMock.run.mockReset();
      checkTimerMock.mockReturnValue(false);
      ParanoiaServiceMock.checkParanoiaSpendings.mockReturnValue(0);
    });
  });

  describe('battle-result page guard (issue #1740)', () => {
    // Regression for issue #1740: handleGenericBattle (which parses the
    // post-fight reward popup and writes raid girl shards back to storage) runs
    // AFTER handleTrollBattle in the pipeline. Without a page guard on
    // handleTrollBattle it wins the tick on the troll-battle result page and
    // navigates away before the reward is read. The raid
    // girl's shard count never reached 100, so getRaidToFight never cleared the
    // selector and the bot fought the same raid troll forever. The fix gives
    // handleTrollBattle the same battle-result-page guard handleGenericBattle
    // already has, so it yields those pages.
    const trollHandler = pipeline.find(h => h.name === 'handleTrollBattle')!;
    const genericHandler = pipeline.find(h => h.name === 'handleGenericBattle')!;
    const TrollMock = jest.requireMock('../../src/Module/Troll').Troll as Record<string, jest.Mock>;
    const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

    beforeEach(() => {
      getStoredValueMock.mockReset();
      getStoredValueMock.mockImplementation((key: string) => key.endsWith('Temp_autoLoop') ? 'true' : undefined);
      // Make page-ID lookups echo the key so currentPage can match exactly.
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      TrollMock.isTrollFightActivated = jest.fn().mockReturnValue(true);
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

    it('handleTrollBattle precondition returns false on the troll-battle result page', () => {
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDTrollBattle' });
      expect(trollHandler.precondition(ctx)).toBe(false);
    });

    it('handleGenericBattle precondition returns true on the troll-battle result page', () => {
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDTrollBattle' });
      expect(genericHandler.precondition(ctx)).toBe(true);
    });

    it('handleTrollBattle precondition still passes on a non-battle page (e.g. pre-battle)', () => {
      // The precondition also asks whether there is a fight to do, so give it one.
      getStoredValueMock.mockImplementation((key: string) => {
        if (key.endsWith('Temp_autoLoop') || key.endsWith('Setting_autoTrollBattle')) return 'true';
        if (key.endsWith('Temp_battlePowerRequired')) return '0';
        return undefined;
      });
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'troll-pre-battle.html', currentPower: 20 });
      expect(trollHandler.precondition(ctx)).toBe(true);
    });

    it.each([
      'pagesIDLeagueBattle',
      'pagesIDTrollBattle',
      'pagesIDSeasonBattle',
      'pagesIDPvpArena',
      'pagesIDPentaDrillBattle',
      'pagesIDPantheonBattle',
      'pagesIDLabyrinthBattle',
    ])('handleTrollBattle yields battle-result page %s', (page) => {
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: page });
      expect(trollHandler.precondition(ctx)).toBe(false);
    });

    it('handleGenericBattle precondition returns true on the new pvp-arena result page', () => {
      // The game moved season fights to /pvp-arena.html (July 2026). Without
      // this page in the battle-result list the script never takes over after
      // a season fight (no skip, no confirm, no return to the arena).
      const ctx = makeCtx({ canCollectCompetitionActive: true, currentPage: 'pagesIDPvpArena' });
      expect(genericHandler.precondition(ctx)).toBe(true);
    });
  });

  describe('handleMissions quest-page yield (issue: quest restart loop)', () => {
    const missionsHandler = pipeline.find(h => h.name === 'handleMissions')!;
    const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
    const originalGetHHScriptVars = ConfigHelperMock.getHHScriptVars.getMockImplementation();

    const checkTimerMock = jest.requireMock('../../src/Helper/TimerHelper').checkTimer as jest.Mock;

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
    const seasonHandler = pipeline.find(h => h.name === 'handleSeason')!;
    const leagueHandler = pipeline.find(h => h.name === 'handleLeague')!;
    const TimerMock = jest.requireMock('../../src/Helper/TimerHelper') as Record<string, jest.Mock>;
    const LeagueMock = jest.requireMock('../../src/Module/League').LeagueHelper as Record<string, jest.Mock>;
    const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };

    afterEach(() => {
      jest.restoreAllMocks();
      getStoredValueMock.mockReset();
      getStoredValueMock.mockReturnValue('[]');
      TimerMock.checkTimer.mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(-1);
      LeagueMock.isTimeToFight.mockReturnValue(true);
      ConfigHelperMock.getHHScriptVars.mockReturnValue(true);
    });

    it('handleSeason repeats after launching a fight', async () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(true);
      jest.spyOn(Season, 'run').mockResolvedValue(true);
      const result = await seasonHandler.steps[0].fn(makeCtx());
      expect(result).toEqual({ ok: true, repeat: true });
    });

    it('handleSeason completes when the fight could not be launched', async () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(true);
      jest.spyOn(Season, 'run').mockResolvedValue(false);
      const result = await seasonHandler.steps[0].fn(makeCtx());
      expect(result).toEqual({ ok: true });
    });

    it('handleSeason holds the slot during the short inter-fight pause', async () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(5);
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      const ctx = makeCtx({ currentPage: 'pagesIDHome' });
      const result = await seasonHandler.steps[0].fn(ctx);
      expect(result).toEqual({ ok: true, repeat: true });
      expect(ctx.lastActionPerformed).toBe('season');
    });

    it('handleSeason does not hold the pause slot on the season battle page', async () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(5);
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      const ctx = makeCtx({ currentPage: 'pagesIDSeasonBattle' });
      const result = await seasonHandler.steps[0].fn(ctx);
      expect(result).toEqual({ ok: true });
    });

    it('handleSeason does not hold the pause slot on the new pvp-arena battle page', async () => {
      // Season fights land on /pvp-arena.html since July 2026; the slot must
      // be released there too so handleGenericBattle can take over the result.
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(5);
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      const ctx = makeCtx({ currentPage: 'pagesIDPvpArena' });
      const result = await seasonHandler.steps[0].fn(ctx);
      expect(result).toEqual({ ok: true });
    });

    it('handleSeason precondition stays true during the inter-fight pause', () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(5);
      getStoredValueMock.mockReturnValue('true');
      const ctx = makeCtx({ canCollectCompetitionActive: true });
      expect(seasonHandler.precondition(ctx)).toBe(true);
    });

    it('handleSeason precondition releases once only a long timer remains', () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(1800);
      getStoredValueMock.mockReturnValue('true');
      const ctx = makeCtx({ canCollectCompetitionActive: true });
      expect(seasonHandler.precondition(ctx)).toBe(false);
    });

    it('handleSeason arms a short retry timer when blocked only by a missing booster', async () => {
      // Regression: season blocked purely by a missing booster used to get
      // the same 15-17 min "wait for energy" timer as every other reason to
      // wait, even though handleAutoEquipBoosters typically fixes a missing
      // booster within seconds. Expect a short (60-120s) retry instead.
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      jest.spyOn(Season, 'isBlockedOnlyByMissingBooster').mockReturnValue(true);
      TimerMock.getSecondsLeft.mockReturnValue(-1); // not in the inter-fight pause
      TimerMock.checkTimer.mockReturnValue(true); // nextSeasonTime expired
      const result = await seasonHandler.steps[0].fn(makeCtx());
      expect(result).toEqual({ ok: true });
      expect(TimerMock.setTimer).toHaveBeenCalledWith('nextSeasonTime', expect.any(Number));
      const armedSeconds = TimerMock.setTimer.mock.calls.find(call => call[0] === 'nextSeasonTime')![1];
      expect(armedSeconds).toBeGreaterThanOrEqual(60);
      expect(armedSeconds).toBeLessThanOrEqual(120);
    });

    it('handleSeason keeps the long timer when not blocked only by a missing booster', async () => {
      jest.spyOn(Season, 'isTimeToFight').mockReturnValue(false);
      jest.spyOn(Season, 'isBlockedOnlyByMissingBooster').mockReturnValue(false);
      TimerMock.getSecondsLeft.mockReturnValue(-1);
      TimerMock.checkTimer.mockReturnValue(true);
      const HHHelperMock = jest.requireMock('../../src/Helper/HHHelper') as { getHHVars: jest.Mock };
      HHHelperMock.getHHVars.mockReturnValue(0); // next_refresh_ts === 0 branch
      const result = await seasonHandler.steps[0].fn(makeCtx());
      expect(result).toEqual({ ok: true });
      const armedSeconds = TimerMock.setTimer.mock.calls.find(call => call[0] === 'nextSeasonTime')![1];
      expect(armedSeconds).toBeGreaterThanOrEqual(15 * 60);
      expect(armedSeconds).toBeLessThanOrEqual(17 * 60);
    });

    it('handleLeague repeats while no stop timer was armed', async () => {
      LeagueMock.isTimeToFight.mockReturnValue(true);
      TimerMock.checkTimer.mockReturnValue(true); // no pending nextLeaguesTime
      const result = await leagueHandler.steps[0].fn(makeCtx());
      expect(result).toEqual({ ok: true, repeat: true });
    });

    it('handleLeague completes once doLeagueBattle armed a stop timer', async () => {
      LeagueMock.isTimeToFight.mockReturnValue(true);
      TimerMock.checkTimer.mockReturnValue(false); // nextLeaguesTime pending
      const result = await leagueHandler.steps[0].fn(makeCtx());
      expect(result).toEqual({ ok: true });
    });

    it('handleLeague does not hold the slot on the league battle page', async () => {
      // Regression for #1796: on the league-battle result page doLeagueBattle
      // is a no-op that arms no timer, so checkTimer stays true. Without the
      // page guard the slot-hold repeats forever and starves handleGenericBattle
      // (the block that parses the result and navigates on), freezing the script
      // on the result panel. The run must complete here so the slot is released.
      LeagueMock.isTimeToFight.mockReturnValue(true);
      TimerMock.checkTimer.mockReturnValue(true); // timer expired -> would repeat off-page
      ConfigHelperMock.getHHScriptVars.mockImplementation((key: string) => key);
      const ctx = makeCtx({ currentPage: 'pagesIDLeagueBattle' });
      const result = await leagueHandler.steps[0].fn(ctx);
      expect(result).toEqual({ ok: true });
    });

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

  /**
   * Auto-Mystery owns a block instead of being a tail call inside
   * SultryMysteries.parse, so it appears in the Block Order UI and no longer
   * starts a fresh click chain on every tick that re-parses the event page.
   */
  describe('handleSultryMysteries', () => {
    const handler = pipeline.find(h => h.name === 'handleSultryMysteries')!;
    const TimerHelperMock = jest.requireMock('../../src/Helper/TimerHelper') as { checkTimer: jest.Mock };
    const EventModuleMock = jest.requireMock('../../src/Module/Events/EventModule') as { EventModule: { getEventIDsByType: jest.Mock } };
    const SMMock = jest.requireMock('../../src/Module/Events/SultryMysteries') as {
      SultryMysteries: { isAutoOpenEnabled: jest.Mock; autoOpenGrid: jest.Mock; autoOpenRunning: boolean };
    };

    beforeEach(() => {
      getStoredValueMock.mockImplementation((k: string) => k.endsWith('Temp_autoLoop') ? 'true' : undefined);
      TimerHelperMock.checkTimer.mockReturnValue(true);
      EventModuleMock.EventModule.getEventIDsByType.mockReturnValue(['sm_event_47']);
      SMMock.SultryMysteries.isAutoOpenEnabled.mockReturnValue(true);
      SMMock.SultryMysteries.autoOpenGrid.mockReturnValue(true);
      SMMock.SultryMysteries.autoOpenRunning = false;
    });

    afterEach(() => {
      getStoredValueMock.mockReset();
      TimerHelperMock.checkTimer.mockReturnValue(false);
      EventModuleMock.EventModule.getEventIDsByType.mockReturnValue([]);
      SMMock.SultryMysteries.isAutoOpenEnabled.mockReturnValue(false);
      SMMock.SultryMysteries.autoOpenGrid.mockReset().mockReturnValue(false);
      SMMock.SultryMysteries.autoOpenRunning = false;
    });

    it('exists in pipeline and is reorderable relative to the other blocks', () => {
      expect(handler).toBeDefined();
      const idxParsing = pipeline.findIndex(h => h.name === 'handleEventParsing');
      const idxSM = pipeline.findIndex(h => h.name === 'handleSultryMysteries');
      const idxHome = pipeline.findIndex(h => h.name === 'handleGoHome');
      expect(idxParsing).toBeLessThan(idxSM);
      expect(idxSM).toBeLessThan(idxHome);
    });

    it('precondition true when the setting, the timer and an active event line up', () => {
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('precondition false when Auto-Mystery is off', () => {
      SMMock.SultryMysteries.isAutoOpenEnabled.mockReturnValue(false);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false while the key-check timer is still running', () => {
      TimerHelperMock.checkTimer.mockReturnValue(false);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('precondition false without an active Sultry Mysteries event', () => {
      EventModuleMock.EventModule.getEventIDsByType.mockReturnValue([]);
      expect(handler.precondition(makeCtx())).toBe(false);
    });

    it('keeps the slot while a grid run is in progress, even without a registry entry', () => {
      // The registry entry can disappear mid-run (event pruning); the running
      // chain must not have the page pulled out from under it.
      EventModuleMock.EventModule.getEventIDsByType.mockReturnValue([]);
      SMMock.SultryMysteries.autoOpenRunning = true;
      expect(handler.precondition(makeCtx())).toBe(true);
    });

    it('precondition false when another block already acted this tick', () => {
      expect(handler.precondition(makeCtx({ lastActionPerformed: 'league' }))).toBe(false);
      expect(handler.precondition(makeCtx({ lastActionPerformed: 'sultryMysteries' }))).toBe(true);
    });

    it('step drives the grid for the active event and holds the slot', async () => {
      const ctx = makeCtx();
      const result = await handler.steps[0].fn(ctx);
      expect(SMMock.SultryMysteries.autoOpenGrid).toHaveBeenCalledWith('sm_event_47');
      expect(ctx.busy).toBe(true);
      expect(ctx.lastActionPerformed).toBe('sultryMysteries');
      expect(result).toEqual({ ok: true });
    });

    it('step ends the run when the event vanished between precondition and step', async () => {
      EventModuleMock.EventModule.getEventIDsByType.mockReturnValue([]);
      const ctx = makeCtx();
      expect(await handler.steps[0].fn(ctx)).toEqual({ ok: true, done: true });
      expect(SMMock.SultryMysteries.autoOpenGrid).not.toHaveBeenCalled();
    });
  });
});

describe('handleQuest precondition: a waiting quest does not start the block', () => {
  const handler = pipeline.find(h => h.name === 'handleQuest')!;
  const getStored = getStoredValue as jest.Mock;
  const setStored = setStoredValue as jest.Mock;
  const QuestMock = jest.requireMock('../../src/Module/Quest').QuestHelper as Record<string, jest.Mock>;
  const ConfigMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
  const checkTimerMock = jest.requireMock('../../src/Helper/TimerHelper').checkTimer as jest.Mock;
  const store = (values: Record<string, string | undefined>) => getStored.mockImplementation((key: string) => {
    const k = key.replace('HHAuto_', '');
    return k in values ? values[k] : undefined;
  });
  const base = { Temp_autoLoop: 'true', Setting_autoQuest: 'true', Temp_autoTrollBattleSaveQuest: 'false', Setting_autoQuestThreshold: '0' };
  const ctx = (over: Partial<AutoLoopContext> = {}) => makeCtx({ canCollectCompetitionActive: true, ...over });

  beforeEach(() => {
    getStored.mockReset();
    setStored.mockReset();
    ConfigMock.getHHScriptVars.mockImplementation((key: string) => key === 'pagesIDQuest' ? 'quest' : true);
    QuestMock.getEnergy.mockReturnValue(5);
    checkTimerMock.mockReturnValue(true);
    _resetQuestIdleCacheForTests();
  });

  it('stays idle while the quest waits for energy, and records the block for paranoia', () => {
    store({ ...base, Temp_questRequirement: '*20' });
    expect(handler.precondition(ctx())).toBe(false);
    expect(setStored).toHaveBeenCalledWith('HHAuto_Temp_paranoiaQuestBlocked', 'true');
  });

  it('starts once the energy is there', () => {
    QuestMock.getEnergy.mockReturnValue(25);
    store({ ...base, Temp_questRequirement: '*20' });
    expect(handler.precondition(ctx())).toBe(true);
  });

  it('starts on the quest page, which the step leaves', () => {
    store({ ...base, Temp_questRequirement: '*20' });
    expect(handler.precondition(ctx({ currentPage: 'quest' }))).toBe(true);
  });

  it('stays idle while battle power is missing, starts when it is there', () => {
    store({ ...base, Temp_questRequirement: 'P10' });
    expect(handler.precondition(ctx({ currentPower: 3 }))).toBe(false);
    _resetQuestIdleCacheForTests();
    expect(handler.precondition(ctx({ currentPower: 12 }))).toBe(true);
  });

  it('stays idle with nothing to do, starts when energy is above the threshold', () => {
    store({ ...base, Temp_questRequirement: 'none', Setting_autoQuestThreshold: '10' });
    expect(handler.precondition(ctx())).toBe(false);
    _resetQuestIdleCacheForTests();
    QuestMock.getEnergy.mockReturnValue(30);
    expect(handler.precondition(ctx())).toBe(true);
  });

  it('always starts for the one-shot branches', () => {
    for (const req of ['outfit', 'unknownQuestButton', 'errorInAutoBattle', 'garbage']) {
      _resetQuestIdleCacheForTests();
      store({ ...base, Temp_questRequirement: req });
      expect(handler.precondition(ctx())).toBe(true);
    }
  });
});

// #1488: Boss Bang runs build -> fight -> claim, and the held run re-checks
// this precondition after every reload.
describe('handleBossBangFight (issue #1488)', () => {
  const { BossBang } = require('../../src/Module/Events/BossBang') as typeof import('../../src/Module/Events/BossBang');
  const handler = pipeline.find(h => h.name === 'handleBossBangFight')!;
  const TimerHelperMock = jest.requireMock('../../src/Helper/TimerHelper') as { checkTimer: jest.Mock };
  const ConfigHelperMock = jest.requireMock('../../src/Helper/ConfigHelper').ConfigHelper as { getHHScriptVars: jest.Mock };
  const EventModuleMock = jest.requireMock('../../src/Module/Events/EventModule') as { EventModule: { getEventIDsByType: jest.Mock } };
  const pages: Record<string, string> = { pagesIDEvent: 'event', pagesIDBossBang: 'boss-bang-battle', pagesIDAddBossBangTeam: 'add-boss-bang-team' };

  beforeEach(() => {
    getStoredValueMock.mockImplementation((k: string) =>
      k.endsWith('Temp_autoLoop') || k.endsWith('Setting_bossBangEvent') ? 'true' : undefined);
    TimerHelperMock.checkTimer.mockReturnValue(true);
    ConfigHelperMock.getHHScriptVars.mockImplementation((k: string) => pages[k] ?? true);
    jest.spyOn(BossBang, 'isOnEventTab').mockReturnValue(false);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    getStoredValueMock.mockReset();
    TimerHelperMock.checkTimer.mockReturnValue(false);
    ConfigHelperMock.getHHScriptVars.mockReset().mockReturnValue(true);
    EventModuleMock.EventModule.getEventIDsByType.mockReturnValue([]);
  });

  it('goes to a parsed, unfinished event from home, not only to one due for a re-parse', () => {
    EventModuleMock.EventModule.getEventIDsByType.mockReturnValue(['boss_bang_event_7']);
    expect(handler.precondition(makeCtx({ bossBangEventIDs: [] }))).toBe(true);
  });

  it('stays idle with no Boss Bang event known', () => {
    expect(handler.precondition(makeCtx())).toBe(false);
  });

  it('validates a team only on a team page the run opened itself', () => {
    const building = jest.spyOn(BossBang, 'isBuildingTeam').mockReturnValue(false);
    expect(handler.precondition(makeCtx({ currentPage: 'add-boss-bang-team' }))).toBe(false);
    building.mockReturnValue(true);
    expect(handler.precondition(makeCtx({ currentPage: 'add-boss-bang-team' }))).toBe(true);
  });

  it('holds the battle page so the result popup is closed', () => {
    expect(handler.precondition(makeCtx({ currentPage: 'boss-bang-battle' }))).toBe(true);
  });

  it('lets a finished event go once it is marked completed', () => {
    (BossBang.isOnEventTab as jest.Mock).mockReturnValue(true);
    jest.spyOn(BossBang, 'nextStep').mockReturnValue('done');
    jest.spyOn(BossBang, 'targetEventID').mockReturnValue('boss_bang_event_7');
    const marked = jest.spyOn(BossBang, 'isMarkedCompleted').mockReturnValue(false);
    expect(handler.precondition(makeCtx({ currentPage: 'event' }))).toBe(true);
    marked.mockReturnValue(true);
    expect(handler.precondition(makeCtx({ currentPage: 'event' }))).toBe(false);
  });
});
