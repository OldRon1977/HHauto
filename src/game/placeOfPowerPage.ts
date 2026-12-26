// placeOfPowerPage.ts -- the elements of the places of power: the list
// (activities.html?tab=pop) and the girl selection of one place.

export function hasPlaceIdLabels(): boolean {
    return $('.HHPopIDs').length > 0;
}

export function findPlaces(): JQuery<HTMLElement> {
    return $('div.pop_list div[pop_id]');
}

/** The text with the current and the needed power. */
export function readPowerNeededText(): string {
    return (<HTMLElement>document.getElementsByClassName("acting-power-text")[0]).innerText;
}

export interface SelectableGirl {
    id: number;
    power: number;
    click: () => void;
}

/** The girls that can be sent, in the order of the page. */
export function readSelectableGirls(): SelectableGirl[] {
    return Array.from(document.querySelectorAll<HTMLElement>('[girl]'), (girl) => ({
        id: parseInt((girl.attributes as any)["girl"].value),
        power: parseInt((girl.attributes as any)["skill"].value),
        click: () => girl.click(),
    }));
}
