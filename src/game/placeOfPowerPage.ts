// placeOfPowerPage.ts -- the elements of the places of power: the list
// (activities.html?tab=pop) and the page of one place with its girl selection.

export function hasPlaceIdLabels(): boolean {
    return $('.HHPopIDs').length > 0;
}

export function findPlaces(): JQuery<HTMLElement> {
    return $('div.pop_list div[pop_id]');
}

/** The ids of all places of the list, in the order of the page. */
export function readPlaceIds(): string[] {
    return findPlaces().toArray().map((place) => $(place).attr('pop_id') ?? '');
}

/** The buttons of the list that claim a reward. */
export function findClaimButtons(): JQuery<HTMLElement> {
    return $("button[rel='pop_thumb_claim'].purple_button_L:visible");
}

export function readPlacesWithStatus(status: "pending_reward" | "can_start"): string[] {
    return $(`div.pop_thumb[status='${status}']`).toArray().map((place) => $(place).attr('pop_id') || '');
}

export interface RunningPlace {
    id: string | undefined;
    remainingText: string;
}

/** The places that show how long they still take. */
export function readRunningPlaces(): RunningPlace[] {
    return $('#pop_info .pop_thumb .pop_thumb_remaining > span').toArray().map((span) => ({
        id: $(span).parents('.pop_thumb_expanded').attr('pop_id'),
        remainingText: $(span).text(),
    }));
}

/** The claim button on the page of one place, unless it is hidden. */
export function findRewardButton(): JQuery<HTMLElement> {
    return $("button[rel='pop_claim']:not([style*='display:none']):not([style*='display: none'])");
}

export function hasNoGirlsMessage(): boolean {
    return $("div.pop_right_part div.no_girls_message").length > 0;
}

export function hasPowerText(): boolean {
    return document.getElementsByClassName("acting-power-text").length > 0;
}

/** The text with the current and the needed power. */
export function readPowerNeededText(): string {
    return (<HTMLElement>document.getElementsByClassName("acting-power-text")[0]).innerText;
}

/** The text of every power element, for the debug log. */
export function readAllPowerText(): string {
    return $('.acting-power-text').text();
}

/** How long the place would take, undefined when the page does not say it. */
export function readRemainingText(): string | undefined {
    const remaining = document.getElementsByClassName("pop_remaining");
    if (remaining.length === 0 || remaining[0].children.length === 0) return undefined;
    return (<HTMLElement>remaining[0].children[0]).innerText;
}

export function findUnselectedGirls(): JQuery<HTMLElement> {
    return $("div.grid_view div.not_selected");
}

/** The button that has the game choose the girls, when it can be clicked. */
export function findAssignButton(): JQuery<HTMLElement> {
    return $("button.blue_button_L[rel='pop_auto_assign']:not([disabled])");
}

/** The start button, when it can be clicked. */
export function findStartButton(): JQuery<HTMLElement> {
    return $("button.blue_button_L[rel='pop_action']:not([disabled])");
}

/** Girls are selected and the start button is disabled all the same. */
export function isStartBlocked(): boolean {
    return $("button.blue_button_L[rel='pop_action'][disabled]").length > 0
        && $("div.grid_view div.pop_selected").length > 0;
}

/** The named attributes of a girl of the page. */
type PopAttributes = NamedNodeMap & Record<"girl" | "skill", Attr>;

export interface SelectableGirl {
    id: number;
    power: number;
    click: () => void;
}

/** The girls that can be sent, in the order of the page. */
export function readSelectableGirls(): SelectableGirl[] {
    return Array.from(document.querySelectorAll<HTMLElement>('[girl]'), (girl) => ({
        id: parseInt((girl.attributes as PopAttributes)["girl"].value),
        power: parseInt((girl.attributes as PopAttributes)["skill"].value),
        click: () => girl.click(),
    }));
}
