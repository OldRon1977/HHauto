// bossBangPage.ts -- the elements of the three pages of the Boss Bang: its tab
// on the event page (event.html), the page that builds a team and the page of a
// fight.
//
// Measured on the event tab (#boss_bang):
//   - a team slot is `.boss-bang-team-slot`; an empty one holds a link to
//     /add-boss-bang-team.html, a built one `.boss-bang-team-first-girl`,
//     a tired one (ego spent) `.boss-bang-team-tired-girl` as well;
//   - clicking a built slot makes the game point #start-bang-button at
//     /boss-bang-battle.html?number_of_battles=1&bb_team_index=<slot>;
//   - an account below the requirements sees `.boss-bang-requirements-row`
//     instead of slots;
//   - at 100 potions the slots and the Bang button go and
//     `.boss-bang-event-info.completed-event` appears, next to one claim
//     button per chest still waiting.

import { ConfigHelper } from "./ConfigHelper";
import { getPage } from "./PageHelper";

const TAB = '#contains_all #events #boss_bang';

/** The Boss Bang tab is the one open on the event page. */
export function isBossBangTabOpen(): boolean {
    return getPage() === ConfigHelper.getHHScriptVars("pagesIDEvent") && $(TAB).length > 0;
}

export function isBelowRequirements(): boolean {
    return $(`${TAB} .boss-bang-requirements-row`).length > 0;
}

export function isPotionGoalReached(): boolean {
    return $(`${TAB} .completed-event`).length > 0;
}

/** One button per chest that can be opened (issue #1455). */
export function findChestButtons(): JQuery<HTMLElement> {
    return $('button[rel="claim"].progress-bar-claim-reward:not([disabled]):visible');
}

/**
 * The OK of the reward popup, after a chest and after a fight. Any
 * .blue_button_L, not only a button -- the reason this is not
 * closeRewardPopupIfAny (see the header of mechanics/rewardPopup.ts).
 */
export function findRewardPopupButton(): JQuery<HTMLElement> {
    return $('#rewards_popup .blue_button_L:not([disabled]):visible');
}

/** The links to the team page, one per empty slot. */
export function findAddTeamLinks(): JQuery<HTMLElement> {
    return $(`${TAB} .boss-bang-team-slot a[href*="add-boss-bang-team"]`);
}

export function countBuiltTeams(): number {
    return $(`${TAB} .boss-bang-team-first-girl`).length;
}

/** The slot indexes (0 = team 1) of the teams that are built and not tired. */
export function readReadyTeams(): number[] {
    return $(`${TAB} .boss-bang-team-slot`).toArray().map(slot => $(slot))
        .filter(slot => slot.find('.boss-bang-team-first-girl').length > 0 && slot.find('.boss-bang-team-tired-girl').length === 0)
        .map(slot => Number(slot.attr('data-slot-index')));
}

export function findTeamSlot(slotIndex: number): JQuery<HTMLElement> {
    return $(`${TAB} .boss-bang-team-slot[data-slot-index="${slotIndex}"]`);
}

export function findBangButton(): JQuery<HTMLElement> {
    return $('#start-bang-button');
}

export function isTeamPage(): boolean {
    return getPage() === ConfigHelper.getHHScriptVars("pagesIDAddBossBangTeam");
}

export function countPlacedGirls(): number {
    return $('.team-hexagon .team-member-container[data-girl-id]').length;
}

export function findAutoFillButton(): JQuery<HTMLElement> {
    return $('#auto-fill-team:not([disabled])');
}

export function findValidateButton(): JQuery<HTMLElement> {
    return $('#validate-team:not([disabled])');
}

/** The button of the question the game asks after Validate. */
export function findConfirmButton(): JQuery<HTMLElement> {
    return $('#confirm-boss-bang-team-creation:visible');
}

export function isBattlePage(): boolean {
    return getPage() === ConfigHelper.getHHScriptVars("pagesIDBossBang");
}

export function findSkipButton(): JQuery<HTMLElement> {
    return $('#battle #new-battle-skip-btn:not([disabled]):visible');
}
