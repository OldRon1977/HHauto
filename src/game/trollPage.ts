// trollPage.ts
//
// The page before a troll fight (/troll-pre-battle.html).

import { ConfigHelper } from "./ConfigHelper";
import { getPage } from "./PageHelper";
import { queryStringGetParam } from "./UrlHelper";

const BUTTONS = "#pre-battle .battle-buttons";

/**
 * Whether the game lets the player fight this troll; undefined without an
 * answer. An open troll's page carries `var opponent_fighter` and shared.Hero,
 * a closed one is the 2 KB "Troll not available yet!" page without either
 * (both measured). The page is fetched, never navigated to: the script does
 * not even start on the closed one.
 */
export async function fetchTrollOpen(trollId: number): Promise<boolean | undefined> {
    try {
        const response = await fetch(`/troll-pre-battle.html?id_opponent=${trollId}`, { credentials: "same-origin" });
        const html = response.ok ? await response.text() : "";
        return html === "" ? undefined : /var\s+opponent_fighter\s*=/.test(html);
    } catch {
        return undefined;
    }
}

/** Compares the start of the id only: the page of troll 12 also counts as that of troll 1. */
export function isOnTrollPage(trollId: number): boolean {
    return getPage() === ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle")
        && window.location.search.includes(`id_opponent=${trollId}`);
}

export function readShownTrollId(): number {
    return Number(queryStringGetParam(window.location.search, "id_opponent"));
}

function findGirlReward(): JQuery<HTMLElement> {
    return $("#pre-battle .oponnent-panel .opponent_rewards .rewards_list .slot.girl_ico[data-rewards]");
}

/** Whether the troll still gives a girl. */
export function hasGirlReward(): boolean {
    return findGirlReward().length > 0;
}

/** Whether the troll still gives this girl. Compares the start of the id only. */
export function isGirlInReward(girlId: number): boolean {
    return (findGirlReward().attr("data-rewards") ?? "").includes(`"id_girl":${girlId}`);
}

/**
 * The button for a single fight. The selector below has it as a link, so click
 * it with its own click(): jQuery's trigger does not follow a link.
 */
export function findFightButton(): HTMLElement | undefined {
    return $(`${BUTTONS} .green_button_L.battle-action-button`)[0];
}

export function isFightButtonDisabled(): boolean {
    return $("#pre-battle div.battle-buttons a.single-battle-button[disabled]").length > 0;
}

/** The button for ten or fifty fights at once. */
export function findBatchButton(fights: 10 | 50): HTMLElement | undefined {
    return $(`${BUTTONS} button.autofight[data-battles="${fights}"]`)[0];
}

/** What the fights of the button cost, in kobans. */
export function readBatchPrice(button: HTMLElement): number {
    return Number(button.getAttribute("price") ?? undefined);
}
