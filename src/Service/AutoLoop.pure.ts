// AutoLoop.pure.ts -- Pure decision logic for the auto-loop scheduler.
//
// decideBurst is the guard of getBurst() (AutoLoop.ts) without its DOM reads
// (sMenu visibility, nav content visibility), which stay in the adapter; this
// function takes booleans.

export type BurstState = {
    /** sMenu element exists AND is visible (display !== "none"). */
    sMenuVisible: boolean;
    /** #contains_all>nav>[rel=content] exists AND its first match has display === "block". */
    navContentBlock: boolean;
    /** Setting_master === "true". */
    master: boolean;
    /** Setting_paranoia === "true". */
    paranoia: boolean;
    /** Temp_burst === "true". */
    burst: boolean;
};

/**
 * The decision of getBurst(), which reads the DOM and storage and hands
 * the result in here.
 *
 * Returns false if either UI overlay is showing (sMenu or nav content),
 * otherwise:
 *     master AND (NOT paranoia OR burst)
 */
export function decideBurst(state: BurstState): boolean {
    if (state.sMenuVisible) return false;
    if (state.navContentBlock) return false;
    return state.master && (!state.paranoia || state.burst);
}
