// WorkPauseControl.ts -- how a feature keeps the blocks waiting while the player
// works on a team or on the hero's gear. The pause itself (app/workPause.ts)
// is outside the layers a feature may import, so the caller hands it in.

/** Where the work happens: the team pages, or the market for the hero's gear. */
export type WorkZone = "team" | "gear";

export interface WorkPauseControl {
    /** Begins the pause for a zone, or counts as work in a running one. */
    start: (zone: WorkZone) => void;
    /** A sign of work: the idle limit counts from here. `source` names it in the log. */
    touch: (source: string) => void;
    isActive: () => boolean;
    /** A run is over: back to the page the work started on, the pause goes on there. */
    returnToZone: () => void;
    /** Hands the page back to the blocks. */
    end: (reason: string) => void;
}
