// gameMenu.ts -- the game's own menu, which unfolds over the page.

/** Only while the game has set it to "block" on the element itself. */
export function isGameMenuOpen(): boolean {
    return $("#contains_all>nav>[rel=content]").get(0)?.style.display === "block";
}
