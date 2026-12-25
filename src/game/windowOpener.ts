// windowOpener.ts
//
// The page's window, seen only as the thing that opens other windows. The
// game opens its ad tabs through it, and mechanics/captureOpenedWindow.ts
// replaces `open` for a moment to get hold of the tab.
//
// Used by: Service/AdsService.ts, mechanics/captureOpenedWindow.ts

export interface WindowOpener {
    open: (...args: unknown[]) => Window | null;
}

/** The page's window itself, not a copy: replacing `open` on it is what the
 *  game's own code then calls. */
export function getPageWindowOpener(): WindowOpener {
    return unsafeWindow as unknown as WindowOpener;
}
