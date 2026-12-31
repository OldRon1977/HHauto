// labyrinthTeamPage.ts -- the elements of the labyrinth team editor
// (edit-labyrinth-team.html), the answer to saving the team, and the
// pre-battle page (labyrinth-pre-battle.html?id_opponent=...), which shows the
// same team.

import { safeJsonParse } from "../core/json";
import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "./ConfigHelper";
import { queryStringGetParam } from "./UrlHelper";

/** What the tooltip of a harem girl says, as far as the script reads it. */
interface GirlTooltipData {
    class: number;
}

const HAREM_GIRLS = '.harem-panel-girls .harem-girl-container';
const TEAM_PLACES = '.player-panel .team-hexagon .team-member-container';

function readTooltipData(girl: HTMLElement): GirlTooltipData | null {
    const tooltipData = $('.girl_img', $(girl)).attr(<string>ConfigHelper.getHHScriptVars('girlToolTipData')) || '';
    if (tooltipData === '') {
        logHHAuto('ERROR, no girl information found');
        return null;
    }
    const data = safeJsonParse<GirlTooltipData | null>(tooltipData, null);
    if (data === null) logHHAuto('ERROR, failed to parse girl information');
    return data;
}

/** The first `numberOfGirls` girls of this class in the harem with more than half of their health. */
export function findHealthyHaremGirls(girlClass: number, numberOfGirls: number): JQuery<HTMLElement>[] {
    const found: JQuery<HTMLElement>[] = [];
    const girls = $(HAREM_GIRLS);
    for (let i = 0; i < girls.length && found.length < numberOfGirls; i++) {
        const data = readTooltipData(girls[i]);
        if (data === null) continue;
        const remainingEgo = Number($('.ego-bar-container span', $(girls[i])).text().replace('%', ''));
        if (data.class === girlClass && remainingEgo > 50) found.push($(girls[i]));
    }
    return found;
}

export function countHaremGirls(): number {
    return $(HAREM_GIRLS).length;
}

/** The harem girls marked as being in the team. */
export function countSelectedHaremGirls(): number {
    return $(`${HAREM_GIRLS}.selected`).length;
}

/** The places of the team that hold a girl; also on the pre-battle page. */
export function countTeamGirls(): number {
    return $(`${TEAM_PLACES}[data-girl-id]`).length;
}

/** The fight button of the pre-battle page. */
export function findFightButton(): JQuery<HTMLElement> {
    return $('#pre-battle .buttons-container .blue_button_L');
}

/** The opponent of the pre-battle page. */
export function readOpponentId(): string | null {
    return queryStringGetParam(window.location.search, 'id_opponent');
}

export function findTeamPlace(position: number): JQuery<HTMLElement> {
    return $(`.team-hexagon .team-member-container.selectable[data-team-member-position="${position}"]`);
}

/** "pos:id" for every place of the team, for the log. */
export function describeTeamPlaces(): string {
    return $(TEAM_PLACES).map((_i, el) =>
        `${$(el).attr('data-team-member-position')}:${$(el).attr('data-girl-id') ?? '-'}`).get().join(',');
}

export function findClearTeamButton(): JQuery<HTMLElement> {
    return $('#clear-team:enabled');
}

export function findAutoFillButton(): JQuery<HTMLElement> {
    return $('#auto-fill-team:enabled');
}

export function findValidateButton(): JQuery<HTMLElement> {
    return $('#validate-team');
}

/** The panel the script adds its team tools to. */
export function findTeamPanel(): JQuery<HTMLElement> {
    return $('#edit-team-page .boss-bang-panel');
}

/** Calls back with the game's answer to every save of the team (action=edit_team). */
export function onTeamSaveAnswer(callback: (status: number | undefined, body: unknown) => void): void {
    $(document).on('ajaxComplete', (_event: unknown, xhr: JQuery.jqXHR, settings: JQuery.AjaxSettings) => {
        if (String(settings?.data ?? '').indexOf('action=edit_team') < 0) return;
        callback(xhr?.status, xhr?.responseJSON ?? xhr?.responseText);
    });
}
