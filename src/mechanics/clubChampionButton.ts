// clubChampionButton.ts -- the button the script adds to event pages as a
// shortcut to the Club Champion.
//
// Used by: features/pathOfAttraction, features/doublePenetration

import { ConfigHelper } from "../game/ConfigHelper";

/** The button as HTML; the caller passes its text. */
export function createClubChampionButton(label: string): string {
    return `<button data-href="${ConfigHelper.getHHScriptVars("pagesURLClubChampion")}" class="blue_button_L hh-club-poa">${label}</button>`;
}
