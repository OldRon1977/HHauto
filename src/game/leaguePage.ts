// leaguePage.ts -- the elements of the leaderboard page (leagues.html).

/**
 * Link to the team page for the league team.
 *
 * The battle type is not optional: measured, a bare /teams.html
 * redirects straight to home.html and `teams_data` never exists there. The
 * game's own links carry it too (leagues.html links to
 * ?battle_type=leagues, season-arena.html to ?battle_type=seasons). Landing on
 * home instead of the team page also meant the gear optimiser never got to
 * record the team's theme, which it does on that page.
 */
// TODO translate
const CHANGE_TEAM_LINK = '<div class="change_team_container"><a id="change_team" href="/teams.html?battle_type=leagues"'
    + ' class="blue_button_L" anim-step="afterStartButton"><div>Change team</div></a></div>';

export function hasChangeTeamLink(): boolean {
    return $('.change_team_container').length > 0;
}

export function addChangeTeamLink(): void {
    $('.league_buttons_block').append(CHANGE_TEAM_LINK);
}

/** The row the script adds above the list for its buttons; empty when there is none. */
export function findHeaderRow(): JQuery<HTMLElement> {
    return $(".leagues_middle_header_script");
}

/**
 * .league_content is the direct parent of .league_table, so the row ends up
 * right above the opponent list and not inside the scrollable table.
 */
export function addHeaderRow(): void {
    $('#leagues .league_content').prepend('<div class="leagues_middle_header_script"></div>');
}

export function findFightButtons(): JQuery<HTMLElement> {
    return $('a.go_pre_battle.blue_button_L');
}

export function findFightButtonOf(opponentId: number): JQuery<HTMLElement> {
    return $('a[href*="id_opponent=' + opponentId + '"]');
}

export function findOpponentLinks(): JQuery<HTMLElement> {
    return $('a[href*="id_opponent"]');
}

export function hasScoreIconOfScript(button: JQuery<HTMLElement>): boolean {
    return $('.powerLevelScouter', button).length > 0;
}

/** Whether another script has put its rating next to the fight button. */
export function isRatedByAnotherScript(opponentId: number): boolean {
    return $('.matchRating', findFightButtonOf(opponentId).parent()).length > 0;
}

export function findOpponentList(): JQuery<HTMLElement> {
    return $('.league_content .data-list');
}

export function findVisibleRows(list: JQuery<HTMLElement>): HTMLElement[] {
    return $('.data-row.body-row:visible', list).toArray();
}

/** The number an element of the script inside a row holds, 0 without it. */
export function readRowNumber(row: HTMLElement, id: string): number {
    const element = $('#' + id, $(row));
    return element.length === 0 ? 0 : Number(element[0].innerText);
}

export function scrollListToTop(): void {
    $('.league_content .league_table').animate({ scrollTop: 0 });
}

/** The rows of the opponents against whom no fight is open. */
export function findBeatenRows(): HTMLElement[] {
    const board = document.getElementsByClassName("data-list")[0];
    if (!board) return [];
    const rows = Array.from(board.getElementsByClassName("data-row body-row")) as HTMLElement[];
    return rows.filter((row) => {
        if (row.className.includes("player-row")) return false;
        const history = $(row).find('div[column = "match_history_sorting"]')[0];
        // An open fight reads "result ", a fought one has its outcome behind it.
        return !!history && !Array.from(history.children).some((result) => result.className === "result ");
    });
}

/** The column heads the game sorts the list by. */
export function findHeadColumns(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>('.data-column.head-column'));
}
