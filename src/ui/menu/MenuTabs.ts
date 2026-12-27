// MenuTabs.ts
//
// The tabbed body of the #sMenu panel — a rail of area buttons on the left and
// one pane per area on the right. What is in the panes is in menuAreas.ts, the
// marks on the blocks and areas are in blockMarks.ts.
//
// Two layouts share this markup (#1834): the tab rail, and -- with
// singlePageMenuEnabled on -- every area stacked in one scrolling list, for
// players who want the whole configuration under one pair of eyes. The stacked
// layout is CSS only (#sMenu.menuStacked), so switching costs no rebuild and no
// reload. The area order is the user's (chosenMenuOrder) in both.

import { getTextForUI } from "../i18n/getTextForUI";
import { MENU_AREAS, menuAreaIds } from "./menuAreas";
import type { InputPatterns, MenuArea } from "./menuAreas";
import { resolveMenuOrder } from "./MenuOrder";
import { chosenMenuOrder, openMenuTab } from "./state";

const t = (key: string): string => getTextForUI(key, "elementText");

/** The rail of area buttons plus one pane per area. */
export function buildTabbedBody(patterns: InputPatterns, debugEnabled: boolean): string {
    // The user's order, repaired against the areas of this build.
    const areas = resolveMenuOrder(chosenMenuOrder.read(), menuAreaIds())
        .map(id => MENU_AREAS.find(area => area.id === id))
        .filter((area): area is MenuArea => area !== undefined);
    // The badge is filled in by refreshMenuState() once the checkboxes carry
    // their stored state; rendering it here would always read "0/n". An area
    // with nothing to count (Harem) has its badge emptied and hidden there,
    // for the same reason: only the repaint knows what this game shows.
    const rail = areas.map(area =>
        `<div class="menuTab" data-tab="${area.id}">`
            + `<span class="menuTabIcon">${area.icon}</span>`
            + `<span class="menuTabName">${t(area.nameKey)}</span>`
            + `<span class="menuTabBadge" data-badge="${area.id}"></span>`
        + `</div>`).join('');
    // The stacked layout hides the rail, so the area count needs a second home
    // there: the pane heading. Same data-badge, so one repaint fills both.
    const panes = areas.map(area =>
        `<div class="menuPane" data-pane="${area.id}">`
            + `<div class="menuPaneTitle">${t(area.titleKey)}`
                + `<span class="menuTabBadge menuPaneBadge" data-badge="${area.id}"></span></div>`
            + `<div class="menuGroups">${area.buildGroups(patterns, debugEnabled)}</div>`
        + `</div>`).join('');
    return `<div class="menuBody">`
        + `<div class="menuTabs" id="sMenuTabs">${rail}</div>`
        + `<div class="menuPanes" id="sMenuPanes">${panes}</div>`
    + `</div>`;
}

function selectTab(id: string): void {
    for (const el of document.querySelectorAll('#sMenuTabs .menuTab')) {
        el.classList.toggle('active', (el as HTMLElement).dataset.tab === id);
    }
    for (const el of document.querySelectorAll('#sMenuPanes .menuPane')) {
        el.classList.toggle('active', (el as HTMLElement).dataset.pane === id);
    }
    const panes = document.getElementById('sMenuPanes');
    if (panes !== null) panes.scrollTop = 0;
}

/**
 * Wires the tab rail and restores the area that was open before.
 *
 * Must run AFTER maskInactiveMenus(): a game without champions has every group
 * of that pane hidden, and an area with nothing left in it should not offer a
 * button at all. If the remembered area is one of those, the first remaining
 * one is opened instead.
 */
export function initMenuTabs(): void {
    const rail = document.getElementById('sMenuTabs');
    if (rail === null) return;

    const available: string[] = [];
    for (const tabEl of Array.from(rail.querySelectorAll('.menuTab')) as HTMLElement[]) {
        const id = tabEl.dataset.tab;
        if (id === undefined) continue;
        const pane = document.querySelector(`#sMenuPanes .menuPane[data-pane="${id}"]`);
        const groups = pane === null ? [] : Array.from(pane.querySelectorAll('.menuGroup'));
        const anyVisible = groups.some(g => (g as HTMLElement).style.display !== 'none');
        if (anyVisible) {
            available.push(id);
            tabEl.addEventListener('click', () => {
                selectTab(id);
                openMenuTab.write(id);
            });
        } else {
            tabEl.style.display = 'none';
            // The stacked layout shows every pane, so an area with all groups
            // hidden has to be taken out there as well -- otherwise it renders
            // as a heading with nothing underneath it.
            if (pane !== null) pane.classList.add('menuPaneEmpty');
        }
    }
    if (available.length === 0) return;

    const remembered = openMenuTab.read();
    selectTab(available.includes(remembered) ? remembered : available[0]);
}

/** Denser rows and smaller type. CSS-only, like applyMenuLayout. */
export function applyMenuDensity(compact: boolean): void {
    const menu = document.getElementById('sMenu');
    if (menu === null) return;
    menu.classList.toggle('menuCompact', compact);
}

/**
 * Switch between the tab rail and the stacked list. CSS-only, so no rebuild and
 * no reload: the panes keep their DOM, their bound inputs and their values. The
 * remembered area stays selected underneath, which is what makes switching back
 * land where the user left off.
 */
export function applyMenuLayout(stacked: boolean): void {
    const menu = document.getElementById('sMenu');
    if (menu === null) return;
    menu.classList.toggle('menuStacked', stacked);
    const panes = document.getElementById('sMenuPanes');
    if (panes !== null) panes.scrollTop = 0;
}

/**
 * Re-order rail and panes in place. appendChild on an element that is already a
 * child moves it, so walking the order once leaves the DOM in exactly that
 * sequence. Ids the DOM does not have (an area this game hides) are skipped.
 */
export function applyMenuOrder(order: readonly string[]): void {
    const rail = document.getElementById('sMenuTabs');
    const panes = document.getElementById('sMenuPanes');
    if (rail === null || panes === null) return;
    for (const id of order) {
        const tab = rail.querySelector(`.menuTab[data-tab="${id}"]`);
        if (tab !== null) rail.appendChild(tab);
        const pane = panes.querySelector(`.menuPane[data-pane="${id}"]`);
        if (pane !== null) panes.appendChild(pane);
    }
}

export interface MenuAreaRow {
    id: string;
    label: string;
}

/**
 * The areas the reorder popup lists: the ones actually on screen, in their
 * current order. An area this game has no features for is left out -- offering
 * a row for something the user cannot see would be noise. It is not lost
 * either: resolveMenuOrder puts any unmentioned area back at its default
 * position the next time the menu is built.
 */
export function visibleMenuAreas(): MenuAreaRow[] {
    const rail = document.getElementById('sMenuTabs');
    if (rail === null) return [];
    const rows: MenuAreaRow[] = [];
    for (const tabEl of Array.from(rail.querySelectorAll('.menuTab')) as HTMLElement[]) {
        const id = tabEl.dataset.tab;
        if (id === undefined || tabEl.style.display === 'none') continue;
        const iconEl = tabEl.querySelector('.menuTabIcon');
        const nameEl = tabEl.querySelector('.menuTabName');
        const icon = iconEl === null ? '' : String(iconEl.textContent ?? '');
        const name = nameEl === null ? id : String(nameEl.textContent ?? id);
        rows.push({ id, label: (icon + ' ' + name).trim() });
    }
    return rows;
}
