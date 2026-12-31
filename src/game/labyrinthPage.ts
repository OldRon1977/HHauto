// labyrinthPage.ts -- the elements of the labyrinth page (labyrinth.html): the
// board of the current floor, the sweep, the relic choice and the notice of a
// cleared labyrinth.

import { logHHAuto } from "../core/log/log";
import { convertTimeToInt } from "./timerText";

/** One hex as the page shows it. */
export interface LabyBoardHex {
    /** The `key` of its row (1 = start, 11 = boss). */
    row: number;
    /** The number in `hex_<id>`, 1 = leftmost. */
    id: number;
    /** `opponent_*`, `treasure`, `shrine` or `hero`. */
    type: string;
    /** `completed-hex`: walked or skipped. */
    done: boolean;
    /** Carries `.clickable-hex`. */
    selectable: boolean;
    /** `data-power`, 0 where the page shows none. */
    power: number;
}

/** Type and state from the class list of a hex's `.hex-type` image. */
export function readHexTypeClasses(classList: string): { type: string; done: boolean } {
    const tokens = classList.split(/\s+/).filter((t) => t.length > 0);
    const type = tokens.find((t) => t !== 'hex-type' && t !== 'completed-hex' && t !== 'upcoming-hex') || '';
    return { type, done: tokens.includes('completed-hex') };
}

/** The current floor's board, row 1 (start) first. */
export function readBoard(): LabyBoardHex[][] {
    const rows = $('.floor-container .row-hex-container').toArray()
        .map((row) => ({ row, key: Number($(row).attr('key')) }))
        .filter((r) => r.key > 0)
        .sort((a, b) => a.key - b.key);
    return rows.map(({ row, key }) => $('.hex-container', row).toArray().map((hex) => {
        const { type, done } = readHexTypeClasses($('.hex-type', hex).first().attr('class') || '');
        return {
            row: key,
            id: Number((hex.id || '').replace('hex_', '')) || 0,
            type,
            done,
            selectable: $('.clickable-hex', hex).length > 0,
            power: Number($('.opponent-power .opponent-power-text', hex).attr('data-power')) || 0,
        };
    }));
}

/** The floor of the open tab, 0 when the page does not say. */
export function readFloorNumber(): number {
    const floorDom = $('#labyrinth-tabs .tab-switcher-fade-in .floor-number-text');
    let floor = 0;
    if (floorDom.length > 0) {
        floor = Number(floorDom.text());
        if (isNaN(floor) || floor === 0) {
            logHHAuto("Error getting floor");
            floor = 0;
        }
    }
    return floor;
}

export function isLabyrinthCleared(): boolean {
    return $('.cleared-labyrinth-container').length > 0;
}

/** Like isLabyrinthCleared, but only while the player sees the notice. */
export function isClearedNoticeVisible(): boolean {
    return $('.cleared-labyrinth-container:visible').length > 0;
}

/** Seconds until the next labyrinth opens, undefined when the notice shows no timer. */
export function readSecondsToReset(): number | undefined {
    const timer = $('.cleared-labyrinth-container:visible .labyrinth-timer span[rel=expires]');
    return timer.length > 0 ? convertTimeToInt(timer.text()) : undefined;
}

/** The button that sweeps the floor; empty while the floor cannot be swept. */
export function findSweepButton(): JQuery<HTMLElement> {
    return $('#sweeping-floor:not([disabled])');
}

/** The button in the preview of a sweep, null until the preview is open. */
export function findSweepConfirmButton(): JQuery<HTMLElement> | null {
    const button = $('#labyrinth_sweeping_preview_popup #popup_confirm.blue_button_L:visible');
    return button.length > 0 ? button : null;
}

/** The arrow the script puts on the hex it chooses. */
export function findChosenArrow(): JQuery<HTMLElement> {
    return $('.labChosen');
}

/** The opponent on the hex with the arrow; null when the arrow is missing or on another hex. */
export function readChosenOpponent(): { target: string; power: number } | null {
    const hex = findChosenArrow().first().closest('.hex-container');
    const button = $('.clickable-hex', hex).first();
    if (hex.length === 0 || !(button.attr('hex_type') || '').includes('opponent_')) return null;
    const row = hex.closest('.row-hex-container').attr('id') || '';
    return {
        target: `${readFloorNumber()}/${row}/${button.attr('hex_id') || ''}`,
        power: Number($('.opponent-power .opponent-power-text', hex).attr('data-power')) || 0,
    };
}

/** What can be clicked on a hex; empty when the hex cannot be entered. */
export function findHexButton(hex: LabyBoardHex): JQuery<HTMLElement> {
    return $(`#row_${hex.row} #hex_${hex.id} .clickable-hex`).first();
}

export function findHexImage(hex: LabyBoardHex): JQuery<HTMLElement> {
    return $(`#row_${hex.row} #hex_${hex.id} .hex-type`).first();
}

/** One relic of the choice. */
export interface RelicCard {
    /** 1 common, 2 rare, 3 epic, 4 legendary, 5 mythic, 0 unknown. */
    rarity: number;
    /** The relic is for one girl. */
    isGirl: boolean;
    /** The element of a team relic for one element, otherwise "". */
    element: string;
    card: JQuery<HTMLElement>;
}

const RELIC_RARITIES = ['common-relic', 'rare-relic', 'epic-relic', 'legendary-relic', 'mythic-relic'];
const RELIC_CARDS = '#labyrinth_reward_popup #reward_holder .relic-container';

function readRelicCard(card: JQuery<HTMLElement>): RelicCard {
    let rarity = 0;
    RELIC_RARITIES.forEach((name, index) => {
        if (card.hasClass(name)) rarity = index + 1;
    });
    const icon = card.find('.team-relic-icon').children().first().attr('class') || '';
    return {
        rarity,
        isGirl: card.hasClass('large-card'),
        element: icon.substring(0, icon.indexOf('_element_relic_icn')),
        card,
    };
}

export function readRelicCards(): RelicCard[] {
    return $(RELIC_CARDS).toArray().map((card) => readRelicCard($(card)));
}

export function isRelicChoiceOpen(): boolean {
    return $('#labyrinth_reward_popup .relic-container').length > 0;
}

/** False once the claim has taken the buttons away, though the popup may still show the relics. */
export function canClaimRelic(): boolean {
    return $('#labyrinth_reward_popup .relic-container .claim-relic-btn').length > 0;
}

/** The mark the script puts on the relic it chooses. */
export function findRelicMarks(): JQuery<HTMLElement> {
    return $('.relicChosen');
}

export function findMarkedRelicCard(): JQuery<HTMLElement> {
    return $(RELIC_CARDS).filter((_i, el) => $('.relicChosen', el).length > 0).first();
}

export function findClaimButton(card: JQuery<HTMLElement>): JQuery<HTMLElement> {
    return $('.relic-card-buttons .claim-relic-btn', card).first();
}

/** The claim buttons of the relics that are not for one girl. */
export function findFirstTeamClaimButton(): JQuery<HTMLElement> {
    return $(`${RELIC_CARDS}:not(.large-card) .relic-card-buttons .claim-relic-btn`);
}
