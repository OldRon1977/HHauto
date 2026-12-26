// pachinkoPage.ts -- the elements of the pachinko page (pachinko.html): the
// tiles that choose a pachinko, and the playing zone that shows the chosen one.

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
