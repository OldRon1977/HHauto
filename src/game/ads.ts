// ads.ts -- the ads the game shows: the reward ads of the home page, the
// button that confirms their reward, and the popups for other games.

// Known by the call and not by a class or the translated text, so it holds
// across layouts and languages. The confirm button has no such call.
const REWARD_AD_BUTTON = 'button[onclick*="redirectToCrosspromo"]';
const CONFIRM_BUTTON = "button[confirm_blue_button]";
const HOME_AD_CROSS = "#ad_home close";

/** Whether neither the element nor a parent is hidden by a style. Unlike jQuery's :visible it does not ask for a size. */
function isShown(element: HTMLElement): boolean {
    for (let node: HTMLElement | null = element; node; node = node.parentElement) {
        const style = window.getComputedStyle(node);
        if (style.display === "none" || style.visibility === "hidden") return false;
    }
    return true;
}

function findShown(selector: string): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(isShown);
}

/**
 * The "Try it now" buttons the player can see. The game keeps its sliding
 * popups (#crosspromo_show_ad and others) in the page and only hides them, so
 * a closed one still has such a button, often before the visible ones. A click
 * on it claims no reward and brings up no confirm button.
 */
export function findRewardAdButtons(): HTMLElement[] {
    return findShown(REWARD_AD_BUTTON);
}

/** The number of an ad and the host it leads to, for the log. */
export function readRewardAdName(button: HTMLElement): string {
    const call = button.getAttribute("onclick")?.match(/redirectToCrosspromo\((\d+),\s*'([^']*)'/);
    if (!call) return "?";
    const [, id, address] = call;
    try {
        return `${id} -> ${new URL(address).host}`;
    } catch {
        return id;
    }
}

/**
 * The visible OK button that confirms a reward, or null. The game uses the same
 * button in many dialogs, and keeps hidden templates of it in the page.
 */
export function findRewardConfirmButton(): HTMLElement | null {
    return findShown(CONFIRM_BUTTON)[0] ?? null;
}

export function isHomeAdOpen(): boolean {
    return $(HOME_AD_CROSS).is(":visible");
}

export function closeHomeAd(): void {
    $(HOME_AD_CROSS).trigger("click");
}

/** Hides the links to two of the other games and the starter offer. */
export function hideOffers(): void {
    $(".redirect.gay, .redirect.comix, #starter_offer, #starter_offer_background").hide();
}

/** Whether the page has one of the sliding popups for another game, open or not. */
export function hasCrossPromoPopup(): boolean {
    return $("#sliding-popups #crosspromo_show_ad, #sliding-popups #crosspromo_show_localreward").length > 0;
}
