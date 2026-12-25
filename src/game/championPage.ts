// championPage.ts -- the team on the battle page of a champion (/champions/3)
// and of the club champion (club-champion.html). Both pages are built alike.

import { logHHAuto } from "../core/log/log";
import { getHHAjax } from "./ajax";
import { ConfigHelper } from "./ConfigHelper";
import { getHHVars } from "./gameVars";
import { getPage } from "./PageHelper";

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

/** The team as the page was loaded with it: drafts made since are not in it. */
export function readLoadedTeam(): ChampionGirl[] {
    return getHHVars("championData.team");
}

export function readLoadedFreeDrafts(): number {
    return Number(getHHVars("championData.freeDrafts"));
}

export function readHeroDamage(): number {
    return Number(getHHVars("championData.hero_damage"));
}

/** The five poses the champion asks for, in the order of the fight; from the pictures when the data has none. */
export function readRequiredPoses(): (number | string)[] {
    return getHHVars("championData.champion.poses")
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
 * Asks the game to put the team in this order. False on the error callback.
 * The game calls neither callback when it refuses (see callGame in ajax.ts);
 * the promise then stays open.
 */
export function sendTeamOrder(girlIds: string[]): Promise<boolean> {
    const isClub = getPage() === ConfigHelper.getHHScriptVars("pagesIDClubChampion");
    const params = {
        action: "champion_team_reorder",
        team_order: girlIds,
        id_champion: Number(getHHVars("championData.champion.id")),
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
