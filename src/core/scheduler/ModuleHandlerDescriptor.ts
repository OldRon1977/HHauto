/**
 * ModuleHandlerDescriptor -- the uniform shape a simple module is registered
 * with, read by `fromDescriptor` in Service/Pipeline.config.ts.
 */
import type { GetText } from "../feature/GetText";
import type { AutoLoopContext } from "./AutoLoopContext";

/** A simple module's handler, turned into a pipeline block by fromDescriptor */
export interface ModuleHandlerDescriptor {
    /** Display name for log output */
    name: string;
    /** Value for ctx.lastActionPerformed when this handler runs */
    action: string;
    /** Guard: all conditions that must be true for this handler to execute. Only reads the context. */
    isReady(context: AutoLoopContext): boolean;
    /** The actual module call. Only reads the context; the caller writes the result into it. */
    execute(context: AutoLoopContext, getText: GetText, getTooltip: GetText): boolean | void | Promise<boolean | void>;
    /** Whether isAutoLoopActive() must be true (default: true) */
    requiresAutoLoop?: boolean;
    /** Whether canCollectCompetitionActive must be true (default: false) */
    requiresCompetition?: boolean;
}
