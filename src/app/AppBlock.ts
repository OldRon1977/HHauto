// AppBlock.ts -- a block of the pipeline that belongs to no feature.
import type { AutoLoopContext } from "../core/scheduler/AutoLoopContext";

/**
 * Such a block serves the others. Unlike a FeatureBlock it does not count as
 * the last action, so the block whose work it interrupts can go on afterwards,
 * and it names itself whether a taken slot or another action holds it back.
 */
export interface AppBlock {
    /** The block id. Stored in the player's block order: renaming it loses the position. */
    id: string;
    /** Cool-down between two runs, in ms. */
    minIntervalMs: number;
    /** The name of its step in the log. */
    action: string;
    /** Whether the auto-loop has to be on (default: false). */
    requiresAutoLoop?: boolean;
    /** Only reads the context. */
    isReady(context: AutoLoopContext): boolean;
    /** Sets context.busy itself; a block that leaves it alone gives the slot up. */
    execute(context: AutoLoopContext): void | Promise<void>;
}
