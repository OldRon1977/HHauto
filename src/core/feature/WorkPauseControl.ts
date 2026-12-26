// WorkPauseControl.ts -- how a feature keeps the blocks waiting while the player
// works on a team or on the hero's gear. The pause itself (Service/WorkPause.ts)
// is outside the layers a feature may import, so the caller hands it in.

export interface WorkPauseControl {
    /** Begins the pause for the team pages or for the market, or counts as work in a running one. */
    start: (zone: "team" | "gear") => void;
    /** A sign of work: the idle limit counts from here. `source` names it in the log. */
    touch: (source: string) => void;
    isActive: () => boolean;
    /** A run is over: back to the page the work started on, the pause goes on there. */
    returnToZone: () => void;
    /** Hands the page back to the blocks. */
    end: (reason: string) => void;
}
