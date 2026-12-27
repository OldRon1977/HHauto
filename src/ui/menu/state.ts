// state.ts -- what the script stores about the settings menu itself: its layout
// and the area that was open.
//
// The layout is in localStorage so that it does not depend on settPerTab: it
// describes the menu, not the automation.
import { defineState } from "../../core/state/defineState";
import { booleanType, stringListType, textType } from "../../core/state/stateTypes";

/** false = tab rail, true = every area stacked in one scrolling list (#1834). */
export const singlePageMenuEnabled = defineState({
    key: "Setting_menuSingleColumn", kind: "setting", type: booleanType, default: false, storage: "localStorage", menu: {},
});

/**
 * Denser rows and smaller type (#1834). The panel is a fixed 820x540 CSS px
 * inside the game's transformed container, so a bigger screen renders it
 * LARGER, not fuller -- more options per screen can only come from less space
 * per row.
 */
export const compactMenuEnabled = defineState({
    key: "Setting_menuCompact", kind: "setting", type: booleanType, default: false, storage: "localStorage", menu: {},
});

/**
 * The player's order of the areas, written by the Menu Order popup. A
 * "setting": it survives "delete temp vars" and is exported.
 */
export const chosenMenuOrder = defineState({
    key: "Temp_menuOrder", kind: "setting", type: stringListType, storage: "localStorage",
});

/**
 * The area that was open. In sessionStorage it survives the page loads the
 * script triggers, without leaking into another browser tab.
 */
export const openMenuTab = defineState({ key: "Temp_menuTab", kind: "session", type: textType, default: "global" });
