// girlPage.ts -- the page of a girl (/girl/<id>): its tabs, the popups for her
// levels, grades and awakening, her skills, her gear slots and the inventory
// beside them. The slots are only there on the equipment tab.

import { safeJsonParse } from "../core/json";
import type { GirlGearItem } from "./girlArmor";

export function clickTab(tab: string): void {
    $(`#girl-leveler-tabs .switch-tab[data-tab="${tab}"]`).trigger('click');
}

export function addBesideTabs(html: string): void {
    $('#girl-leveler-tabs').append(html);
}

export function isTabShown(tab: string): boolean {
    return $('#' + tab).is(':visible');
}

/** Whether the game has drawn the data of the tab. With the answer to the tab's
 *  request it draws the progress bar of the gift and book tabs and fills in the
 *  scroll count of the skills tab. Any other tab counts as filled. */
export function isTabFilled(tab: string): boolean {
    if (tab === 'affection' || tab === 'experience') {
        return $(`#${tab} .girl-resource-section .bar-section`).length > 0;
    }
    return tab !== 'skills' || readAvailableScrolls().trim() !== '';
}

/** The text of the skills tab; empty until the game has filled it in. */
export function readAvailableScrolls(): string {
    return $('.main-skill-block .available-resources .resource-value').text();
}

/** Around the picture of the girl: on her page, on the waifu page and on the harem page. */
export function findGirlPicture(): JQuery<HTMLElement> {
    return $(".girl-leveler-panel .girl-section, .waifu-page-container .girl-display, #harem_right .avatar-box");
}

/** The tabs on which the girl is given something from the inventory. */
export type GiftTab = 'affection' | 'experience';

/** "Max out": what the inventory gives, up to the next grade or awakening. */
export function findMaxOutButton(tab: string): JQuery<HTMLElement> {
    return $('#girl-leveler-max-out-' + tab + ':not([disabled])');
}

/** "Max Grade-up" and "Max Level-up": up to the last grade or level. */
export function findMaxOutAllButton(tab: string): JQuery<HTMLElement> {
    return $('#girl-leveler-max-out-all-levels-' + tab + ':not([disabled])');
}

/** The popup behind "max out all". */
export const MAX_OUT_ALL_POPUP = '#girl_max_out_all_levels_popup';
/** The confirm buttons, once the prices are loaded. */
export const CONFIRM_MAX_OUT = '#girl_max_out_popup button.blue_button_L:not([disabled]):visible[confirm_callback]';
export const PAY_ALL_WITH_CASH = `${MAX_OUT_ALL_POPUP} button.green_button_L:not([disabled]):visible[confirm_callback][currency="soft_currency"]`;
export const PAY_ALL_WITH_GEMS = `${MAX_OUT_ALL_POPUP} button.blue_button_L:not([disabled]):visible[confirm_callback]`;

export function findConfirmMaxOut(): JQuery<HTMLElement> {
    return $(CONFIRM_MAX_OUT);
}

/** Whether the button is the one of "max out", which costs no more than the inventory. */
export function isInMaxOutPopup(button: JQuery<HTMLElement>): boolean {
    return button.closest('#girl_max_out_popup').length > 0;
}

export function readMaxOutAllCost(currency: 'soft_currency' | 'gems'): number {
    return Number($(`${MAX_OUT_ALL_POPUP} .slot_${currency} .amount`).text().replace(/\D+/g, ""));
}

/** The "No" of the popup behind "max out all". */
export function declineMaxOutAll(): void {
    $(`${MAX_OUT_ALL_POPUP} button.blue_button_L:not([confirm_callback])`).first().trigger('click');
}

/** Only there while the experience tab is shown (measured). */
export function findAwakenButton(): JQuery<HTMLElement> {
    return $('#awaken:not([disabled])');
}

/** The confirm button of the awakening popup, also while the game keeps it disabled. */
export function findConfirmAwakening(): JQuery<HTMLElement> {
    return $('#awakening_popup button.awaken-btn:visible');
}

export function readAwakeningText(): string {
    return $('#awakening_popup').text().replace(/\s+/g, ' ').trim();
}

export function closeAwakeningPopup(): void {
    $('#awakening_popup').closest('.popup_wrapper').find('close, .close_cross').first().trigger('click');
}

/** The link to the quest of the next grade, there once the affection is full. */
function findGradeQuestLink(): JQuery<HTMLElement> {
    return $('.upgrade_girl');
}

export function isGradeQuestOffered(): boolean {
    return findGradeQuestLink().length > 0;
}

export function readGradeQuestUrl(): string | undefined {
    return findGradeQuestLink().attr('href');
}

const ENABLED_UPGRADE_BUTTON = 'button.blue_button_L:not([disabled])';

/** The game's "+" of every skill that can be raised. */
export function findSkillUpgradeButtons(): JQuery<HTMLElement> {
    return $(`#skills .skill-upgrade ${ENABLED_UPGRADE_BUTTON}`);
}

/** The game's "+" of the skill, without an id of the first one that can be raised. */
export function findSkillUpgradeButton(skillId?: number | string): HTMLElement | undefined {
    if (skillId === undefined) return findSkillUpgradeButtons()[0];
    return $(`#skills .skill-upgrade .skill-upgrade-row[skill-id='${skillId}'] ${ENABLED_UPGRADE_BUTTON}`)[0];
}

/** The skill of the row the element is in; -1 without one. */
export function readSkillId(element: HTMLElement): number {
    return Number($(element).parents('.skill-upgrade-row').attr('skill-id') || -1);
}

/** Appends to the row of every skill that can be raised. */
export function addToRaisableSkills(html: string): void {
    $('.skill-upgrade-row').has(ENABLED_UPGRADE_BUTTON).append(html);
}

/** The script's own buttons in the rows of the skills. */
export function findOwnSkillButtons(): JQuery<HTMLElement> {
    return $('.hhsingleskill');
}

/** A piece as its slot on the page describes it. */
export interface ShownGear extends GirlGearItem {
    id_item?: number | string;
    id_equipement?: number | string;
}

/** The data-d of a slot; null without a readable one. */
function readPiece(slot: HTMLElement | undefined): ShownGear | null {
    return slot?.dataset.d ? safeJsonParse<ShownGear | null>(slot.dataset.d, null) : null;
}

/** On the equipment tab, from her worn pieces to the inventory. */
export function openGearInventory(): void {
    $('#girl-equip').trigger('click');
}

/** The six slots of the girl, by their place on the page. */
export function findGearSlots(): HTMLElement[] {
    return $('.equipment_slot').toArray();
}

/** What the girl wears in the slot; null for an empty one. */
export function readWornPiece(slot: HTMLElement): ShownGear | null {
    return readPiece($(slot).find('.slot[data-d]')[0]);
}

function findInventorySlots(): HTMLElement[] {
    return $('.right-section .slot[data-d]').toArray();
}

export function countInventoryPieces(): number {
    return findInventorySlots().length;
}

/** The pieces in the list that have stats, each with its element. */
export function readInventoryPieces(): { element: HTMLElement, piece: ShownGear }[] {
    return findInventorySlots().flatMap((element) => {
        const piece = readPiece(element);
        return piece?.caracs ? [{ element, piece }] : [];
    });
}

export function findInventoryPiece(idGirlArmor: number | string): HTMLElement | undefined {
    return findInventorySlots().find((element) => readPiece(element)?.id_girl_armor === idGirlArmor);
}

/** Everything around the inventory that can be scrolled, and the page itself:
 *  which of them makes the game load more is not known. */
export function findInventoryScrollers(): HTMLElement[] {
    const scrollers = $('.right-section, .right-section *').toArray()
        .filter((element) => element.scrollHeight > element.clientHeight + 5);
    return [...scrollers, document.scrollingElement as HTMLElement || document.body];
}

export function scrollToEnd(scrollers: HTMLElement[]): void {
    for (const scroller of scrollers) {
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    }
}

export function scrollToTop(scrollers: HTMLElement[]): void {
    for (const scroller of scrollers) scroller.scrollTop = 0;
}

/** The button that puts the selected piece on. The game hides it until a piece
 *  is selected; it is shown here in any case. Null when the page has none. */
export function revealEquipButton(): HTMLButtonElement | null {
    const button = $<HTMLButtonElement>('#girl-equipment-equip').removeClass('hidden').removeAttr('hidden');
    return button[0] ?? null;
}

export function isEquipButtonDisabled(button: HTMLButtonElement): boolean {
    return button.disabled || button.classList.contains('disabled');
}
