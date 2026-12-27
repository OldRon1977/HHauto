// pipelineBlock.ts -- turns the block of a feature or of app/ into an entry of
// the pipeline (pipeline.ts).
import type { FeatureBlock } from "../core/feature/defineFeature";
import { logHHAuto } from "../core/log/log";
import type { AutoLoopContext } from "../core/scheduler/AutoLoopContext";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import type { BlockStepResult } from "../core/scheduler/BlockTypes";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import type { AppBlock } from "./AppBlock";

/** An entry of the pipeline. schedulerSetup.ts adds what the scheduler needs besides. */
export interface HandlerConfig {
    /**
     * The block id: the key of the stored last runs, cooldowns and focus and of
     * the Block Order list, and the name in the scheduler's log lines.
     */
    name: string;
    /** Cool-down between two runs, in ms. */
    minIntervalMs: number;
    /** Asked before every run and before every continuation. */
    precondition: (context: AutoLoopContext) => boolean;
    steps: {
        /** The name in the log. */
        name: string;
        fn: (context: AutoLoopContext) => Promise<BlockStepResult>;
    }[];
}

/**
 * Whether nothing is in the way of the block and it has something to do.
 * isReady is asked last: it may store something.
 *
 * The last action holds back every block but the one that goes on with its own
 * work after a reload
 * (docs/decisions/ADR-006-nothing-bundled-nothing-split.md).
 */
function canRun(block: FeatureBlock, context: AutoLoopContext): boolean {
    if (context.busy) return false;
    if (block.requiresAutoLoop !== false && !autoLoopEnabled.read()) return false;
    if (block.requiresCompetition && !context.canCollectCompetitionActive) return false;
    const isContinued = ["none", block.action, ...(block.continuesAfter ?? [])].includes(context.lastActionPerformed);
    return (isContinued || block.ignoresLastAction === true) && block.isReady(context);
}

/**
 * @param isAllowed A condition that concerns another feature or a setting the
 *     feature does not know. Asked first.
 */
export function fromFeature(block: FeatureBlock, isAllowed?: (context: AutoLoopContext) => boolean): HandlerConfig {
    return {
        name: block.id,
        minIntervalMs: block.minIntervalMs,
        precondition: (context) => (!isAllowed || isAllowed(context)) && canRun(block, context),
        steps: [{
            name: block.action,
            fn: async (context) => {
                try {
                    // Not the id: the message of the block ('Time to do missions.').
                    logHHAuto(block.name);
                    const result = await block.execute(context,
                        (labelId) => getTextForUI(labelId, "elementText"), (labelId) => getTextForUI(labelId, "tooltip"));
                    context.busy = result === "keepSlot" ? false : typeof result === "boolean" ? result : true;
                    if (result !== false || !block.ignoresLastAction) context.lastActionPerformed = block.action;
                    if (result === "keepSlot") return { ok: true, repeat: true };
                    if (result === "releaseSlot") return { ok: true, done: true };
                    return { ok: true };
                } catch (err) {
                    return { ok: false, reason: String(err), retryable: true };
                }
            },
        }],
    };
}

/** Neither checks nor sets the last action, and leaves context.busy to the block (AppBlock.ts). */
export function fromApp(block: AppBlock): HandlerConfig {
    return {
        name: block.id,
        minIntervalMs: block.minIntervalMs,
        precondition: (context) => (!block.requiresAutoLoop || autoLoopEnabled.read()) && block.isReady(context),
        steps: [{
            name: block.action,
            fn: async (context) => {
                try {
                    await block.execute(context);
                    return { ok: true };
                } catch (err) {
                    return { ok: false, reason: String(err), retryable: true };
                }
            },
        }],
    };
}
