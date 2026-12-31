// decide.ts -- whether Lively Scene collects, and which puzzle pieces.

export type CollectTriggerState = {
    /** Auto-collect is on and its timer has run out. */
    autoCollect: boolean;
    /** A manual "Collect all" is under way. */
    manualCollectAll: boolean;
    /** The setting to take everything before the end. */
    autoCollectAll: boolean;
    /** Seconds left on the event. */
    remainingTime: number;
    /** The final window opens below this; equal is still outside. */
    limitBeforeEnd: number;
};

export function decideCollectTrigger(state: CollectTriggerState): boolean {
    return (
        state.autoCollect
        || state.manualCollectAll
        || (state.remainingTime < state.limitBeforeEnd && state.autoCollectAll)
    );
}

export interface PuzzlePieceLite {
    reward_unlocked: boolean;
    reward_claimed: boolean;
    rewardType: string;
}

export type SelectClaimableState = {
    /** The reward types the player ticked. */
    rewardsToCollect: string[];
    /** Auto-collect is on and its timer has run out. */
    needToCollect: boolean;
    /** "Collect all" is on and the final window is open. */
    needToCollectAll: boolean;
    /** A manual "Collect all" is under way. */
    manualCollectAll: boolean;
};

/**
 * The unlocked, unclaimed pieces to claim. The list of reward types only
 * limits auto-collect; both kinds of "collect all" take every type.
 */
export function selectClaimablePieces<T extends PuzzlePieceLite>(
    pieces: T[],
    state: SelectClaimableState,
): T[] {
    const claimable: T[] = [];
    for (const piece of pieces) {
        if (piece.reward_unlocked && !piece.reward_claimed) {
            const allowedByType =
                state.rewardsToCollect.includes(piece.rewardType)
                && state.needToCollect;
            if (allowedByType || state.needToCollectAll || state.manualCollectAll) {
                claimable.push(piece);
            }
        }
    }
    return claimable;
}
