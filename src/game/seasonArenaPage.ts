// seasonArenaPage.ts -- the elements of the season arena (season-arena.html)
// and the request for new opponents. Its data is read by pageData.ts.

import { logHHAuto } from "../core/log/log";
import { sendGameAction } from "./ajax";
import { getHero } from "./HeroHelper";
import { safeReload } from "./PageNavigationService";
import { queryStringGetParam } from "./UrlHelper";

/** What the game charges for new opponents when the button does not say. */
const DEFAULT_REFRESH_PRICE = 12;

/** The opponent of the battle page (season-battle.html?id_opponent=...). */
export function readFoughtOpponentId(): string | null {
    return queryStringGetParam(window.location.search, "id_opponent");
}

export function findOpponentCard(id: number | string): JQuery<HTMLElement> {
    return $('.season_arena_opponent_container[data-opponent=' + id + ']');
}

export interface FightRewards {
    mojo: number;
    /** Experience for the girls. */
    exp: number;
    /** Affection for the girls. */
    aff: number;
}

/** What a win against the opponent is worth, 0 for what the card does not name. */
export function readFightRewards(card: JQuery<HTMLElement>): FightRewards {
    return {
        mojo: Number($(".slot_victory_points .amount", card).text()),
        exp: Number($(".slot_season_xp_girl .amount", card).text()),
        aff: Number($(".slot_season_affection_girl .amount", card).text()),
    };
}

export function readOpponentName(card: JQuery<HTMLElement>): string {
    return $(".personal_info div.player-name", card).text();
}

/** Where the fight button leads, "" when there is none. */
export function readFightAddress(card: JQuery<HTMLElement>): string {
    return $(".opponent_perform_button_container :first-child", card).first().attr('href') || '';
}

/** Takes the text and the price in kisses off the fight button and returns it. */
export function clearFightButton(card: JQuery<HTMLElement>): JQuery<HTMLElement> {
    const button = $('.player-panel-buttons .opponent_perform_button_container .green_button_L.btn_season_perform', card);
    button.contents().filter(function () { return this.nodeType === Node.TEXT_NODE; }).remove();
    button.find('span').remove();
    $('.energy_kiss_icn.kiss_icon_s', button).remove();
    return button;
}

/** The tier the player is on. */
export function readTier(): number {
    return Number($('#tier_indicator').text());
}

/** The data of the girl slots on an opponent's card, as the page writes it. */
export function readGirlRewards(card: JQuery<HTMLElement>): string[] {
    return $(".slot.girl_ico[data-rewards]", card).map((_index, slot) => $(slot).attr('data-rewards') || '').get();
}

/** The icons of the chances to win the script has put on the page. */
export function findScoreIcons(): JQuery<HTMLElement> {
    return $("div.matchRatingNew img#powerLevelScouter");
}

/** The chances to win the script has put on the fight buttons. */
export function findScores(): JQuery<HTMLElement> {
    return $('div.season_arena_opponent_container div.matchRatingNew');
}

/** What three new opponents cost, in kobans. */
export function readRefreshPrice(): number {
    const price = Number($("div.opponents_arena button#refresh_villains").attr('price'));
    return isNaN(price) ? DEFAULT_REFRESH_PRICE : price;
}

/**
 * Pays kobans for three new opponents and reloads. The caller checks whether
 * that is allowed. `onRefused` runs before the reload when none came.
 */
export function buyNewOpponents(onRefused: () => void): void {
    const Hero = getHero();
    const params = {
        namespace: 'h\\Season',
        class: 'Arena',
        action: 'arena_reload'
    };
    logHHAuto("Three red opponents, paying for refresh.");
    // Through safeReload, so that a request in flight can settle before
    // the page goes.
    sendGameAction<{ hard_currency: number }>(params, (data) => {
        Hero.update("hard_currency", data.hard_currency, false);
        safeReload();
    }, () => {
        onRefused();
        safeReload();
    });
}
