// decide.ts -- how Path of Attraction is booked, whether "collect all" is due,
// and which reward is claimed next.

/**
 * Stand-in remaining time for an end that is not known, in seconds. The same
 * value the other events fall back to when their countdown carries no text.
 */
const UNKNOWN_SECONDS_TO_END = 3600;

export interface BookingState {
    /** Seconds until the next look at an event that is not about to end. */
    usualDelay: number;
    /** Seconds before the end at which "collect all" starts. */
    limitBeforeEnd: number;
    isCollectAllEnabled: boolean;
}

export interface Booking {
    secondsToEnd: number;
    secondsToRefresh: number;
}

/** The booking of the event's entry; `secondsToEnd` 0 means unknown. */
export function chooseBooking(secondsToEnd: number, state: BookingState): Booking {
    let secondsToRefresh = state.usualDelay;
    // No check for an unknown end here, unlike isCollectAllDue: this only
    // shortens the interval, so it costs an early recheck and claims nothing
    // (#1846).
    if (secondsToEnd < Math.max(secondsToRefresh, state.limitBeforeEnd) && state.isCollectAllEnabled) {
        secondsToRefresh = Math.min(secondsToRefresh, state.limitBeforeEnd);
    }
    if (secondsToEnd > 0) return { secondsToEnd, secondsToRefresh };

    // A 0 must not reach the entry: it dates the end to the moment of writing,
    // the entry is pruned as expired, the event counts as unregistered and the
    // same page is parsed again every 2 s (#1738). The next look stays inside
    // the booked time, so the entry is read again before it expires (#1857).
    return {
        secondsToEnd: UNKNOWN_SECONDS_TO_END,
        secondsToRefresh: Math.min(secondsToRefresh, Math.max(Math.floor(UNKNOWN_SECONDS_TO_END / 2), 60)),
    };
}

export interface CollectAllState {
    isCollectAllEnabled: boolean;
    /** Seconds left on the event, 0 when unknown. */
    secondsToEnd: number;
    /** The final window opens below this; equal is still outside. */
    limitBeforeEnd: number;
}

export function isCollectAllDue({ isCollectAllEnabled, secondsToEnd, limitBeforeEnd }: CollectAllState): boolean {
    // 0 also means unknown, so the window stays shut on it (#1846).
    return isCollectAllEnabled && secondsToEnd > 0 && secondsToEnd < limitBeforeEnd;
}

export interface TierReward {
    tier: number;
    type: string;
}

/**
 * The first wanted reward: the tiers from 1 upwards, of each the free half
 * before the pass half. Of two rewards of one half and tier the last counts.
 */
export function chooseReward<T extends TierReward>(
    free: T[],
    paid: T[],
    numberTiers: number,
    isWanted: (reward: T) => boolean,
): T | undefined {
    const halves = [free, paid].map((rewards) => new Map(rewards.map((reward) => [reward.tier, reward])));
    for (let tier = 1; tier <= numberTiers; tier++) {
        for (const half of halves) {
            const reward = half.get(tier);
            if (reward && isWanted(reward)) return reward;
        }
    }
    return undefined;
}
