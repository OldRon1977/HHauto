// The league page with opponents whose fights can be worked out by hand. The
// fighters are those of SeasonArena.ts: the ego decides. Without elements on
// either side the league adds no bonus, so the chances are the same; what a
// fight is worth in league points:
//   GREEN   won with full ego: 15 + 10                             25
//   ORANGE  60 % won: 25; 40 % lost with 1000 of 1500 ego gone:
//           3 + 7 (6.7 rounded up)                 0.6 * 25 + 0.4 * 10 = 19
//   RED     lost with 1 or 2 of 100 thousandths gone: 3 + 1        4
import { MockHelper } from "./MockHelpers";
import { fighter } from "./SeasonArena";

const pageData = unsafeWindow as unknown as Record<string, unknown>;

export const HERO_ID = 1;
/** One of the three fights against an opponent that has been fought. */
export const FOUGHT = { won: true };

export interface LeagueOpponent {
    ego: number;
    /** The three fights, null for one that is still open. */
    fights?: (typeof FOUGHT | null)[];
    /** Whether the page's data about the opponent is broken. */
    isBroken?: boolean;
    /** What another script has put next to the fight button. */
    extra?: string;
}

const OPEN = [null, null, null];

// The game writes an open fight as class="result " and a fought one with its outcome behind it.
const matchColumn = (fights: (typeof FOUGHT | null)[]) =>
    `<div class="data-column" column="match_history_sorting">${
        fights.map(fight => `<div class="result ${fight ? "won" : ""}"></div>`).join("")}</div>`;

const opponentRow = (id: number, { fights = OPEN, extra = "" }: LeagueOpponent) => `
    <div class="data-row body-row" id="row-${id}">
        <div class="data-column" column="nickname"><span class="nickname">Player_${id}</span></div>
        ${matchColumn(fights)}
        <div class="data-column" column="can_fight">${fights.includes(null)
            ? `<a class="go_pre_battle blue_button_L" href="/leagues-pre-battle.html?id_opponent=${id}">Go!</a>` : ""}${extra}</div>
    </div>`;

/** The league page with the opponents 1000, 1001, ... below the hero's own row. */
export function showLeague(opponents: LeagueOpponent[], { header = "" } = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "leagues.html");
    MockHelper.mockPage("leaderboard", `<div id="leagues">
        <div class="league_end_in"><div class="timer"><span rel="expires">2d 3h</span></div></div>
        <div class="league_content">${header}
            <div class="league_buttons"><div class="league_buttons_block"></div></div>
            <div class="league_table"><div class="data-list">
                <div class="data-row head-row"><div class="data-column head-column" column="power">Power</div></div>
                <div class="data-row body-row player-row" id="row-${HERO_ID}">${matchColumn([])}</div>
                ${opponents.map((opponent, i) => opponentRow(1000 + i, opponent)).join("")}
            </div></div>
        </div></div>`);
    pageData.opponents_list = [
        { player: { ...fighter(10, 1000, 0.45), id_fighter: HERO_ID }, nickname: "Player_1", power: 5, match_history: {} },
        ...opponents.map(({ ego, fights = OPEN, isBroken }, i) => ({
            player: {
                ...fighter(ego, 5000, 0),
                ...(isBroken && { team: { theme_elements: [], synergies: [], girls: [] } }),
                id_fighter: 1000 + i,
            },
            nickname: `Player_${1000 + i}`,
            power: 100 + i,
            match_history: { [1000 + i]: fights },
            // The number the page sorts by, not the history.
            match_history_sorting: 3,
        })),
    ];
}

export function leaveLeague(): void {
    delete pageData.opponents_list;
    document.body.innerHTML = "";
}
