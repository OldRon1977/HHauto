// seasonArena.ts -- choosing one of the three opponents of the season arena.
//
// Shared by the season and the season target: each brings its own rule for
// the choice. The chances to win are simulated and put on the fight buttons,
// the chosen opponent gets a mark.
//
// Declares "Pass 3 reds". app/stateSetup.ts loads this file, so that it
// is registered whoever else imports it.

import { POWER_CALC_IMAGES } from "../core/images";
import { debugEnabled } from "../core/log/debugMode";
import { logHHAuto } from "../core/log/log";
import { NumberHelper } from "../core/NumberHelper";
import { randomInterval } from "../core/random";
import { randomPause } from "../core/randomPause";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { defineState } from "../core/state/defineState";
import { booleanType } from "../core/state/stateTypes";
import { readArenaHero, readArenaOpponents } from "../game/pageData";
import {
    buyNewOpponents, clearFightButton, findOpponentCard, findScoreIcons, findScores, readFightRewards, readRefreshPrice,
} from "../game/seasonArenaPage";
import type { FightRewards } from "../game/seasonArenaPage";
import type { FighterData } from "../game/types/FighterTypes";
import { calculateBattleProbabilities, createBattlePlayers } from "./battleSimulation";
import type { BDSMSimu } from "./BDSMSimu";
import { canPayAboveReserve } from "./kobanReserve";

const OPPONENT_COUNT = 3;

/** Whether to pay kobans for new opponents when none of the three can be beaten. */
export const passRedsEnabled = defineState({
    key: "Setting_autoSeasonPassReds",
    kind: "setting",
    type: booleanType,
    default: false,
    isSpending: true,
    menu: {},
});

export interface ArenaOpponent extends FightRewards {
    simu: BDSMSimu;
}

export type ArenaChoice =
    | { kind: "fight"; opponentId: number | string }
    /** All three are red, and the player pays for new ones. */
    | { kind: "payForNew" }
    | { kind: "none" };

let isStyleAdded = false;

function showScore(card: JQuery<HTMLElement>, { win, scoreClass }: BDSMSimu, isShownAlready: boolean): void {
    const button = clearFightButton(card);
    if (isShownAlready) return;
    button.prepend(`<div class="matchRatingNew ${scoreClass}"><img id="powerLevelScouter" src=${POWER_CALC_IMAGES[scoreClass]}>${NumberHelper.nRounding(100 * win, 2, -1)}%</div>`);
}

function markChosen(opponentId: number | string): void {
    const card = findOpponentCard(opponentId);
    card.find('.matchRatingNew #powerLevelScouterNonChosen').remove();
    card.find('div.matchRatingNew').append(`<img id="powerLevelScouterChosen" src=${POWER_CALC_IMAGES.chosen}>`);
}

/**
 * Simulates the three fights, shows the chances on the page and lets `choose`
 * pick: it returns the index of an opponent, or -1 for none of them. The ids
 * are in the order of the opponents.
 */
export async function chooseArenaOpponent(
    choose: (opponents: ArenaOpponent[], opponentIds: (number | string)[]) => number,
): Promise<ArenaChoice> {
    const hero = readArenaHero();
    const fighters = readArenaOpponents() as { player: FighterData & { id_fighter: number | string } }[] | undefined;
    // The game can serve fewer than three opponents (season end, partial
    // render). Said in the log here, or reading the missing one would fail
    // with an opaque error every tick.
    if (!Array.isArray(fighters) || fighters.length < OPPONENT_COUNT) {
        logHHAuto(`Season : expected ${OPPONENT_COUNT} opponents but got ${Array.isArray(fighters) ? fighters.length : 'none'}, skipping simulation.`);
        return { kind: "none" };
    }
    try {
        const isShownAlready = findScoreIcons().length === OPPONENT_COUNT;
        const opponents: ArenaOpponent[] = [];
        for (const { player: fighter } of fighters.slice(0, OPPONENT_COUNT)) {
            const { player, opponent } = createBattlePlayers(hero!, fighter);
            const simu = calculateBattleProbabilities(player, opponent, debugEnabled.read());
            const card = findOpponentCard(fighter.id_fighter);
            opponents.push({ ...readFightRewards(card), simu });
            showScore(card, simu, isShownAlready);
            // Lets the page draw between two simulations.
            await randomPause(10, 30);
        }

        const chosenIndex = choose(opponents, fighters.map(({ player }) => player.id_fighter));
        const isAnyBeatable = opponents.some(({ simu }) => simu.scoreClass !== 'minus');
        const isPaying = !isAnyBeatable && passRedsEnabled.read() && canPayAboveReserve(readRefreshPrice());

        findScores().append(`<img id="powerLevelScouterNonChosen">`);
        if (isPaying) return { kind: "payForNew" };
        if (chosenIndex < 0) return { kind: "none" };

        const opponentId = fighters[chosenIndex].player.id_fighter;
        if (!isShownAlready) markChosen(opponentId);
        return { kind: "fight", opponentId };
    } catch (err) {
        logHHAuto("Catched error : Could not display season score : " + err);
        return { kind: "none" };
    }
}

/**
 * Holds the loop and pays for new opponents a moment later; the page reloads
 * then, also when the game refuses. `onRefused` has to keep the next page from
 * asking again right away.
 */
export function payForNewOpponents(onRefused: () => void): void {
    autoLoopEnabled.write(false);
    setTimeout(() => { buyNewOpponents(onRefused); }, randomInterval(800, 1600));
}

export function addArenaStyle(): void {
    if (isStyleAdded) return;
    isStyleAdded = true;
    GM_addStyle('#season-arena .opponents_arena .opponent_perform_button_container {'
        + 'width: 200px;}'
    );

    GM_addStyle('.green_button_L.btn_season_perform, .leagues_team_block .challenge button.blue_button_L {'
        + 'background-image: linear-gradient(to top,#008ed5 0,#05719c 100%);'
        + '-webkit-box-shadow: 0 3px 0 rgb(13 22 25 / 35%), inset 0 3px 0 #6df0ff;'
        + '-moz-box-shadow: 0 3px 0 rgba(13,22,25,.35),inset 0 3px 0 #6df0ff;'
        + 'box-shadow: 0 3px 0 rgb(13 22 25 / 35%), inset 0 3px 0 #6df0ff;}'
    );

    GM_addStyle('#season-arena .matchRatingNew {'
        + 'display: flex;'
        + 'align-items: center;'
        + 'justify-content: space-between;}'
    );

    GM_addStyle('#powerLevelScouterChosen, #powerLevelScouterNonChosen {'
        + 'width: 25px;}'
    );

    GM_addStyle('.matchRatingNew {'
        + 'text-align: center; '
        + 'text-shadow: 1px 1px 0 #000, -1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000; '
        + 'line-height: 17px; '
        + 'font-size: 14px;}'
    );

    GM_addStyle('.plus {'
        + 'color: #66CD00;}'
    );

    GM_addStyle('.minus {'
        + 'color: #FF2F2F;}'
    );

    GM_addStyle('.close {'
        + 'color: #FFA500;}'
    );

    GM_addStyle('#powerLevelScouter {'
        + 'width: 25px;}'
    );
}
