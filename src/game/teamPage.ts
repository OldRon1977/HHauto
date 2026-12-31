// teamPage.ts -- The game's team pages: the team list (teams.html) and the
// edit-team page.
//
// Reads the girls, hexagons and teams the pages hold, and sends their three
// requests: edit_team, girl_equipment_unequip_all_girls and
// girl_equipment_unequip_all.
//
// Used by: app/teamSelection.ts, mechanics/teamGearGirls.ts,
//   features/team

import { logHHAuto } from '../core/log/log';
import { getHHAjax, sendGameAction } from './ajax';
import { getHHVars } from './gameVars';
import { readTeams } from './pageData';
import { addNutakuSession } from './PageNavigationService';
import type { KKTeamGirl } from './types/KKTeamGirl';

/** The fields of an availableGirls entry that are read. */
export interface AvailableGirl {
    id_girl?: unknown;
    name?: unknown;
    class?: unknown;
    element?: unknown;
    element_data?: { type?: unknown };
    figure?: unknown;
    armor?: unknown;
    level?: unknown;
    graded?: unknown;
    nb_grades?: unknown;
    rarity?: unknown;
    carac1?: unknown; carac2?: unknown; carac3?: unknown;
    caracs?: { carac1?: unknown; carac2?: unknown; carac3?: unknown };
    skill_tiers_info?: unknown;
    zodiac?: unknown;
    hair_color1?: unknown;
    hair_color2?: unknown;
    eye_color1?: unknown;
    eye_color2?: unknown;
    position_img?: unknown;
    blessing_bonuses?: unknown;
    can_be_blessed?: unknown;
    can_be_blessed_pvp4?: unknown;
}

/** An entry as the page holds it: more fields than the ones named above. */
type PageGirl = AvailableGirl & Record<string, unknown>;

/** The girls the edit-team page offers; null when the page has no list. */
export function readAvailableGirls(): PageGirl[] | null {
    const available = getHHVars('availableGirls', false);
    return Array.isArray(available) ? available : null;
}

export function findAvailableGirl(girls: AvailableGirl[], id: number): AvailableGirl | undefined {
    return girls.find(g => Number(g.id_girl) === id);
}

/**
 * Girl ids currently sitting in the edit-team hexagons, by position
 * (index 0 = leader). Same read the game itself does when validating.
 */
export function readEditTeamGirlIds(): number[] {
    const ids: number[] = [];
    $('.team-hexagon .team-member-container[data-girl-id]').each(function () {
        const position = Number($(this).attr('data-team-member-position'));
        const id = Number($(this).attr('data-girl-id'));
        if (!isNaN(position) && !isNaN(id)) ids[position] = id;
    });
    return ids.filter(id => !isNaN(id) && id > 0);
}

/** The girl on position 0; -1 without such a slot, NaN for a slot without a girl. */
export function readFirstTeamGirlId(): number {
    const selectedPosition = $('.team-member-container[data-team-member-position="0"]');

    if (selectedPosition.length > 0) {
        return Number(selectedPosition.attr('data-girl-id'));
    }
    return -1;
}

export function readSelectedGirls(): KKTeamGirl[] {
    const selectedTeam = $('.team-slot-container.selected-team').attr('data-team-index');
    // No team list on the page but girls in the hexagons -> edit-team
    // page. teams_data does not exist there, and teamGirls still holds
    // the team as it was loaded, which goes stale the moment the player
    // assigns a new one. The hexagons are the current selection.
    if (selectedTeam === undefined && readEditTeamGirlIds().length > 0) {
        return readGirlsFromEditTeamHexagons();
    }
    if (isNaN(Number(selectedTeam))) {
        logHHAuto('Error: can\'t get selected team index, cancel action');
        return [];
    }
    const girls = [...readTeams()![selectedTeam!].girls];
    // Not `!= 7`: a team that is not full is readable. Measured on a live
    // account: a three-girl team carries three entries in girls, no
    // nulls, next to its own max_team_size of 7 -- the game states
    // capacity separately from occupancy, and the occupancy is the answer
    // this function owes its callers. An empty team is the only case with
    // nothing to give.
    if (girls.length === 0) {
        logHHAuto('Error: selected team has no girls, cancel action');
        return [];
    }
    logHHAuto('Selected team: ' + selectedTeam + ', Team members to equip: ' + girls.map(girl => girl.girl.name).join(', '));
    return girls;
}

/**
 * Edit-team equivalent of the teams_data girl objects: the shape the
 * scroll calculation needs ({ id_girl, skill_tiers_info, girl }).
 */
function readGirlsFromEditTeamHexagons(): KKTeamGirl[] {
    const ids = readEditTeamGirlIds();
    const available = readAvailableGirls();
    if (!available || available.length === 0) {
        logHHAuto('Error: availableGirls not found on the edit team page, cancel action');
        return [];
    }
    const girls = ids.map(id => {
        const g = findAvailableGirl(available, id);
        if (!g) return null;
        return { id_girl: id, skill_tiers_info: g.skill_tiers_info, girl: g } as unknown as KKTeamGirl;
    }).filter((g): g is KKTeamGirl => g !== null);

    // Same point as in readSelectedGirls: a short hexagon list is a team
    // that is not full, not a broken read. What does mean a broken read
    // here is an id the hexagons carry that availableGirls does not know,
    // because that girl is dropped by the filter above -- so the two
    // lengths are compared against each other rather than against seven.
    if (girls.length === 0 || girls.length !== ids.length) {
        logHHAuto('Error: can\'t get all team members from the edit team page, cancel action');
        return [];
    }
    logHHAuto('Edit team selection: ' + girls.map(girl => girl.girl.name).join(', '));
    return girls;
}

/** `onPick` runs whenever the player clicks a team of the list. */
export function onTeamPicked(onPick: () => void): void {
    $('.team-slot-container').on('click', onPick);
}

/** Puts an element of the script next to the selected team of the list. */
export function addToTeamPanel(element: JQuery<HTMLElement>): void {
    $('.team-right-part-container').append(element);
}

/** Puts an element of the script on the edit-team page. */
export function addToEditTeamPage(html: string): void {
    $('#contains_all section').append(html);
}

/** Takes the script's scroll hint off the page. */
export function removeScrollHint(): void {
    $('.hhScrollTooltip').remove();
}

/** Girl ids of the saved team, as loaded with the page. */
export function readSavedTeamIds(): number[] {
    const saved = getHHVars('teamGirls', false);
    return Array.isArray(saved) ? saved.map((g: { id_girl?: unknown }) => Number(g?.id_girl)).filter((id: number) => id > 0) : [];
}

/**
 * Save a given team (leader first) with the request the game's Validate
 * button sends (edit_team.js), WITHOUT leaving the page: Validate itself
 * navigates back, which would drop the player out of the workflow before
 * they can hit "Stuff Team". Reports the outcome instead of only logging
 * it: the Team optimization popup shows it next to the team it applied.
 */
export function saveTeam(girlIds: number[], onDone: (ok: boolean, message: string) => void) {
    const ajax = getHHAjax();
    if (!ajax) {
        logHHAuto('Can\'t save team: hh_ajax unavailable. Use the game\'s Validate button.');
        onDone(false, 'hh_ajax unavailable');
        return;
    }
    const params: Record<string, unknown> = {
        class: 'Hero',
        action: 'edit_team',
        girls: girlIds.map(String),
        battle_type: getHHVars('battle_type', false) || 'leagues',
    };
    const teamId = Number(getHHVars('teamId', false));
    if (!isNaN(teamId) && teamId !== 0) params.id_team = teamId;

    logHHAuto('Saving team in place: ' + girlIds.join(', '));
    ajax(params, (data: { success?: unknown; error?: unknown; message?: unknown } | null | undefined) => {
        if (data && data.success === false) {
            logHHAuto('Team save rejected by the game: ' + JSON.stringify(data));
            onDone(false, String(data.error ?? data.message ?? JSON.stringify(data)));
        } else {
            logHHAuto('Team saved. Staying on the edit page -- "3 Stuff Team" is ready.');
            onDone(true, '');
        }
    });
}

/**
 * Takes the gear off every girl, and then off `girlId`. Both requests are sent
 * from that girl's address; the page's own address is back at the end. False
 * when the game refuses one of them, see sendGameAction.
 */
export function unequipAllGirls(girlId: number): Promise<boolean> {
    return new Promise((resolve) => {
        const currentPage = window.location.pathname + window.location.search;
        const finish = (isGearOff: boolean) => {
            // change referer
            window.history.replaceState(null, '', addNutakuSession(currentPage) as string);
            resolve(isGearOff);
        };
        // change referer
        window.history.replaceState(null, '', addNutakuSession('/characters/' + girlId) as string);
        sendGameAction({ action: "girl_equipment_unequip_all_girls" }, () => {
            // Measured: the server answers {success:true} and takes the gear off,
            // but keeps serving the old girl data -- armor and caracs of before --
            // through reloads and get_girl, so the next build still ranks the
            // gear. The per-girl unequip of one team girl finds nothing left to
            // take off (unequipped_armor: []) and after it every girl reads fresh.
            // Hence the second call; its girl needs no gear to be removed.
            sendGameAction({ action: "girl_equipment_unequip_all", id_girl: girlId }, () => finish(true), () => finish(false));
        }, () => finish(false));
    });
}
