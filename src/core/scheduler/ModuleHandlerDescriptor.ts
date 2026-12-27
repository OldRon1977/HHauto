/**
 * ModuleHandlerDescriptor -- the uniform shape a simple module is registered
 * with, read by `fromDescriptor` in Service/Pipeline.config.ts.
 */
import type { GetText } from "../feature/GetText";
import type { AutoLoopContext } from "./AutoLoopContext";

/**
 * What a run of a block says about the slot. true: busy, the script has acted
 * (also the meaning of no result). false: nothing to do. The words:
 * - "keepSlot": not busy, but the block goes on next tick, before any other.
 * - "releaseSlot": the block has acted and gives the slot up all the same.
 */
export type BlockResult = boolean | void | "keepSlot" | "releaseSlot";

/** A simple module's handler, turned into a pipeline block by fromDescriptor */
export interface ModuleHandlerDescriptor {
    /** Display name for log output */
    name: string;
    /** Value for ctx.lastActionPerformed when this handler runs */
    action: string;
    /** Actions of other handlers after which this one may go on as after its own. */
    continuesAfter?: readonly string[];
    /**
     * The handler may run whatever was done last, and a run without anything to
     * do leaves the last action as it is (default: false).
     */
    ignoresLastAction?: boolean;
    /**
     * Guard: all conditions that must be true for this handler to execute. Only reads the context.
     * Asked last, only when nothing else is in the way.
     */
    isReady(context: AutoLoopContext): boolean;
    /** The actual module call. Only reads the context; the caller writes the result into it. */
    execute(context: AutoLoopContext, getText: GetText, getTooltip: GetText): BlockResult | Promise<BlockResult>;
    /** Whether isAutoLoopActive() must be true (default: true) */
    requiresAutoLoop?: boolean;
    /** Whether canCollectCompetitionActive must be true (default: false) */
    requiresCompetition?: boolean;
}
