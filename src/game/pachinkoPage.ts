// pachinkoPage.ts -- the elements of the pachinko page (pachinko.html): the
// tiles that choose a pachinko, and the playing zone that shows the chosen one;
// and the game's answer to a pull.

import { logHHAuto } from "../core/log/log";
import { safeJsonParse } from "../core/json";

/** The pachinkos with a free pull, by the name the game gives them. */
export type FreePachinkoType = "great" | "mythic" | "equipment";

export function findPachinkoTile(type: FreePachinkoType): JQuery<HTMLElement> {
    return $(`.game-simple-block[type-pachinko=${type}]`);
}

/** The type of the pachinko in the playing zone. */
export function readShownPachinkoType(): string | undefined {
    return $("#pachinko_whole .playing-zone").attr("type-panel");
}

export function findFreePullButton(): JQuery<HTMLElement> {
    return $('#playzone-replace-info button[data-free="true"].blue_button_L');
}

/** The countdown to the next free pull, "" when the page has none. */
export function readFreePullCountdown(type: FreePachinkoType): string {
    return $(`.${type}-timer span[rel="expires"]`).text();
}

/** Where the script puts its button. */
export function findPachinkoSection(): JQuery<HTMLElement> {
    return $("#contains_all section");
}

/** The heading of the shown pachinko, in the language of the game. */
export function readPachinkoName(): string {
    return $("div.playing-zone #playzone-replace-info div.cover h2")[0]?.innerText ?? "";
}

/**
 * The shown pachinko: event, epic, mythic, equipment or great, "" without a
 * playing zone. Preferred over the heading, which is translated, and over the
 * orb names, which differ per panel and per game. That the zone is always the
 * one readShownPachinkoType looks at is not measured.
 */
export function readPanelType(): string {
    return $("div.playing-zone").attr("type-panel") ?? "";
}

const PRIZE_LIST = "div.playing-zone .game-rewards .list-prizes";

export function hasPrizeList(): boolean {
    return $(PRIZE_LIST).length > 0;
}

/**
 * Girls still to win in the shown pachinko.
 *
 * Two markers, because the game uses two. Measured across all five panels:
 * Event and Epic carry `.girl_shards`, Mythic carries `.pachinko-pool-girl`
 * instead. Reading only the first one gives 0 for a Mythic pachinko with three
 * girls in its pool (#1863). Equipment carries neither: its prizes are
 * `.girl_armor`, equipment with a girl's picture on it.
 */
export function countGirlsToWin(): number {
    let count = 0;
    $(`${PRIZE_LIST} .girl_shards, ${PRIZE_LIST} .pachinko-pool-girl`).each(function () {
        try {
            count += safeJsonParse<unknown[]>($(this).attr("data-rewards"), []).length;
        } catch (error) {
            logHHAuto("Could not count pachinko girls to win: " + error);
        }
    });
    return count;
}

const ORB_BUTTON = "div.playing-zone div.btns-section button.blue_button_L";

/** The names of the orbs the shown pachinko takes, one for each button. */
export function readOrbNames(): string[] {
    return $(ORB_BUTTON).toArray().map((button) => $(button).attr("orb_name") ?? "");
}

export function findOrbButton(orbName: string): JQuery<HTMLElement> {
    return $(`${ORB_BUTTON}[orb_name=${orbName}]`);
}

/** The count on the button as the page shows it, undefined when it has none. */
export function readOrbsLeftText(orbName: string): string | undefined {
    return findOrbButton(orbName).find("span[total_orbs]")[0]?.innerText;
}

/** The count on the button. It can lag behind the server during a fast run (#1745). */
export function readOrbsLeft(orbName: string): number {
    const count = Number(findOrbButton(orbName).find("span[total_orbs]").first().text());
    if (Number.isNaN(count)) {
        logHHAuto("ERROR getting orbs left");
        return 0;
    }
    return count;
}

/** How many pulls one orb is worth, as the player knows it. */
export function describePullsOfOrb(orbName: string): string {
    switch (orbName) {
        case "o_v4": return "4";
        case "o_e1":
        case "o_eq1":
        case "o_g1":
        case "o_m1": return "1";
        case "o_eq2": return "2";
        case "o_m3": return "3";
        case "o_m6": return "6";
        case "o_eq10":
        case "o_g10":
        case "o_e10": return "10";
        case "o_ed": return "Draft";
        default: return "Unknown";
    }
}

/** The game's warning that there is no girl left to win. Not every pachinko raises it (#1863). */
export function findNoGirlsWarning(): JQuery<HTMLElement> {
    return $("#confirm_pachinko");
}

export function findWarningConfirmButton(): JQuery<HTMLElement> {
    return findNoGirlsWarning().find("#popup_confirm.blue_button_L").first();
}

/** The button for one more pull in the game's reward popup. */
export function findPlayAgainButton(): JQuery<HTMLElement> {
    return $(".popup_buttons #play_again:visible");
}

export function isGirlInReward(): boolean {
    return $("#rewards_popup #reward_holder .shards_wrapper:visible").length > 0;
}

export function hasRewardPopupButton(): boolean {
    return $("#rewards_popup button.blue_button_L:visible, #rewards_popup button.purple_button_L:visible").length > 0;
}

export interface PullAnswer {
    isRefused: boolean;
    /** The orbs left by their name, for the kinds the answer names. */
    orbs?: Record<string, unknown>;
}

/** Calls back for every answered pull on this page, also one the player has made. There is no way to stop it. */
export function onPullAnswered(callback: (answer: PullAnswer) => void): void {
    $(document).ajaxComplete((_event, xhr, options) => {
        if (!options.data || !xhr.responseText.length) return;
        const request = new URLSearchParams(options.data);
        if (request.get("action") !== "play" || request.get("class") !== "Pachinko") return;
        const response = safeJsonParse<{
            success?: boolean;
            rewards?: { heroChangesUpdate?: { orbs?: Record<string, unknown> } };
        } | null>(xhr.responseText, null);
        callback({
            isRefused: !response?.success,
            orbs: response?.rewards?.heroChangesUpdate?.orbs,
        });
    });
}
