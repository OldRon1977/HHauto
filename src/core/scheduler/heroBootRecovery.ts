// heroBootRecovery.ts
//
// Self-heal for the boot path when a game page loads but never
// populates the game data object (window.shared.Hero). When a target page
// fails to build its game data, app/boot.ts exhausts its Hero retry loop;
// without this recovery the script only logs "give up, reload manually" and
// the automation stays frozen until the user reloads by hand (#1788). A page
// that never loads the script cannot be recovered this way.
//
// The counter math is pure and tested in isolation; countHeroGiveupReload and
// forgetHeroGiveupReloads apply it to the stored counter. The reload itself is
// done by app/boot.ts.
//
// The counter lives in sessionStorage so it survives location.reload()
// but resets when the tab is closed. It is also cleared the moment a
// boot succeeds (Hero found), so a single slow load does not eat into
// the reload budget of a later, unrelated slow load.
import { STATE_KEY_PREFIX } from "../state/stateRegistry";

/** How often one page load looks for the hero again before it gives up. */
export const HERO_MAX_RETRIES = 15;
const HERO_RETRY_MS = 5000;

// How many automatic reloads to attempt before giving up for real and
// asking the user to reload manually. Each reload costs one full Hero
// retry window (~75s) before it fires, so a small cap keeps the total
// self-heal time bounded to a few minutes.
export const HERO_GIVEUP_MAX_RELOADS = 3;

/**
 * Runs `retry` later, after the hero was missing for the `misses`-th time on
 * this page. False, without a retry, once this page load has used them up.
 */
export function retryHeroLater(misses: number, retry: () => void): boolean {
    if (misses > HERO_MAX_RETRIES) return false;
    setTimeout(retry, HERO_RETRY_MS);
    return true;
}

// Not declared with defineState: a declared value would show up in the debug
// export and be deleted with the temporary values.
const RELOADS_KEY = STATE_KEY_PREFIX + "Temp_heroGiveupReloads";

/**
 * Sanitise a raw stored reload count into a non-negative integer.
 * Non-numeric / negative / fractional inputs collapse to 0.
 */
export function sanitizeHeroGiveupReloadCount(raw: number | string | null | undefined): number {
    const n = typeof raw === "string" ? parseInt(raw, 10) : raw;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return 0;
    return Math.floor(n);
}

/**
 * Decide whether the boot path should auto-reload after the Hero retry
 * loop has been exhausted.
 *
 * @param prevReloadCount  how many auto-reloads already happened in this
 *                         tab session (>= 0 after sanitising)
 * @param max              reload budget (defaults to HERO_GIVEUP_MAX_RELOADS)
 * @returns true if another reload is within budget, false if the budget
 *          is spent and the script should give up until manual reload.
 */
export function shouldReloadAfterHeroGiveup(
    prevReloadCount: number,
    max: number = HERO_GIVEUP_MAX_RELOADS,
): boolean {
    return sanitizeHeroGiveupReloadCount(prevReloadCount) < max;
}

/**
 * Next counter value to store before triggering an auto-reload.
 */
export function nextHeroGiveupReloadCount(prevReloadCount: number | string | null | undefined): number {
    return sanitizeHeroGiveupReloadCount(prevReloadCount) + 1;
}

/**
 * Takes one reload off the budget of this tab. Returns its number, or null
 * when the budget is spent. A storage that refuses counts as a full budget.
 */
export function countHeroGiveupReload(): number | null {
    let reloadsBefore = 0;
    try {
        reloadsBefore = sanitizeHeroGiveupReloadCount(sessionStorage.getItem(RELOADS_KEY));
    } catch { /* sessionStorage unavailable */ }
    if (!shouldReloadAfterHeroGiveup(reloadsBefore)) return null;
    const reloads = nextHeroGiveupReloadCount(reloadsBefore);
    try { sessionStorage.setItem(RELOADS_KEY, String(reloads)); } catch { /* sessionStorage unavailable */ }
    return reloads;
}

/** The hero was found: the next slow load has the whole budget again. */
export function forgetHeroGiveupReloads(): void {
    try { sessionStorage.removeItem(RELOADS_KEY); } catch { /* sessionStorage unavailable */ }
}
