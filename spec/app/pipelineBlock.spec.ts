import type { AppBlock } from "../../src/app/AppBlock";
import { fromApp, fromFeature } from "../../src/app/pipelineBlock";
import type { FeatureBlock } from "../../src/core/feature/defineFeature";
import type { BlockResult } from "../../src/core/scheduler/ModuleHandlerDescriptor";
import "../../src/config/HHStoredVars";
import { makeContext } from "../testHelpers/PipelineBlock";

const setAutoLoop = (value: string) => sessionStorage.setItem("HHAuto_Temp_autoLoop", value);

const makeFeatureBlock = (changes: Partial<FeatureBlock> = {}): FeatureBlock => ({
    id: "handleProbe",
    minIntervalMs: 2000,
    name: "Time to probe.",
    action: "probe",
    isReady: () => true,
    execute: () => true,
    ...changes,
});

const makeAppBlock = (changes: Partial<AppBlock> = {}): AppBlock => ({
    id: "handleProbe",
    minIntervalMs: 2000,
    action: "probe",
    isReady: () => true,
    execute: () => undefined,
    ...changes,
});

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setAutoLoop("true");
});

describe("When the block of a feature may run", () => {
    const canRun = (changes: Partial<FeatureBlock> = {}, context = makeContext()) =>
        fromFeature(makeFeatureBlock(changes)).precondition(context);

    it("runs when it is ready and nothing is in the way", () => {
        expect(canRun()).toBe(true);
        expect(canRun({ isReady: () => false })).toBe(false);
    });

    it("needs the auto-loop unless it says otherwise", () => {
        setAutoLoop("false");
        expect(canRun()).toBe(false);
        expect(canRun({ requiresAutoLoop: true })).toBe(false);
        expect(canRun({ requiresAutoLoop: false })).toBe(true);
    });

    it("needs the competitions only when it says so", () => {
        const context = makeContext({ canCollectCompetitionActive: false });
        expect(canRun({}, context)).toBe(true);
        expect(canRun({ requiresCompetition: true }, context)).toBe(false);
        expect(canRun({ requiresCompetition: true }, makeContext({ canCollectCompetitionActive: true }))).toBe(true);
    });

    it.each([
        { lastActionPerformed: "probe", changes: {}, expected: true },
        { lastActionPerformed: "other", changes: {}, expected: false },
        { lastActionPerformed: "other", changes: { continuesAfter: ["other"] }, expected: true },
        { lastActionPerformed: "third", changes: { continuesAfter: ["other"] }, expected: false },
        { lastActionPerformed: "third", changes: { ignoresLastAction: true }, expected: true },
        { lastActionPerformed: "third", changes: { ignoresLastAction: true, isReady: () => false }, expected: false },
    ])("after $lastActionPerformed with $changes: $expected", ({ lastActionPerformed, changes, expected }) => {
        expect(canRun(changes, makeContext({ lastActionPerformed }))).toBe(expected);
    });

    // isReady may store something.
    it.each([
        { title: "a taken slot", context: { busy: true }, autoLoop: "true", isAllowed: true },
        { title: "the stopped loop", context: {}, autoLoop: "false", isAllowed: true },
        { title: "no competitions", context: { canCollectCompetitionActive: false }, autoLoop: "true", isAllowed: true },
        { title: "another action", context: { lastActionPerformed: "other" }, autoLoop: "true", isAllowed: true },
        { title: "the condition of the caller", context: {}, autoLoop: "true", isAllowed: false },
    ])("is not asked while $title is in the way", ({ context, autoLoop, isAllowed }) => {
        setAutoLoop(autoLoop);
        const isReady = jest.fn(() => true);
        const block = fromFeature(makeFeatureBlock({ requiresCompetition: true, isReady }), () => isAllowed);
        expect(block.precondition(makeContext(context))).toBe(false);
        expect(isReady).not.toHaveBeenCalled();
    });
});

describe("What a run of a feature's block leaves behind", () => {
    const run = async (result: BlockResult, changes: Partial<FeatureBlock> = {}) => {
        const context = makeContext({ lastActionPerformed: "other" });
        const stepResult = await fromFeature(makeFeatureBlock({ execute: () => result, ...changes })).steps[0].fn(context);
        return { stepResult, isBusy: context.busy, lastAction: context.lastActionPerformed };
    };

    it.each<{ result: BlockResult; stepResult: object; isBusy: boolean }>([
        { result: true, stepResult: { ok: true }, isBusy: true },
        { result: undefined, stepResult: { ok: true }, isBusy: true },
        { result: false, stepResult: { ok: true }, isBusy: false },
        { result: "keepSlot", stepResult: { ok: true, repeat: true }, isBusy: false },
        { result: "releaseSlot", stepResult: { ok: true, done: true }, isBusy: true },
    ])("$result", async ({ result, stepResult, isBusy }) => {
        expect(await run(result)).toEqual({ stepResult, isBusy, lastAction: "probe" });
    });

    it("keeps the last action when a block that ignores it had nothing to do", async () => {
        expect((await run(false, { ignoresLastAction: true })).lastAction).toBe("other");
        expect((await run(true, { ignoresLastAction: true })).lastAction).toBe("probe");
    });

    it("reports an error as a failure and leaves the context alone", async () => {
        const execute = () => { throw new Error("no page"); };
        expect(await run(true, { execute })).toEqual({
            stepResult: { ok: false, reason: "Error: no page", retryable: true }, isBusy: false, lastAction: "other",
        });
    });
});

describe("A block without a feature", () => {
    it("asks for the loop only when it says so, and for nothing else", () => {
        const context = makeContext({ busy: true, lastActionPerformed: "other", canCollectCompetitionActive: false });
        setAutoLoop("false");
        expect(fromApp(makeAppBlock()).precondition(context)).toBe(true);
        expect(fromApp(makeAppBlock({ requiresAutoLoop: true })).precondition(context)).toBe(false);
        setAutoLoop("true");
        expect(fromApp(makeAppBlock({ requiresAutoLoop: true })).precondition(context)).toBe(true);
        expect(fromApp(makeAppBlock({ isReady: () => false })).precondition(context)).toBe(false);
    });

    it("sets the slot itself and never the last action", async () => {
        const context = makeContext({ lastActionPerformed: "other" });
        const execute: AppBlock["execute"] = (given) => { given.busy = true; };
        expect(await fromApp(makeAppBlock({ execute })).steps[0].fn(context)).toEqual({ ok: true });
        expect(context).toEqual(makeContext({ lastActionPerformed: "other", busy: true }));
    });

    it("reports an error as a failure", async () => {
        const execute = () => Promise.reject(new Error("no page"));
        expect(await fromApp(makeAppBlock({ execute })).steps[0].fn(makeContext()))
            .toEqual({ ok: false, reason: "Error: no page", retryable: true });
    });
});
