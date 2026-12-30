// championPage.ts -- the battle page of a champion (/champions/3) and of the
// club champion (club-champion.html). Both pages are built alike.

import { safeJsonParse } from "../core/json";
import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "./ajax";
import { ConfigHelper } from "./ConfigHelper";
import { getHHVars } from "./gameVars";
import { getPage } from "./PageHelper";
import type { KKHero } from "./types/KKHero";

/** A girl of the team; only the fields the script reads. */
export interface ChampionGirl {
    id_girl: string;
    /** The number of her pose. */
    figure: number;
    damage: number;
}

const GIRL = ".girl-box__draggable";
const GIRL_SELECTION = ".champions-middle__girl-selection.champions-animation";
const FOOTER_BUTTON = ".champions-bottom__footer button";
const CHANGE_DRAFT = `${FOOTER_BUTTON}.champions-bottom__draft-team`;
const NEW_DRAFT = `${FOOTER_BUTTON}.champions-bottom__make-draft`;
const CONFIRM_DRAFT = `${FOOTER_BUTTON}.champions-bottom__confirm-team`;

export function readChampionId(): number {
    return Number(getHHVars("championData.champion.id"));
}

/** Uses a ticket. Missing while the girls or the champion rest. */
export function findFightButton(): JQuery<HTMLElement> {
    return $("button[rel=perform].blue_button_L");
}

/** The tickets left. */
export function readTickets(): number {
    return Number($("div.input-field > span")[1].innerText.split(" / ")[1]);
}

/** Shown while the girls rest. */
export function hasRestNotice(): boolean {
    return $(".champions-bottom__rest").length > 0;
}

/** The countdown of that rest, as the page writes it; "" without one. */
export function readRestTimeLeft(): string {
    return $(".champions-bottom__rest .timer span[rel=expires]").text();
}

/** Whether a fight against the club champion is running. */
export function isFightActive(): boolean {
    return Boolean(getHHVars("championData.fight.active"));
}

export interface FightParticipant {
    id_member: number | string;
    challenge_count: number;
}

/** The club members in the fight against the club champion. */
export function readFightParticipants(): FightParticipant[] {
    return (getHHVars("championData.fight.participants") || {}) as FightParticipant[];
}

/** What is done of the current stage, as the page writes it: "0", "1,123,123". */
export function readImpression(): string {
    // champion-healing-tooltip='{"amount":"1,123,123","impression_info":"9,123,123/99,999,999"}'
    const tooltip = $(".stage-progress-bar-wrapper[champion-healing-tooltip]").attr("champion-healing-tooltip");
    const { impression_info } = safeJsonParse<{ impression_info?: string }>(tooltip, {});
    return (impression_info || "").split("/")[0] || "0";
}

/** The team as the page was loaded with it: drafts made since are not in it. */
export function readLoadedTeam(): ChampionGirl[] {
    return getHHVars("championData.team") as ChampionGirl[];
}

export function readLoadedFreeDrafts(): number {
    return Number(getHHVars("championData.freeDrafts"));
}

export function readHeroDamage(): number {
    return Number(getHHVars("championData.hero_damage"));
}

/** The five poses the champion asks for, in the order of the fight; from the pictures when the data has none. */
export function readRequiredPoses(): (number | string)[] {
    return getHHVars("championData.champion.poses") as (number | string)[] | null
        || $(".champions-over__champion-info.champions-animation .champion-pose").toArray().map((picture) => {
            const source = $(picture).attr("src") || "";
            return source.substring(source.lastIndexOf("/") + 1).replace(/\D/g, "");
        });
}

export function readBattlePath(): string {
    return window.location.pathname;
}

/** Where the script puts its buttons and its progress popup. */
export function findTopBar(): JQuery<HTMLElement> {
    return $(".champions-top__inner-wrapper");
}

/** One box per girl of the team, in the order of the team. */
export function findGirlBoxes(): JQuery<HTMLElement> {
    return $(`${GIRL_SELECTION} .girl-selection__girl-box`);
}

/** The girl in a box: what is clicked, and what carries her id. */
export function findGirlInBox(box: HTMLElement): JQuery<HTMLElement> {
    return $(GIRL, box);
}

export function findSelectedGirls(): JQuery<HTMLElement> {
    return $(`${GIRL_SELECTION} .girl-selection__girl-box ${GIRL}.selected`);
}

export function findGirls(): JQuery<HTMLElement> {
    return $(GIRL);
}

export function findGirl(girlId: string): JQuery<HTMLElement> {
    return $(`${GIRL}[id_girl="${girlId}"]`);
}

export function readGirlId(girl: JQuery<HTMLElement>): string | undefined {
    return girl.attr("id_girl");
}

/** Opens the drafting. */
export function findChangeDraftButton(): JQuery<HTMLElement> {
    return $(CHANGE_DRAFT);
}

/** Exchanges the girls who are not selected. */
export function findNewDraftButton(): JQuery<HTMLElement> {
    return $(NEW_DRAFT);
}

export function findConfirmDraftButton(): JQuery<HTMLElement> {
    return $(CONFIRM_DRAFT);
}

/** Calls back on every click on one of the three draft buttons, also on one the page adds later. */
export function onDraftButtonClick(callback: () => void): void {
    $(document).on("click", [CHANGE_DRAFT, NEW_DRAFT, CONFIRM_DRAFT].join(", "), callback);
}

/** Calls back with the team and the free drafts left, whoever asked for the draft. */
export function onTeamDrafted(callback: (team: ChampionGirl[], freeDrafts: number) => void): void {
    interface DraftAnswer { teamArray: ChampionGirl[]; freeDrafts: number }
    $(document).on("ajaxComplete", (_event: unknown, request: { responseJSON: DraftAnswer }, settings: { data: string }) => {
        if (settings.data.match(/action=champion_team_draft/) === null) return;
        callback(request.responseJSON.teamArray, request.responseJSON.freeDrafts);
    });
}

/**
 * Buys one ticket with quest energy, on any page, and tells the hero what it
 * cost. Never calls back when the game refuses.
 */
export function buyTicketWithEnergy(hero: KKHero, onBought: () => void): void {
    const params = { action: "champion_buy_ticket", currency: "energy_quest", amount: "1" };
    getHHAjax()!(params, (answer: { hero_changes: Record<string, unknown> }) => {
        hero.updates(answer.hero_changes);
        onBought();
    });
}

/**
 * Asks the game to put the team in this order. False on the error callback.
 * The game calls neither callback when it refuses (see callGame in ajax.ts);
 * the promise then stays open.
 */
export function sendTeamOrder(girlIds: string[]): Promise<boolean> {
    const isClub = getPage() === ConfigHelper.getHHScriptVars("pagesIDClubChampion");
    const params = {
        action: "champion_team_reorder",
        team_order: girlIds,
        id_champion: readChampionId(),
        champion_type: isClub ? "club_champion" : "champion",
    };
    return new Promise((resolve) => {
        getHHAjax()!(params, (answer: { success?: boolean }) => {
            if (answer.success === false) logHHAuto('Error occured during champion team reorder', answer);
            resolve(true);
        }, (error: unknown) => {
            logHHAuto('Error occured during champion team reorder', error);
            resolve(false);
        });
    });
}
