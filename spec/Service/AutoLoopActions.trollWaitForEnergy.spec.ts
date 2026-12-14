// AutoLoopActions.trollWaitForEnergy.spec.ts -- Verifies that
// handleTrollBattle sets and clears the trollWaitForEnergy storage flag
// (issue #1708). The flag replaces the old ctx.busy / lastAction="troll"
// wait-marker which blocked every classic AutoLoop handler that gates on
// lastAction === "none" (League self-skip, Season, Quest, Champion, ...).
//
// Only the wait-branch path is exercised here because the four positive
// battle paths are covered by AutoLoopActions.wouldFightWithPower.spec.ts.

jest.mock("../../src/Helper/StorageHelper", () => ({
    getStoredValue: jest.fn(),
    setStoredValue: jest.fn(),
    deleteStoredValue: jest.fn(),
    getStoredJSON: jest.fn().mockReturnValue({}),
}));

jest.mock("../../src/Helper/HeroHelper", () => ({
    getHero: jest.fn(),
    HeroHelper: {},
}));

jest.mock("../../src/Helper/HHHelper", () => ({
    getHHVars: jest.fn(),
}));

jest.mock("../../src/Helper/ConfigHelper", () => ({
    ConfigHelper: { getHHScriptVars: jest.fn().mockReturnValue(undefined) },
}));

jest.mock("../../src/Helper/TimeHelper", () => ({
    getLimitTimeBeforeEnd: jest.fn().mockReturnValue(0),
    randomInterval: jest.fn().mockReturnValue(60),
}));

jest.mock("../../src/Helper/TimerHelper", () => ({
    checkTimer: jest.fn().mockReturnValue(false),
    checkTimerMustExist: jest.fn().mockReturnValue(false),
    getSecondsLeft: jest.fn().mockReturnValue(0),
    getTimer: jest.fn().mockReturnValue(0),
    setTimer: jest.fn(),
}));

jest.mock("../../src/Module/Troll", () => ({
    Troll: {
        isTrollFightActivated: jest.fn().mockReturnValue(true),
        doBossBattle: jest.fn(),
        canBuyFight: jest.fn().mockReturnValue({ canBuy: false }),
        canBuyFightForRaid: jest.fn().mockReturnValue({ canBuy: false }),
        getLastTrollIdAvailable: jest.fn().mockReturnValue(undefined),
        getTrollIdToFight: jest.fn().mockReturnValue(undefined),
    },
}));

jest.mock("../../src/Module/Events/EventModule", () => ({
    EventModule: {
        getEventGirl: jest.fn().mockReturnValue({}),
        getEventMythicGirl: jest.fn().mockReturnValue({}),
        parsePageForEventId: jest.fn().mockReturnValue({ eventIDs: [], bossBangEventIDs: [] }),
    },
}));

jest.mock("../../src/Module/Events/LoveRaidManager", () => ({
    LoveRaidManager: {
        isActivated: jest.fn().mockReturnValue(false),
        isAnyActivated: jest.fn().mockReturnValue(false),
        getTrollRaids: jest.fn().mockReturnValue([]),
        filterByRaidStars: jest.fn().mockReturnValue([]),
        getRaidStarsRaidToFight: jest.fn().mockReturnValue(undefined),
        getRaidToFight: jest.fn().mockReturnValue(undefined),
    },
}));

jest.mock("../../src/Service/AutoLoop", () => ({
    isAutoLoopActive: jest.fn().mockReturnValue(true),
}));

jest.mock("../../src/Service/ParanoiaService", () => ({
    ParanoiaService: { checkParanoiaSpendings: jest.fn().mockReturnValue(0) },
}));

jest.mock("../../src/Utils/LogUtils", () => ({
    logHHAuto: jest.fn(),
}));

jest.mock("../../src/config/HHStoredVars", () => ({
    HHStoredVarPrefixKey: "HHAuto_",
}));

jest.mock("../../src/config/StorageKeys", () => ({
    SK: {
        autoTrollBattle: "Setting_autoTrollBattle",
        autoTrollThreshold: "Setting_autoTrollThreshold",
        autoTrollRunThreshold: "Setting_autoTrollRunThreshold",
        autoTrollLoveRaidByPassThreshold: "Setting_autoTrollLoveRaidByPassThreshold",
        autoQuest: "Setting_autoQuest",
        plusEvent: "Setting_plusEvent",
        plusEventMythic: "Setting_plusEventMythic",
        plusLoveRaid: "Setting_plusLoveRaid",
    },
    TK: {
        battlePowerRequired: "Temp_battlePowerRequired",
        autoTrollBattleSaveQuest: "Temp_autoTrollBattleSaveQuest",
        questRequirement: "Temp_questRequirement",
        TrollHumanLikeRun: "Temp_TrollHumanLikeRun",
        trollWaitForEnergy: "Temp_trollWaitForEnergy",
        autoLoop: "Temp_autoLoop",
    },
}));

import { pipeline, _resetTrollIdleCacheForTests } from "../../src/Service/Pipeline.config";
import { getStoredValue, setStoredValue } from "../../src/Helper/StorageHelper";
import { EventModule } from "../../src/Module/Events/EventModule";
import { Troll } from "../../src/Module/Troll";
import { AutoLoopContext } from "../../src/Service/AutoLoopContext";

// handleTrollBattle lives in Pipeline.config.ts, so the spec exercises its
// step.fn directly. The pre-clear and the wait-branch sit in the same step.fn
// body, so the assertions below cover both.
const trollPipelineHandler = pipeline.find(h => h.name === 'handleTrollBattle');
async function handleTrollBattle(ctx: AutoLoopContext): Promise<void> {
    if (!trollPipelineHandler) throw new Error('handleTrollBattle not in pipeline');
    await trollPipelineHandler.steps[0].fn(ctx);
}

const getStoredValueMock = getStoredValue as jest.Mock;
const setStoredValueMock = setStoredValue as jest.Mock;
const getEventGirlMock = EventModule.getEventGirl as jest.Mock;

function makeCtx(overrides: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        currentPower: 0,
        canCollectCompetitionActive: true,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage: "home.html",
        ...overrides,
    } as AutoLoopContext;
}

describe("handleTrollBattle wait-marker (issue #1708)", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        getStoredValueMock.mockReturnValue("false");
        getEventGirlMock.mockReturnValue({});
        _resetTrollIdleCacheForTests();
    });

    it("clears trollWaitForEnergy at function entry", async () => {
        // Pre-condition: outer guard fails (busy=true) so we never reach the
        // wait-branch -- but the pre-clear must still run.
        const ctx = makeCtx({ busy: true });
        await handleTrollBattle(ctx);

        const clearCalls = setStoredValueMock.mock.calls.filter(
            ([key, value]) => key === "HHAuto_Temp_trollWaitForEnergy" && value === "false",
        );
        expect(clearCalls.length).toBeGreaterThanOrEqual(1);
    });

    it('does NOT mutate ctx.busy or ctx.lastActionPerformed in the wait-branch', async () => {
        // Force the wait-branch: power=0, autoTrollBattle=true (would fire if power>0)
        getStoredValueMock.mockImplementation((key: string) => {
            if (key.endsWith("Setting_autoTrollBattle")) return "true";
            if (key.endsWith("Temp_battlePowerRequired")) return "0";
            return "false";
        });
        const ctx = makeCtx({ currentPower: 0 });
        await handleTrollBattle(ctx);

        // Marker set to true
        const setTrueCalls = setStoredValueMock.mock.calls.filter(
            ([key, value]) => key === "HHAuto_Temp_trollWaitForEnergy" && value === "true",
        );
        expect(setTrueCalls.length).toBeGreaterThanOrEqual(1);

        // ctx unchanged: this is the regression fix from issue #1708
        expect(ctx.busy).toBe(false);
        expect(ctx.lastActionPerformed).toBe("none");
    });

    it("keeps trollWaitForEnergy=false when no battle path would match", async () => {
        // Outer guard true (autoTrollBattle off, no event, no raid) -> wait-branch
        // skipped because wouldFightWithPower=false. Marker stays at the
        // entry-clear value ("false"), no "true" write.
        getStoredValueMock.mockReturnValue("false");
        const ctx = makeCtx({ currentPower: 0 });
        await handleTrollBattle(ctx);

        const setTrueCalls = setStoredValueMock.mock.calls.filter(
            ([key, value]) => key === "HHAuto_Temp_trollWaitForEnergy" && value === "true",
        );
        expect(setTrueCalls.length).toBe(0);
    });
});

describe("handleTrollBattle precondition: an idle block does not start", () => {
    const precondition = (ctx: AutoLoopContext) => trollPipelineHandler!.precondition(ctx);
    const settings = (over: Record<string, string>) => getStoredValueMock.mockImplementation(
        (key: string) => over[key.replace("HHAuto_", "")] ?? "false");

    beforeEach(() => {
        jest.clearAllMocks();
        getEventGirlMock.mockReturnValue({});
        _resetTrollIdleCacheForTests();
    });

    it("does not start when the energy is below the threshold and nothing else calls for a fight", () => {
        settings({ "Temp_autoLoop": "true", "Setting_autoTrollBattle": "true", "Setting_autoTrollThreshold": "10", "Temp_battlePowerRequired": "0" });
        expect(precondition(makeCtx({ currentPower: 5 }))).toBe(false);
    });

    it("starts when there is a fight to do", () => {
        settings({ "Temp_autoLoop": "true", "Setting_autoTrollBattle": "true", "Setting_autoTrollThreshold": "10", "Temp_battlePowerRequired": "0" });
        expect(precondition(makeCtx({ currentPower: 15 }))).toBe(true);
    });

    it("records the wait-marker when only the energy is missing, without starting the block", () => {
        settings({ "Temp_autoLoop": "true", "Setting_autoTrollBattle": "true", "Temp_battlePowerRequired": "0" });
        expect(precondition(makeCtx({ currentPower: 0 }))).toBe(false);
        expect(setStoredValueMock).toHaveBeenCalledWith("HHAuto_Temp_trollWaitForEnergy", "true");
    });

    it("asks once, with logging, why no fight was bought when the energy runs out (#1962)", () => {
        const girl = { girl_id: 1, is_mythic: true };
        (EventModule.getEventMythicGirl as jest.Mock).mockReturnValue(girl);
        const loggedCalls = () => (Troll.canBuyFight as jest.Mock).mock.calls.filter(([, logging]) => logging !== false);
        settings({ "Temp_autoLoop": "true", "Setting_plusEventMythic": "true" });
        expect(precondition(makeCtx({ currentPower: 0 }))).toBe(false);
        expect(loggedCalls()).toEqual([[girl]]);

        settings({ "Temp_autoLoop": "true", "Setting_plusEventMythic": "true", "Temp_trollWaitForEnergy": "true" });
        _resetTrollIdleCacheForTests();
        expect(precondition(makeCtx({ currentPower: 0 }))).toBe(false);
        expect(loggedCalls()).toHaveLength(1);
        (EventModule.getEventMythicGirl as jest.Mock).mockReturnValue({});
    });

    it("ends a human-like run when it goes idle", () => {
        settings({ "Temp_autoLoop": "true", "Setting_autoTrollBattle": "true", "Setting_autoTrollThreshold": "10",
            "Temp_battlePowerRequired": "0", "Temp_TrollHumanLikeRun": "true" });
        expect(precondition(makeCtx({ currentPower: 10 }))).toBe(false);
        expect(setStoredValueMock).toHaveBeenCalledWith("HHAuto_Temp_TrollHumanLikeRun", "false");
    });

    it("keeps an idle answer for a few seconds instead of re-deciding on every tick", () => {
        settings({ "Temp_autoLoop": "true", "Setting_autoTrollBattle": "true", "Setting_autoTrollThreshold": "10", "Temp_battlePowerRequired": "0" });
        expect(precondition(makeCtx({ currentPower: 5 }))).toBe(false);
        const reads = getEventGirlMock.mock.calls.length;
        expect(precondition(makeCtx({ currentPower: 5 }))).toBe(false);
        expect(getEventGirlMock.mock.calls.length).toBe(reads);
    });
});
