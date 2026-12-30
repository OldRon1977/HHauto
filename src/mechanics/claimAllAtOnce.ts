// claimAllAtOnce.ts -- the sweep in the final window of an event: one click on
// the game's own "claim all" button, then the page is left.
//
// Used by: features/pentaDrill, features/season, mechanics/potionsPath.ts

import { afterRedraw } from "./afterRedraw";

const BEFORE_CLICK_MS = 500;
const BEFORE_LEAVING_MS = 500;

/** The buttons are looked up again right before the click: the page can redraw them until then. */
export function claimAllAtOnce(findButtons: () => ArrayLike<HTMLElement>, onClicked: () => void, leave: () => void): void {
    afterRedraw(() => {
        findButtons()[0].click();
        onClicked();
        afterRedraw(leave, BEFORE_LEAVING_MS);
    }, BEFORE_CLICK_MS);
}
