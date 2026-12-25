// pageHistory.ts -- was this page loaded, or does the browser show an old one?

let isRestoredFromCache = false;

/**
 * Note a page brought back from the back/forward cache. The script does
 * not start again there -- the old run carries on -- and the navigation
 * entry keeps the type of the original load, so only pageshow tells.
 * Whether a browser keeps a no-store page in that cache differs between
 * Chromium (Chrome, Edge, Opera) and Firefox and across versions;
 * pageshow is there in all of them.
 */
export function watchHistoryRestore(): void {
    try {
        window.addEventListener('pageshow', (e: PageTransitionEvent) => {
            if (e.persisted) isRestoredFromCache = true;
        });
    } catch { /* without it, only the navigation type is asked */ }
}

/**
 * Was this page restored from the browser history instead of loaded?
 * home.html is sent with Cache-Control: no-store (measured), so a load the
 * script starts always comes from the server; only back/forward or a
 * restored session can show an old one -- and an old page says nothing
 * about which events run now.
 */
export function isPageFromHistory(): boolean {
    if (isRestoredFromCache) return true;
    try {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        return nav?.type === 'back_forward';
    } catch {
        return false;
    }
}
