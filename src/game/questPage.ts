// questPage.ts -- the page of a quest, the list of the side quests, the page of
// a world, and what the game says about where the main adventure stands.

import { getHHVars } from "./gameVars";
import { parsePrice } from "./PriceHelper";

export const SIDE_QUESTS_PAGE = "side-quests";
export const SIDE_QUESTS_URL = "/side-quests.html";

export interface MainQuestState {
    id_quest: number;
    /** The quest, or the world once its last quest is done. */
    current_url: string;
}

/** Null where the page carries no quest data. */
export function readMainQuestState(): MainQuestState | null {
    const id_quest = Number(getHHVars("Hero.infos.questing.id_quest", false));
    const current_url = getHHVars("Hero.infos.questing.current_url", false);
    if (!id_quest || typeof current_url !== "string") return null;
    return { id_quest, current_url };
}

/** The quest the main adventure is at, null where the page does not say. */
export function readMainQuestId(): number | null {
    return getHHVars("Hero.infos.questing.id_quest") as number | null;
}

/** The path of the open page, which is /quest/<id> on a quest. */
export function readOpenPath(): string {
    return window.location.pathname;
}

/** The address of the first side quest that still has a reward. */
export function readOpenSideQuestUrl(): string | undefined {
    return $(".side-quest:has(.slot) .side-quest-button").attr("href");
}

/** The quest a world has got to: the highest one its page links as an icon, 0 when it links none. */
function readQuestOfWorld(html: string): number {
    const page = new DOMParser().parseFromString(html, "text/html");
    const ids = Array.from(page.querySelectorAll('a.ico-quest[href*="/quest/"]'),
        (link) => Number(link.getAttribute("href")?.match(/\/quest\/(\d+)/)?.[1] ?? 0));
    return Math.max(0, ...ids);
}

/**
 * The quest to open in a world, 0 when the player cannot enter it. The page is
 * fetched and never opened: a closed world answers with a notice and without
 * shared.Hero, and the script does not start there.
 */
export async function fetchQuestOfWorld(world: number): Promise<number> {
    try {
        const response = await fetch(`/world/${world}`, { credentials: "same-origin" });
        return response.ok ? readQuestOfWorld(await response.text()) : 0;
    } catch {
        return 0;
    }
}

/**
 * Confirms the popup of a new level. Its Ok button is the only control: there
 * is no close element, but a skin that gives it one costs nothing here. From
 * level 30 on a second button leads to the hero's page, so only the first one
 * is clicked. The popup exists only while it is shown, so its presence is the
 * signal and :visible is not needed.
 */
export function confirmLevelUp(): void {
    $("#level_up close").trigger("click");
    $("#level_up button.blue_button_L:not([disabled])").first().trigger("click");
}

/** Closes a text popup that lies over the quest. */
export function closeMessagePopup(): void {
    $("#popup_message close").trigger("click");
}

/** The buttons that take the rewards, of the popup that lies over the quest. */
export function findRewardButtons(): JQuery<HTMLElement> {
    return $("div#rewards_popup button.blue_button_L:not([disabled]):visible, div#rewards_popup button.purple_button_L:not([disabled]):visible");
}

/** The button of the reward popup at the end of a play, clickable or not. */
export function findPlayRewardButton(): JQuery<HTMLElement> {
    return $('#popups[style="display: block;"]>#rewards_popup[style="display: block;"] button.blue_button_L[confirm_blue_button]');
}

/** The popup with which the game refuses a step for money. */
export function findNoMoneyPopup(): JQuery<HTMLElement> {
    return $("#not_enough_SC_popup");
}

export function readMissingMoney(popup: JQuery<HTMLElement>): number {
    return parsePrice($('span[rel="money"]', popup).first().text());
}

/** Its close control; the only other one leads to the harem. */
export function closeNoMoneyPopup(popup: JQuery<HTMLElement>): void {
    $("close.closable", popup).trigger("click");
}

/**
 * The game's view of a finished quest: archive arrows and no step button.
 * Every step the game's quest.js knows (next, use, fight, use item, claim
 * reward, finish, outfit) is a .next-button.
 */
export function isFinishedQuestShown(): boolean {
    return $("#controls #archive-back, #controls #archive-next").length > 0
        && $("#controls button.next-button").length === 0;
}

/**
 * #skip-quest is no way forward but a koban price behind a confirmation. It
 * stands beside the next button, before or behind it. The ids of the set are
 * read from its first element and a click goes to all of them, so it must not
 * be in there. Neither must the ad button.
 */
const STEP_BUTTON = "button:not([class*='ad_']):not([style*='display:none']):not([style*='display: none']):not(#skip-quest)";

/** The buttons that carry the step. Empty while the game shows none. */
export function findStepButtons(): JQuery<HTMLElement> {
    return $(`#controls ${STEP_BUTTON}`);
}

/** The first of the answers when the step is a choice. */
export function findFirstChoice(): JQuery<HTMLElement> {
    return $(`.buttons-container ${STEP_BUTTON}`).first();
}

/** The free button even when it is hidden. */
export function findFreeButton(): JQuery<HTMLElement> {
    return $("#controls button#free");
}

/** NaN or 0 when the page shows no price to pay. */
export function readStepPrice(): number {
    return parsePrice($("#controls button#pay .action-cost .price").first().text());
}

export function readButtonPrice(button: JQuery<HTMLElement>): { amount: number, isEnergy: boolean } {
    return {
        amount: parsePrice($(".action-cost .price", button).first().text()),
        isEnergy: $(".action-cost .energy_quest_icn", button).length > 0,
    };
}

/** The button that pays for a girl's grade at the end of its quest. */
export function findGradeButton(): JQuery<HTMLElement> {
    return $("#controls button.grade-complete-button:not([style*='display:none']):not([style*='display: none'])");
}

/** Null when the button shows no price. */
export function readGradePrice(button: JQuery<HTMLElement>): number | null {
    const text = $(".price", button)[0]?.innerText;
    return text ? parsePrice(text) : null;
}

/** How many of the needed item the player has. */
export function readItemCount(): number {
    return Number($("#controls .item span").text());
}

/** What the buttons of the step are called, for the log. */
export function describeButtons(): string {
    return $("#controls button").map((_index, button) => button.id || button.className).get().join(", ");
}
