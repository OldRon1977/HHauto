// The season arena with opponents whose chance to win can be worked out by hand.
import { MockHelper } from "./MockHelpers";

const pageData = unsafeWindow as unknown as Record<string, unknown>;

// The hero hits for 1000 and starts; 60 % of the hits are critical and do
// 2000: 0.3 * 100 / (100 + 100) from the harmony, 0.45 from the stone girls.
// Every opponent kills the hero with the first hit. So the ego decides:
//   up to 1000  won for sure       green
//   up to 2000  won by a critical  orange, 60 %
//   above       lost               red
export const GREEN = 100;
export const ORANGE = 1500;
export const RED = 100_000;

export function fighter(ego: number, damage: number, critChance: number) {
    const bonuses = { fire: 0, stone: critChance, sun: 0, water: 0 };
    return {
        damage, remaining_ego: ego, defense: 0, chance: 100,
        team: {
            theme_elements: [],
            synergies: Object.entries(bonuses).map(([type, bonus_multiplier]) => ({ element: { type }, bonus_multiplier })),
            girls: [{ skill_tiers_info: {} }],
        },
    };
}

export interface Opponent {
    ego: number;
    mojo: number;
    /** Affection for the girls. */
    aff?: number;
    /** What the card says about a girl to win, as the game writes it into data-rewards. */
    girlSlot?: string;
    /** What the page's data says about the rewards. */
    rewards?: unknown;
    hasLink?: boolean;
}

const opponentCard = (id: number, { mojo, aff = 0, girlSlot, hasLink = true }: Opponent) => `
    <div class="season_arena_opponent_container" data-opponent="${id}">
        <div class="personal_info"><div class="player-name">Player_${id}</div></div>
        <div class="slot_victory_points"><span class="amount">${mojo}</span></div>
        <div class="slot_season_affection_girl"><span class="amount">${aff}</span></div>
        ${girlSlot === undefined ? "" : `<div class="slot girl_ico" data-rewards='${girlSlot}'></div>`}
        <div class="player-panel-buttons"><div class="opponent_perform_button_container">
            <a class="green_button_L btn_season_perform" ${hasLink ? `href="/season-battle.html?id_opponent=${id}"` : ""}>Fight<span>1</span><i class="energy_kiss_icn kiss_icon_s"></i></a>
        </div></div>
    </div>`;

/** The arena with the opponents 1000, 1001 and 1002. */
export function showArena(opponents: Opponent[],
    { tier = 1, refreshButton = `<button id="refresh_villains" price="24"></button>` } = {}) {
    MockHelper.mockDomain("www.hentaiheroes.com", "season-arena.html");
    MockHelper.mockPage("season_arena", `<div id="tier_indicator">${tier}</div>
        <div class="opponents_arena">${opponents.map((opponent, i) => opponentCard(1000 + i, opponent)).join("")}${refreshButton}</div>`);
    pageData.hero_data = { ...fighter(10, 1000, 0.45), current_season_mojo: 500 };
    pageData.season_mojo_s = 500;
    pageData.opponents = opponents.map(({ ego, rewards }, i) =>
        ({ player: { ...fighter(ego, 5000, 0), id_fighter: 1000 + i, nickname: `Player_${1000 + i}` }, rewards }));
}

export function leaveArena(): void {
    delete pageData.hero_data;
    delete pageData.opponents;
    delete pageData.season_mojo_s;
    document.body.innerHTML = "";
}
