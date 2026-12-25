/**
 * ModuleHandlerDescriptor -- the uniform shape a simple module is registered
 * with, read by `fromDescriptor` in Service/Pipeline.config.ts.
 */

/** A simple module's handler, turned into a pipeline block by fromDescriptor */
export interface ModuleHandlerDescriptor {
    /** Display name for log output */
    name: string;
    /** Value for ctx.lastActionPerformed when this handler runs */
    action: string;
    /** Guard: all conditions that must be true for this handler to execute */
    isReady(): boolean;
    /** The actual module call */
    execute(): boolean | void | Promise<boolean | void>;
    /** Whether isAutoLoopActive() must be true (default: true) */
    requiresAutoLoop?: boolean;
    /** Whether canCollectCompetitionActive must be true (default: false) */
    requiresCompetition?: boolean;
}
