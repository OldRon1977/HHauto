// homePage.ts -- the elements of the home page (home.html).

/** The label of the tile that leads to an activity, by the tile's rel attribute. Empty while the game shows no such tile. */
export function findTileLabel(tile: string): JQuery<HTMLElement> {
    return $('#homepage a[rel="' + tile + '"] .notif-position > span');
}
