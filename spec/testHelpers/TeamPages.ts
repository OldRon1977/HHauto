// TeamPages.ts -- the edit-team page and the team list, drawn as far as the
// script reads them, and run through the page handler.

import type { AutoLoopContext } from "../../src/core/scheduler/AutoLoopContext";
import { MockHelper } from "./MockHelpers";

const game = unsafeWindow as unknown as Record<string, unknown>;

let handlePageSpecific: (context: AutoLoopContext) => Promise<void>;

/** The script as after a page load. */
export function loadTeamScript(): void {
    jest.resetModules();
    ({ handlePageSpecific } = require("../../src/Service/AutoLoopPageHandlers") as typeof import("../../src/Service/AutoLoopPageHandlers"));
    // index.ts connects these.
    const { MenuPorts } = require("../../src/Helper/menu/MenuPorts") as typeof import("../../src/Helper/menu/MenuPorts");
    const { getTextForUI } = require("../../src/Helper/LanguageHelper") as typeof import("../../src/Helper/LanguageHelper");
    MenuPorts.getTextForUI = getTextForUI;
    const { setAutoLoopKick } = require("../../src/core/scheduler/autoLoopKick") as typeof import("../../src/core/scheduler/autoLoopKick");
    setAutoLoopKick(jest.fn());
}

export interface TeamPageGirl {
    id: number;
    rarity: string;
    /** The number of grades she can have. */
    grades: number;
    /** The skill points spent on each tier. */
    spent?: number[];
    level?: number;
    /** The number of grades she has. */
    graded?: number;
    /** Further fields of the page's entry. */
    fields?: Record<string, unknown>;
}

const toPageGirl = ({ id, rarity, grades, spent = [], level = 1, graded = 0, fields = {} }: TeamPageGirl) => ({
    id_girl: id, name: `Girl_${id}`, class: 1, element: "fire", figure: 1, armor: [],
    rarity, nb_grades: grades, level, graded,
    skill_tiers_info: Object.fromEntries(spent.map((points, tier) => [tier + 1, { skill_points_used: points }])),
    ...fields,
});

const tick = (currentPage: string) => handlePageSpecific({
    busy: false, lastActionPerformed: "none", currentPower: 0, canCollectCompetitionActive: true,
    eventIDs: [], bossBangEventIDs: [], currentPage,
});

/**
 * The edit-team page with these girls in the hexagons, saved as they are, and
 * the team popup open. `others` are owned, but not in the hexagons.
 */
export function openTeamPopup(girls: TeamPageGirl[], others: TeamPageGirl[] = []): void {
    MockHelper.mockDomain("www.hentaiheroes.com", "edit-team.html", "battle_type=leagues");
    MockHelper.mockPage("edit-team", `<div id="contains_all"><section></section></div><div class="team-hexagon">${
        girls.map(({ id }, position) =>
            `<div class="team-member-container" data-team-member-position="${position}" data-girl-id="${id}"></div>`).join("")
    }</div>`);
    game.availableGirls = [...girls, ...others].map(toPageGirl);
    game.teamGirls = girls.map(({ id }) => ({ id_girl: id }));
    tickEditTeam();
    $("#hhTeamSelectionOpen").trigger("click");
}

export const tickEditTeam = () => { void tick("edit-team"); };

/** The team list with these teams, the first one selected. */
export function showTeamList(teams: TeamPageGirl[][]): void {
    MockHelper.mockDomain("www.hentaiheroes.com", "teams.html", "battle_type=leagues");
    MockHelper.mockPage("teams", `${
        teams.map((_team, index) => `<div class="team-slot-container" data-team-index="${index}"></div>`).join("")
    }<div class="team-right-part-container"></div>`);
    $(".team-slot-container").first().addClass("selected-team");
    game.teams_data = Object.fromEntries(teams.map((girls, index) => [index, {
        girls: girls.map((girl) => {
            const pageGirl = toPageGirl(girl);
            return { id_girl: girl.id, skill_tiers_info: pageGirl.skill_tiers_info, girl: pageGirl };
        }),
    }]));
    void tick("teams");
}

export const tickTeamList = () => tick("teams");

/** The player picks a team; the game marks it. */
export function selectTeam(index: number): void {
    const slots = $(".team-slot-container");
    slots.removeClass("selected-team");
    slots.eq(index).addClass("selected-team").trigger("click");
}
