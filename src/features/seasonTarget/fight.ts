// fight.ts -- the season target's fighting: one tick in place of the blocks,
// on the season page, the arena and the battle page.

import { nowMs } from "../../core/clock";
import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import type { AutoLoopContext } from "../../core/scheduler/AutoLoopContext";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHHVars, setHHVars } from "../../game/gameVars";
import { getHero, HeroHelper, readEnergy } from "../../game/HeroHelper";
import { addNutakuSession, gotoPage, safeNavigateHref } from "../../game/PageNavigationService";
import { findOpponentCard, readFightAddress, readFoughtOpponentId, readOpponentName } from "../../game/seasonArenaPage";
import { kobanReserve, spendingEnabled } from "../../mechanics/kobanReserve";
import { addArenaStyle, chooseArenaOpponent, payForNewOpponents } from "../../mechanics/seasonArena";
import { endTarget } from "./act";
import { chooseTargetOpponent, countFight, decideKiss, describeProgress, fightOutcome, isTargetReached, mayCountFight } from "./decide";
import type { SeasonTargetState } from "./decide";
import { isTargetPage, readKissPrice, readMojo } from "./read";
import { readRunningTarget, storedTarget } from "./state";
import { showNotice } from "./ui";

/** A bought kiss shows up in Hero.energies once the answer is in; until
 *  then the next tick must not buy a second one. */
const BUY_SETTLE_MS = 15_000;

/** Set once this page is on its way out: the ticks until the load do nothing. */
let leaving = false;
let lastBuyAt = 0;

const pageId = (key: `pagesID${string}`): string => ConfigHelper.getHHScriptVars(key);

const gotoArena = () => gotoPage(pageId('pagesIDSeasonArena'));

/** One tick of a running target, in place of the blocks. */
export async function tick(context: AutoLoopContext, getText: GetText): Promise<void> {
    let state = readRunningTarget();
    if (state === null) return;
    const current = context.currentPage;
    if (leaving) {
        context.busy = true;
        return;
    }

    if (state.suspended) {
        state = { ...state, suspended: false };
        storedTarget.write(state);
        if (!isTargetPage(current)) {
            logHHAuto('Season target: back from the rest, going to the arena.');
            leaveFor(context, gotoArena);
            return;
        }
    }
    if (!isTargetPage(current)) {
        endTarget('left', getText);
        return;
    }
    showNotice(state, getText);
    context.lastActionPerformed = 'season';

    if (current === pageId('pagesIDSeason')) {
        leaveFor(context, gotoArena);
        return;
    }
    if (current === pageId('pagesIDSeasonBattle')) {
        const opponent = readFoughtOpponentId();
        if (!state.pending || (opponent !== null && String(opponent) !== state.pending.opponentId)) {
            endTarget('foreignFight', getText);
            return;
        }
        if (!state.pending.fought) storedTarget.write({ ...state, pending: { ...state.pending, fought: true } });
        logHHAuto('Season target: back to the arena after the fight.');
        leaveFor(context, () => gotoPage(pageId('pagesIDSeasonArena'), {}, randomInterval(2000, 4000)));
        return;
    }
    await onArena(context, state, getText);
}

async function onArena(context: AutoLoopContext, state: SeasonTargetState, getText: GetText): Promise<void> {
    const mojo = readMojo();
    if (!Number.isFinite(mojo)) {
        endTarget('unreadable', getText);
        return;
    }
    if (state.pending && mayCountFight(state.pending)) {
        const outcome = fightOutcome(state.pending, mojo, readEnergy('kiss'));
        state = countFight(state, outcome);
        storedTarget.write(state);
        logHHAuto(outcome === 'none'
            ? 'Season target: the fight did not take place (no kiss spent, mojo unchanged).'
            : `Season target: fight ${outcome} (mojo ${mojo}) -- ${describeProgress(state, getText)}.`);
    }
    if (isTargetReached(state)) {
        endTarget('reached', getText);
        return;
    }
    showNotice(state, getText);

    const price = readKissPrice();
    const kiss = decideKiss({
        kisses: readEnergy('kiss'),
        buyKisses: state.buyKisses,
        spendAllowed: spendingEnabled.read(),
        kobans: HeroHelper.getKoban(),
        kobanBank: kobanReserve.read() || 0,
        price: Number.isFinite(price) ? price : Infinity,
    });
    if (kiss.kind === 'end') {
        endTarget(kiss.reason, getText);
        return;
    }
    if (kiss.kind === 'buy') {
        if (nowMs() - lastBuyAt >= BUY_SETTLE_MS) {
            lastBuyAt = nowMs();
            buyKiss(price);
        }
        context.busy = true;
        return;
    }

    addArenaStyle();
    // None of the season settings apply but Pass 3 reds: the target overrules them.
    const choice = await chooseArenaOpponent(opponents =>
        chooseTargetOpponent(opponents.map(({ simu, mojo }) => ({ win: simu.win, mojo }))));
    if (choice.kind === 'payForNew') {
        leaveFor(context, () => {
            payForNewOpponents(() => { endTarget('noOpponent', getText); });
            return true;
        });
        return;
    }
    if (choice.kind === 'none') {
        endTarget('noOpponent', getText);
        return;
    }
    const card = findOpponentCard(choice.opponentId);
    const href = readFightAddress(card);
    if (href === '') {
        endTarget('unreadable', getText);
        return;
    }
    storedTarget.write({ ...state, pending: { opponentId: String(choice.opponentId), mojoBefore: mojo, kissBefore: readEnergy('kiss'), at: nowMs() } });
    logHHAuto(`Season target: fighting ${readOpponentName(card)} (${choice.opponentId}).`);
    leaveFor(context, () => safeNavigateHref(addNutakuSession(href) as string));
}

/**
 * Navigate once and let the ticks rest until the page goes. A navigation
 * that was refused (another one is in flight) leaves the next tick to try
 * again -- and takes back a pending fight that never left.
 */
function leaveFor(context: AutoLoopContext, navigate: () => boolean): void {
    context.busy = true;
    if (navigate()) {
        leaving = true;
        return;
    }
    const state = readRunningTarget();
    if (state?.pending && !state.pending.fought) {
        const rest = { ...state };
        delete rest.pending;
        storedTarget.write(rest);
    }
}

/** One kiss, through the game's own recharge, as Troll buys fights. */
function buyKiss(price: number): void {
    logHHAuto(`Season target: no kiss left, buying one for ${price} kobans.`);
    const hcConfirmValue = getHHVars('Hero.infos.hc_confirm');
    setHHVars('Hero.infos.hc_confirm', true);
    getHero().recharge($('<button>'), 'kiss', 1, price);
    setHHVars('Hero.infos.hc_confirm', hcConfirmValue);
}
