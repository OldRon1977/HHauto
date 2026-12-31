// loadingAnimation.ts
//
// The game's loading animation (shared.animations.loadingAnimation), which the
// script silences while it loads many pages in a row.
//
// Used by: features/market/sellLoading.ts

/**
 * Keeps the game's start and stop as they are now. mute() replaces both with
 * empty functions, restore() puts the kept ones back. mute() and restore()
 * throw when the page has no loading animation.
 */
export function captureLoadingAnimation(): { mute(): void; restore(): void } {
    const start = unsafeWindow.shared?.animations?.loadingAnimation?.start;
    const stop = unsafeWindow.shared?.animations?.loadingAnimation?.stop;
    return {
        mute(): void {
            unsafeWindow.shared!.animations!.loadingAnimation!.start = function () { };
            unsafeWindow.shared!.animations!.loadingAnimation!.stop = function () { };
        },
        restore(): void {
            unsafeWindow.shared!.animations!.loadingAnimation!.start = start as () => void;
            unsafeWindow.shared!.animations!.loadingAnimation!.stop = stop as () => void;
        },
    };
}
