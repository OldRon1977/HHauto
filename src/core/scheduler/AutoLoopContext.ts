/**
 * Shared context for AutoLoop action handlers.
 * Passed through all handlers so they can read/modify the loop state.
 */
export interface AutoLoopContext {
    /**
     * Whether an action has been started. undefined comes from work that ran
     * earlier on this page (core/callItOnce.ts): blocks may still start, but
     * the end of the tick asks for false.
     */
    busy: boolean | undefined;
    /** The last action that was performed in this loop iteration */
    lastActionPerformed: string;
    /** Whether competition collection is currently allowed */
    canCollectCompetitionActive: boolean;
    /** The current page the user is on */
    currentPage: string;
}
