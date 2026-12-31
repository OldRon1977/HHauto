import {
    activeBlockRun, autoDisabledBlocks, blockFailureCounts, blockFocus, reactivateBlock,
} from "../../../src/core/scheduler/blockState";
import { BlockRun } from "../../../src/core/scheduler/BlockTypes";

const RUN_KEY = "HHAuto_Temp_activeBlockRun";
const FOCUS_KEY = "HHAuto_Temp_blockFocus";
const DISABLED_KEY = "HHAuto_Temp_blockAutoDisabled";
const FAILURES_KEY = "HHAuto_Temp_blockFailureCount";

function sampleRun(over: Partial<BlockRun> = {}): BlockRun {
    return {
        blockId: "Quest",
        stepIdx: 2,
        startedAt: 1000,
        stepStartedAt: 1500,
        dispatched: false,
        data: { cursor: 3 },
        ...over,
    };
}

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
});

describe("activeBlockRun", () => {
    it("is undefined when nothing is stored", () => {
        expect(activeBlockRun.read()).toBeUndefined();
    });

    it("comes back from sessionStorage as it was written, repeat cursor included", () => {
        activeBlockRun.write(sampleRun({ data: { cursor: 7, ids: ["a", "b"] } }));
        expect(sessionStorage.getItem(RUN_KEY)).toBe(
            '{"blockId":"Quest","stepIdx":2,"startedAt":1000,"stepStartedAt":1500,"dispatched":false,"data":{"cursor":7,"ids":["a","b"]}}');
        expect(activeBlockRun.read()).toEqual(sampleRun({ data: { cursor: 7, ids: ["a", "b"] } }));
    });

    it("holds the last run written", () => {
        activeBlockRun.write(sampleRun({ stepIdx: 1 }));
        activeBlockRun.write(sampleRun({ stepIdx: 5 }));
        expect(activeBlockRun.read()?.stepIdx).toBe(5);
    });

    it("is gone after clear", () => {
        activeBlockRun.write(sampleRun());
        activeBlockRun.clear();
        expect(activeBlockRun.read()).toBeUndefined();
    });

    it.each([
        ["no JSON", "{not json"],
        ["fields missing", '{"blockId":"X"}'],
        ["no data", '{"blockId":"X","stepIdx":0,"startedAt":1,"stepStartedAt":1,"dispatched":false,"data":null}'],
    ])("does not resume a broken run: %s", (_case, text) => {
        sessionStorage.setItem(RUN_KEY, text);
        expect(activeBlockRun.read()).toBeUndefined();
    });
});

describe("blockFocus", () => {
    it("stores no focus as an empty text", () => {
        blockFocus.write({ blockId: "handleQuest", lastRunAt: 5 });
        expect(blockFocus.read()).toEqual({ blockId: "handleQuest", lastRunAt: 5 });
        blockFocus.write(null);
        expect(sessionStorage.getItem(FOCUS_KEY)).toBe("");
        expect(blockFocus.read()).toBeNull();
    });
});

describe("reactivateBlock", () => {
    it("drops the entry and the failure counts of the block, and of no other", () => {
        localStorage.setItem(DISABLED_KEY,
            '{"handleQuest":{"reason":"x","sinceVersion":"7.37.0"},"handleSeason":{"reason":"y","sinceVersion":"7.37.0"}}');
        localStorage.setItem(FAILURES_KEY, '{"handleQuest:fail:x":3,"handleSeason:fail:y":3}');
        reactivateBlock("handleQuest");
        expect(autoDisabledBlocks.read()).toEqual({ handleSeason: { reason: "y", sinceVersion: "7.37.0" } });
        expect(blockFailureCounts.read()).toEqual({ "handleSeason:fail:y": 3 });
    });

    it("changes nothing for a block that is not switched off", () => {
        const stored = '{"handleQuest":{"reason":"x","sinceVersion":"7.37.0"}}';
        localStorage.setItem(DISABLED_KEY, stored);
        reactivateBlock("handleNope");
        expect(localStorage.getItem(DISABLED_KEY)).toBe(stored);
        expect(localStorage.getItem(FAILURES_KEY)).toBeNull();
    });
});
