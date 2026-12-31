// sultryMysteriesPage.ts -- the elements and the data of the Sultry Mysteries
// tabs of the event page (event.html): an event shop and a grid of squares that
// each hide a reward.

import { getHHVars } from "./gameVars";

export interface GridSquare {
    id_square: number;
    is_opened?: boolean;
    reward_index?: number | string;
}

interface RewardEntry {
    rewards?: Array<{ type?: string }>;
}

/** rewards_list: reward index (1-based, as a string key) -> reward entry. */
export type RewardsList = Record<string, RewardEntry>;

/** Seconds until the event ends as the game's data has it, unchecked. */
export function readSecondsToEndValue(): unknown {
    return getHHVars('sm_event_data.seconds_until_event_end', false);
}

/**
 * Keys currently in hand.
 *
 * sm_event_data.event_data.progression.key_amount goes stale as soon as
 * a square is opened -- the game keeps the running count in a module
 * closure and only writes it to the sidebar -- so the sidebar is the
 * authoritative reading, with the global as a fallback for the very
 * first pass.
 */
export function readKeyAmount(): number {
    const sidebarText = $('#contains_all #events .get-more-keys-section > p').text();
    const fromSidebar = Number((sidebarText || '').trim());
    if (Number.isFinite(fromSidebar) && sidebarText.trim() !== '') return fromSidebar;
    const fromVars = Number(getHHVars('sm_event_data.event_data.progression.key_amount', false));
    return Number.isFinite(fromVars) ? fromVars : 0;
}

export function readGrid(): GridSquare[] {
    const grid = getHHVars('sm_event_data.event_data.progression.grid', false);
    return Array.isArray(grid) ? grid : [];
}

export function readRewardsList(): RewardsList {
    const rewards = getHHVars('sm_event_data.event_data.rewards_list', false);
    return rewards && typeof rewards === 'object' ? rewards as RewardsList : {};
}

/** Open squares needed before a new grid can be generated. */
export function readSquaresRequiredForRefresh(): number {
    const required = Number(getHHVars('sm_event_data.event_data.grid_refresh_squares_required', false));
    return Number.isFinite(required) && required > 0 ? required : 15;
}

/** The countdown of the shop, "" before the shop tab has drawn it. */
export function readShopCountdownText(): string {
    return $('#contains_all #events #shop_tab_container .shop-section .shop-timer span[rel="expires"]').text();
}

export function findShopTab(): JQuery<HTMLElement> {
    return $('#shop_tab');
}

export function findGridTab(): JQuery<HTMLElement> {
    return $('#grid_tab');
}

export function isGridShown(): boolean {
    return $('#contains_all #events .grid-slots').length > 0;
}

export function findLockedSquare(idSquare: number): JQuery<HTMLElement> {
    return $(`#contains_all #events .grid-slots .grid-slot.locked[id_square="${idSquare}"]`);
}

export function findNewGridButton(): JQuery<HTMLElement> {
    return $('#contains_all #events .generate-new-grid');
}

export function hasUnlockedSquare(): boolean {
    return $('#contains_all #events .grid-slots .grid-slot.unlocked').length > 0;
}

/** The button of the reward popup, a blue redirect-to-harem included. */
export function findRewardPopupButton(): JQuery<HTMLElement> {
    return $('div#rewards_popup button.blue_button_L:not([disabled]):visible');
}
