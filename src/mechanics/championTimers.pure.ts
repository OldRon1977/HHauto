// championTimers.pure.ts -- one look for both champions.

/** Below this both are close enough to be looked at together. */
const ALIGN_BELOW_SECONDS = 20 * 60;

/**
 * The seconds to wait so that one page change serves both: the later end, when
 * both are less than 20 minutes away. A wait of up to 10 seconds is a retry and
 * stays as it is.
 */
export function alignTimer(seconds: number, otherSecondsLeft: number): number {
    const isRetry = seconds <= 10;
    const areBothClose = seconds < ALIGN_BELOW_SECONDS && otherSecondsLeft < ALIGN_BELOW_SECONDS;
    return !isRetry && areBothClose ? Math.max(seconds, otherSecondsLeft) : seconds;
}
