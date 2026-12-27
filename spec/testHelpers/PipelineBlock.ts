// PipelineBlock.ts -- a block of the pipeline, asked and run the way the
// scheduler does it, and the navigation it ends in.
import type { AutoLoopContext } from "../../src/core/scheduler/AutoLoopContext";

export function makeContext(changes: Partial<AutoLoopContext> = {}): AutoLoopContext {
    return {
        busy: false,
        lastActionPerformed: "none",
        currentPower: 0,
        canCollectCompetitionActive: true,
        eventIDs: [],
        bossBangEventIDs: [],
        currentPage: "home",
        ...changes,
    };
}

/** Loads the script anew: a navigation can be scheduled only once per page load. */
export function loadBlock(id: string) {
    jest.resetModules();
    require("../../src/config/HHStoredVars");
    const { pipeline } = require("../../src/Service/Pipeline.config") as typeof import("../../src/Service/Pipeline.config");
    const block = pipeline.find(({ name }) => name === id)!;
    return {
        isReady: (changes?: Partial<AutoLoopContext>) => block.precondition(makeContext(changes)),
        /** One run, whatever isReady says, and what it leaves in the context. */
        run: async (changes?: Partial<AutoLoopContext>) => {
            const context = makeContext(changes);
            const { ok } = await block.steps[0].fn(context);
            return { isOk: ok, isBusy: context.busy, lastAction: context.lastActionPerformed };
        },
    };
}

/** The address the script goes to and after how many ms; null while it stays. The log is stored after a second. */
export function readNavigation(): string | null {
    jest.advanceTimersByTime(1000);
    return /GotoPage : (\S+ in \d+ms)/.exec(Object.values({ ...sessionStorage }).join("\n"))?.[1] ?? null;
}
