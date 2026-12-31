// labyrinthEntrancePage.ts -- the elements of the two pages before a labyrinth
// begins: the choice of the difficulty (labyrinth-entrance.html) and of the
// squad (labyrinth-pool-select.html).

export type LabyrinthDifficulty = "easy" | "normal" | "hard";

/** The difficulties the player may choose. */
export function findOpenDifficulties(): JQuery<HTMLElement> {
    return $('.difficulty-button:not([disabled])');
}

export function findOpenDifficulty(difficulty: LabyrinthDifficulty | undefined): JQuery<HTMLElement> {
    return $(`.difficulty-button.difficulty-${difficulty}:not([disabled])`);
}

export function findDifficultyConfirmButton(): JQuery<HTMLElement> {
    return $('#labyrinth_confirm_difficulty button.blue_button_L');
}

export function findSquadAutoFillButton(): JQuery<HTMLElement> {
    return $('button.blue_button_L[rel="labyrinth_auto_assign"]');
}

export function findSquadConfirmButton(): JQuery<HTMLElement> {
    return $('button.blue_button_L[rel="labyrinth_team_confirmation"]');
}
