// decide.ts -- which boosters are missing, whether a refusal still stands and
// when to look again. Pure: no storage, no clock, no log.

/** Equipped in place of an empty or unreadable plan. */
export const USUAL_SLOT_PLAN: readonly string[] = ["B1", "B1", "B2", "B4"];

/** One to four of B1..B4, separated by ";" or ","; undefined for anything else. */
export function parseSlotPlan(text: string): string[] | undefined {
    const slots = text.replace(/,/g, ";").split(";").map((slot) => slot.trim().toUpperCase());
    const isReadable = slots.length <= 4 && slots.every((slot) => /^B[1-4]$/.test(slot));
    return isReadable ? slots : undefined;
}

/**
 * The boosters of the plan that are not on, as many as slots are free.
 * One entry per active booster: one without an identifier fills a slot too.
 */
export function chooseMissingBoosters(plan: readonly string[], activeIdentifiers: readonly (string | undefined)[]): string[] {
    const freeSlots = plan.length - activeIdentifiers.length;
    if (freeSlots <= 0) return [];
    const unmatched = [...activeIdentifiers];
    const missing = plan.filter((wanted) => {
        const index = unmatched.indexOf(wanted);
        if (index === -1) return true;
        unmatched.splice(index, 1);
        return false;
    });
    return missing.slice(0, freeSlots);
}

/**
 * Whether the game's refusal of a mythic booster still applies.
 *
 * The refusal means "it clashes with something equipped at that moment".
 * Only the disappearance of a booster can lift that -- adding one to a free
 * slot cannot, because the clashing booster is still on. So the recorded
 * loadout is compared as a SUBSET of the current one, not for equality:
 * still contained means the refusal stands, something missing means re-try.
 *
 * Equality would churn: every successful equip changes the loadout and would
 * invalidate every conflict remembered earlier in the same run, so those
 * boosters would be tried again on the next pass, refused again, and each pass
 * would end in another conflict popup. With a priority list longer than the
 * number of slots that becomes a visible loop.
 */
export function isRefusalStanding(recordedLoadout: string, equipped: ReadonlySet<string>): boolean {
    const recorded = recordedLoadout === "" ? [] : recordedLoadout.split(",");
    return recorded.every((identifier) => equipped.has(identifier));
}

/** Until the last of the boosters runs out, 0 when none runs. Times are in seconds. */
export function longestRemainingSeconds(endTimes: readonly number[], nowSeconds: number): number {
    return Math.floor(Math.max(0, ...endTimes.map((endAt) => endAt - nowSeconds)));
}

/** A reason to look earlier only ever shortens the delay. */
export function chooseCheckDelay(normalDelay: number, shortDelay: number | undefined): number {
    return shortDelay === undefined ? normalDelay : Math.min(normalDelay, shortDelay);
}
