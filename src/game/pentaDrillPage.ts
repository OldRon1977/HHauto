// pentaDrillPage.ts -- the elements and data of the penta drill pages: rewards
// (penta-drill.html), arena, pre-battle and the edit page of the teams.

import { sendGameAction } from "./ajax";
import { ConfigHelper } from "./ConfigHelper";
import { addNutakuSession } from "./PageNavigationService";
import { readDeclaredArray } from "./inlineScript";
import { readPentaDrillArenaTeams, readPentaDrillData } from "./pageData";
import type { KKPentaDrillCandidate, KKPentaDrillTeam } from "./types/KKPentaDrillTeam";

/** Where the game says whether the pass is owned. */
export const PENTA_DRILL_PASS = {
    globals: ['penta_drill_data.progression.has_pass'],
    purchase: '#get_penta_pass_btn',
} as const;

/** The slots of the halves still to claim, inside one tier. */
export const PENTA_DRILL_HALVES = {
    free: ".free_reward.reward_is_claimable .slot",
    paid: ".pass_reward.reward_is_claimable .slot",
} as const;

/** Seconds until the end of the event, undefined when the page does not say. */
export function readSecondsToEnd(): number | undefined {
    return readPentaDrillData()?.cycle_data?.seconds_until_event_end;
}

/** The card of an opponent in the arena. */
export function findOpponentCard(id: number | string): JQuery<HTMLElement> {
    return $('.opponent-info-container .change-team-container a[href*=' + id + ']').parent().parent();
}

export function findOpponentLink(id: number | string): JQuery<HTMLElement> {
    return $('.opponent-info-container a[href*=' + id + ']');
}

/** The mark the script puts on the opponent it chooses. */
export function findChosenMark(): JQuery<HTMLElement> {
    return $("img#powerLevelScouterChosen");
}

export function findFightButton(): JQuery<HTMLElement> {
    return $('#perform_opponent:not([disabled])');
}

/** The tiers the recap looks at for open rewards. */
export function findOpenTiers(): HTMLElement[] {
    return $('.rewards_pair').toArray();
}

export function findTiersToClaim(): HTMLElement[] {
    return $(".rewards_container_penta_drill .rewards_pair:has(.btn_claim)").toArray();
}

export function findTierClaimButton(tier: HTMLElement): HTMLElement {
    return $("button[rel='claim']", tier)[0];
}

export function findClaimAllButtons(): JQuery<HTMLElement> {
    return $(ConfigHelper.getHHScriptVars("selectorClaimAllRewards"));
}

/** Where the recap goes. */
export function findOverviewSlot(): JQuery<HTMLElement> {
    return $('#rewards_tab_container .pd-controls');
}

/** The player's own "Change team"; the previews of the opponents have the same id. */
export function findChangeTeamButton(): HTMLElement | undefined {
    return $('.player-info-container a#change_team').get(0);
}

/** One of the five teams. */
export interface PentaDrillTeam {
    id: number;
    slot: number;
    /** By place; the order is the team's. */
    girls: number[];
}

/** A girl as the edit page lists her. */
export interface PentaDrillCandidate {
    id: number;
    name: string;
    rarity: string;
    element: string;
    level: number;
    xp: number;
    awakeningLevel: number;
}

/** Undefined when a team is missing or has an empty place: such teams are not saved. */
function toTeams(teams: readonly KKPentaDrillTeam[] | null | undefined): PentaDrillTeam[] | undefined {
    if (!Array.isArray(teams) || teams.length === 0) return undefined;
    const read = teams.map(({ id_team, slot_index, girls_ids }) => ({
        id: Number(id_team), slot: Number(slot_index), girls: Object.values(girls_ids ?? []).map(Number),
    }));
    const isWhole = read.every(({ id, slot, girls }) => id > 0 && slot > 0 && girls.length > 0 && girls.every((girl) => girl > 0));
    return isWhole ? read : undefined;
}

export function readArenaTeams(): PentaDrillTeam[] | undefined {
    return toTeams(readPentaDrillArenaTeams());
}

const EDIT_PAGE_TIMEOUT_MS = 30_000;

/**
 * The teams and every girl of the player, those in the teams too, from the edit
 * page; undefined when it cannot be read. The page is fetched, never opened: it
 * draws a card with pictures for every girl, and with 1800 girls the browser
 * stood still for up to 10 seconds (measured without the script). Its text
 * comes in half a second.
 */
export async function fetchEditPage(): Promise<{ teams: PentaDrillTeam[]; girls: PentaDrillCandidate[] } | undefined> {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), EDIT_PAGE_TIMEOUT_MS);
    try {
        const address = `${ConfigHelper.getHHScriptVars("pagesURLEditPentaDrillTeam")}?team_slot=1`;
        const response = await fetch(addNutakuSession(address) as string, { credentials: "same-origin", signal: abort.signal });
        const html = response.ok ? await response.text() : "";
        const teams = toTeams(readDeclaredArray(html, "all_teams") as KKPentaDrillTeam[] | null);
        const girls = readDeclaredArray(html, "availableGirls") as KKPentaDrillCandidate[] | null;
        return teams && girls && girls.length > 0 ? { teams, girls: girls.map(toCandidate) } : undefined;
    } catch {
        return undefined;
    } finally {
        clearTimeout(timeout);
    }
}

function toCandidate(girl: KKPentaDrillCandidate): PentaDrillCandidate {
    return {
        id: Number(girl.id_girl),
        name: String(girl.name),
        rarity: String(girl.rarity),
        element: String(girl.element),
        level: Number(girl.level),
        xp: Number(girl.xp),
        awakeningLevel: Number(girl.awakening_level),
    };
}

/** The request of the edit page's own button. */
export function saveTeams(teams: readonly PentaDrillTeam[], onSaved: () => void, onRefused: () => void): void {
    sendGameAction({
        action: "edit_multiple_teams",
        teams_list: Object.fromEntries(teams.map(({ id, girls }) => [id, girls])),
        team_slots: Object.fromEntries(teams.map(({ id, slot }) => [id, slot])),
        battle_type: "penta_drill",
        id_team: teams[0].id,
    }, onSaved, onRefused);
}
