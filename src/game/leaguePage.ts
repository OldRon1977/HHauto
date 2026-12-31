// leaguePage.ts -- the elements of the leaderboard page (leagues.html), its
// data, its address and the fight request.

import { sendGameAction } from "./ajax";
import { ConfigHelper } from "./ConfigHelper";
import { getHHVars } from "./gameVars";
import { addNutakuSession } from "./PageNavigationService";
import { convertTimeToInt } from "./timerText";
import type { KKLeagueOpponent } from "./types/KKLeagueOpponent";
import { queryStringGetParam } from "./UrlHelper";

const LEAGUE_ROWS = '.data-list .data-row.body-row';

/** Seconds until the league ends, -1 when the page does not say. */
export function readSecondsToLeagueEnd(): number {
    const text = $('#leagues .league_end_in .timer span[rel="expires"]').text();
    return text.length > 0 ? Number(convertTimeToInt(text)) : -1;
}

export function findRewardClaimButton(): JQuery<HTMLElement> {
    return $('#leagues .forced_info button[rel="claim"]');
}

export function hasForcedInfo(): boolean {
    return $('#leagues .forced_info').length > 0;
}

/** The players of the list, the hero included. */
export function countLeagueRows(): number {
    return $(LEAGUE_ROWS).length;
}

export function countRowLinks(): number {
    return $(LEAGUE_ROWS + ' a').length;
}

/** The rows with a link to a fight: the id the link names and the name. */
export function readOpponentRows(): { opponentId: string, nickname: string }[] {
    return $(LEAGUE_ROWS).toArray().flatMap((row) => {
        const link = $('a', $(row));
        if (link.length === 0) return [];
        const search = new URL(link.attr("href") as string, window.location.origin).search;
        return [{
            opponentId: queryStringGetParam(search, 'id_opponent') as string,
            nickname: $('.nickname', $(row)).text(),
        }];
    });
}

export function readOwnPlace(): number {
    return Number($(LEAGUE_ROWS + '.player-row .data-column[column="place"]').text());
}

function readPoints(column: JQuery<HTMLElement>): number {
    return Number(column.text().replace(/\D/g, ''));
}

export function readOwnPoints(): number {
    return readPoints($(LEAGUE_ROWS + '.player-row .data-column[column="player_league_points"]'));
}

/** The league points on a place, 0 when nobody is there. */
export function readPointsAtPlace(place: number): number {
    const cell = $(LEAGUE_ROWS + " .data-column[column='place']").filter(function () {
        return Number($(this).text().trim()) === place;
    });
    return cell.length > 0 ? readPoints($(".data-column[column='player_league_points']", cell.parent())) : 0;
}

/** How many leagues there are. */
export function countLeagues(): number {
    return $("div.tier_icons img").length;
}

export function isNarrowScreen(): boolean {
    return screen.width < 1026;
}

/** What the page's data says about the players of the league. */
export function readPageOpponents(): KKLeagueOpponent[] | undefined {
    return (getHHVars("opponents_list") ?? undefined) as KKLeagueOpponent[] | undefined;
}

/** Gives the address of the page before a fight, as if the fight was started from there. */
export function showPreBattleAddress(opponentId: number | string): void {
    const address = ConfigHelper.getHHScriptVars("pagesURLLeaguPreBattle") + '?id_opponent=' + opponentId;
    window.history.replaceState(null, '', addNutakuSession(address) as string);
}

export function showLeaderboardAddress(): void {
    window.history.replaceState(null, '', addNutakuSession(ConfigHelper.getHHScriptVars("pagesURLLeaderboard")) as string);
}

/** Fights the opponent several times in one request. One of the two callbacks runs. */
export function sendFights(opponentId: number | string, count: number,
    onDone: (data: { hero_changes: Record<string, unknown> }) => void, onRefused: () => void): void {
    const params = addNutakuSession({
        action: "do_battles_leagues",
        id_opponent: opponentId,
        number_of_battles: count,
    });
    sendGameAction(params, onDone, onRefused);
}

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

/** Puts an element to the left of "Change team", in the row below the list. */
export function addBeforeChangeTeam(html: string): void {
    $('.change_team_container').first().before(html);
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
