// blockMarks.ts
//
// Paints the marks of the settings menu (#1834): the dot on every block
// heading, the count on every area, and the rows a switch elsewhere has taken
// out of play. What the states mean is in MenuBadge.ts, which blocks there are
// is in menuAreas.ts.

import { areaState, blockState, countBlocks, formatBadge, BlockState } from "./MenuBadge";
import { getTextForUI } from "../i18n/getTextForUI";

/**
 * Read a switch straight from the panel rather than from storage, so the marks
 * follow a click immediately -- before the value is written. `undefined` means
 * the row is not in this build's markup (see blockState).
 */
function switchState(key: string): boolean | undefined {
    const el = document.getElementById(key);
    return el === null ? undefined : (el as HTMLInputElement).checked;
}

/** `data-block="a,b"` as a list; `[]` when the attribute is absent or empty. */
function attrList(el: HTMLElement, name: string): string[] {
    const raw = el.getAttribute(name);
    return raw === null || raw === '' ? [] : raw.split(',');
}

/**
 * Whether the game hid this group.
 *
 * maskInactiveMenus() sets display:none on the group element of a feature this
 * game does not have, and debugOnly() wraps whole groups in a hidden div --
 * both leave the switches in the DOM with their stored values. Counting those
 * would put a block in the denominator that the player cannot see, so the walk
 * goes up to the pane looking for either kind of hiding.
 */
function isHidden(el: HTMLElement): boolean {
    for (let node: HTMLElement | null = el; node !== null; node = node.parentElement) {
        if (node.style.display === 'none') return true;
        if (node.classList.contains('menuPane')) break;
    }
    return false;
}

/** Which label explains which colour, for the tooltip on a block's dot. */
const STATE_TEXT_KEY: Record<'on' | 'conflict' | 'off', string> = {
    on: 'menuBlockOn',
    conflict: 'menuBlockConflict',
    off: 'menuBlockOff',
};

/**
 * Repaint every block heading and every area count from the current checkbox
 * states (#1834).
 *
 * Everything is read off the panel: which blocks exist, which the game hides,
 * and what each switch is set to. Nothing here has to be kept in step with the
 * markup by hand.
 */
export function refreshMenuState(): void {
    const panes = document.getElementById('sMenuPanes');
    if (panes === null) return;
    for (const paneEl of Array.from(panes.querySelectorAll('.menuPane')) as HTMLElement[]) {
        const states: BlockState[] = [];
        for (const groupEl of Array.from(paneEl.querySelectorAll('.menuGroup[data-block]')) as HTMLElement[]) {
            const state = isHidden(groupEl) ? 'none' : blockState({
                masters: attrList(groupEl, 'data-block'),
                requires: attrList(groupEl, 'data-requires'),
                options: attrList(groupEl, 'data-options'),
            }, switchState);
            states.push(state);
            if (state === 'none') {
                groupEl.removeAttribute('data-state');
                continue;
            }
            groupEl.setAttribute('data-state', state);
            // What the colour means, in words, for anyone who does not read a
            // dot the way the panel intends it.
            const dot = groupEl.querySelector('.menuBlockDot');
            if (dot !== null) dot.setAttribute('title', getTextForUI(STATE_TEXT_KEY[state], "elementText"));
        }
        refreshDisabledRows(paneEl);
        const count = countBlocks(states);
        const text = formatBadge(count);
        const state = areaState(count);
        for (const badge of Array.from(
            panes.ownerDocument.querySelectorAll(`[data-badge="${paneEl.dataset.pane}"]`)) as HTMLElement[]) {
            badge.textContent = text;
            badge.setAttribute('data-state', state);
        }
    }
}

/**
 * Grey out the rows a switch elsewhere has taken out of play (see
 * `disabledBy` in MenuWidgets.hhMenuSwitch). Only the control is disabled and
 * the row dimmed -- the value stays in storage and in the checkbox, so the row
 * comes back exactly as the user left it. A row whose controller is not in
 * this build (a debug-only switch, a dropped setting) stays enabled: a switch
 * nobody can turn on cannot be blocking anything.
 */
function refreshDisabledRows(paneEl: HTMLElement): void {
    for (const rowEl of Array.from(paneEl.querySelectorAll('[data-disabled-by]')) as HTMLElement[]) {
        const disabled = switchState(rowEl.getAttribute('data-disabled-by') ?? '') === true;
        rowEl.classList.toggle('menuRowDisabled', disabled);
        for (const input of Array.from(rowEl.querySelectorAll('input, select')) as (HTMLInputElement | HTMLSelectElement)[]) {
            input.disabled = disabled;
        }
    }
}

let stateHandlersBound = false;

/**
 * Keep the marks in step with the panel. Delegated on the panes container, so
 * it survives a layout switch and covers rows built later.
 */
export function bindMenuStateUpdates(): void {
    if (stateHandlersBound) return;
    const panes = document.getElementById('sMenuPanes');
    if (panes === null) return;
    stateHandlersBound = true;
    panes.addEventListener('change', (event) => {
        const target = event.target as HTMLElement | null;
        if (target === null || (target as HTMLInputElement).type !== 'checkbox') return;
        refreshMenuState();
    });
}
