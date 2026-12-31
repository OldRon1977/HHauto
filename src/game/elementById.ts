// elementById.ts -- finds an element that is not the game's by its id: one the
// script has put on the page itself, or one of another userscript.

export function findById(id: string): JQuery<HTMLElement> {
    return $("#" + id);
}
