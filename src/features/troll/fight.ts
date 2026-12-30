// fight.ts -- walks to the troll and fights there, once or 10 or 50 times. The
// rules are in README.md.

import { logHHAuto } from "../../core/log/log";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import type { State } from "../../core/state/defineState";
import { clearTimer } from "../../core/timers/timers";
import { acquirePostMutex } from "../../game/ajaxTracker";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import type { StoredEventGirl } from "../../game/EventGirl";
import { HeroHelper, readEnergy } from "../../game/HeroHelper";
import { withoutKobanConfirmation } from "../../game/kobanConfirmation";
import type { TrollRaid } from "../../game/LoveRaid";
import { getPage } from "../../game/PageHelper";
import { gotoPage } from "../../game/PageNavigationService";
import {
    findBatchButton, findFightButton, hasGirlReward, isFightButtonDisabled, isGirlInReward, isOnTrollPage,
    readBatchPrice, readShownTrollId,
} from "../../game/trollPage";
import { expectBattleAnswer } from "../../mechanics/battleAnswer";
import { readBoostersFromMarket } from "../../mechanics/equippedBoosters";
import { mythicEventEnabled, plusEventEnabled, readEventGirl, readMythicEventGirl } from "../../mechanics/eventGirls";
import { visitEvent } from "../../mechanics/eventVisit";
import {
    buyFights, chooseEventFightPurchase, chooseRaidFightPurchase, x50Enabled, x50ForRegularEvents, x50MinShards,
} from "../../mechanics/fightPurchase";
import type { FightPurchase } from "../../mechanics/fightPurchase";
import { canPayAboveReserve, kobanReserve } from "../../mechanics/kobanReserve";
import { chooseRaid, chooseStarRaid, isAnyLoveRaidEnabled, isLoveRaidEnabled, readTrollRaids } from "../../mechanics/loveRaids";
import { isQuestBattleWanted, questEnabled, questRequirement } from "../../mechanics/questNeeds";
import { equipSandalwoodIfNeeded, isSandalwoodNeeded } from "../../mechanics/sandalwood";
import { sendAndSettle } from "../../mechanics/settledClick";
import { takeTrollRewards } from "../../mechanics/trollRewards";
import { getTrollName, trollBattleEnabled } from "../../mechanics/trolls";
import {
    energyBeforeLastFight, fightRunThreshold, fightThreshold, girlsLeftByTroll, isRunOngoing, missingEnergy,
    raidIgnoresThreshold, x10Enabled, x10ForRegularEvents, x10MinShards,
} from "./state";
import { chooseTroll, isTrollWithGirlsWanted, UNDECIDED } from "./target";

/** What there is to win at the troll of the page. */
interface Prize {
    eventGirl: StoredEventGirl | undefined;
    raid: TrollRaid | undefined;
}

interface Batch {
    fights: 10 | 50;
    enabled: State<boolean>;
    forRegularEvents: State<boolean>;
    minShards: State<number | null>;
}

/** In the order in which they are tried. */
const BATCHES: Batch[] = [
    { fights: 50, enabled: x50Enabled, forRegularEvents: x50ForRegularEvents, minShards: x50MinShards },
    { fights: 10, enabled: x10Enabled, forRegularEvents: x10ForRegularEvents, minShards: x10MinShards },
];

const page = (name: `pagesID${string}`) => ConfigHelper.getHHScriptVars(name);

const goToTroll = (trollId: number) => gotoPage(page("pagesIDTrollPreBattle"), { id_opponent: trollId });

/** One step towards the next fight. False when there is nothing to fight. */
export async function takeFightStep(): Promise<boolean> {
    const energy = readEnergy("fight");
    if (energy < 1 && !canBuyFights()) return false;

    const runThreshold = fightRunThreshold.read();
    if (runThreshold > 0 && energy === runThreshold) isRunOngoing.write(true);

    const trollId = chooseTroll();
    // Not "no target": saying so in the log read like a decision right after
    // the line about the page the script goes to.
    if (trollId === UNDECIDED) return false;
    if (!(trollId > 0)) {
        logHHAuto("No troll target found, skipping fight.");
        return false;
    }

    if (isSandalwoodNeeded(trollId)) {
        if (getPage() !== page("pagesIDShop")) {
            logHHAuto('Sandalwood needed: going to Shop page to update booster status');
            gotoPage(page("pagesIDShop"));
            return true;
        }
        readBoostersFromMarket();
        if (await equipSandalwoodIfNeeded(trollId)) readBoostersFromMarket();
    }

    logHHAuto(`Fighting troll N°${trollId}, ${getTrollName(trollId)}`);
    if (isOnTrollPage(trollId)) {
        await fightOnPage(energy);
    } else {
        logHHAuto("Navigating to chosen Troll.");
        autoLoopEnabled.write(false);
        logHHAuto("setting autoloop to false");
        goToTroll(trollId);
    }
    return true;
}

function canBuyFights(): boolean {
    const starRaid = chooseStarRaid();
    const raid = isLoveRaidEnabled() ? chooseRaid() : undefined;
    return [readEventGirl(), readMythicEventGirl()].some((girl) => chooseEventFightPurchase(girl, false))
        || [raid, starRaid].some((candidate) => chooseRaidFightPurchase(candidate, false));
}

async function fightOnPage(energy: number): Promise<void> {
    logHHAuto("On Pre battle page.");
    const trollId = readShownTrollId();
    const eventGirls = readEventGirlsAt(trollId);

    const goneGirl = eventGirls.find((girl) => !isGirlInReward(girl.girl_id));
    if (goneGirl) {
        logHHAuto(`Seems ${goneGirl.name} is no more available at troll ${getTrollName(trollId)}. Going to event page.`);
        void visitEvent(goneGirl.event_id);
        return;
    }
    if (!hasGirlReward() && isTrollWithGirlsWanted()) {
        leaveForTrollWithGirls(trollId);
        return;
    }

    // With both girls at one troll the one of the regular event counts.
    const eventGirl = eventGirls.at(-1);
    if (buyFightsAndReload(trollId, eventGirl && chooseEventFightPurchase(eventGirl))) return;

    const raid = isAnyLoveRaidEnabled() ? readTrollRaids().find((candidate) => candidate.trollId === trollId) : undefined;
    if (raid && !isGirlInReward(raid.id_girl)) {
        logHHAuto(`Seems girl ${raid.id_girl} is no more available at troll ${getTrollName(trollId)}. Going to love Raid.`);
        clearTimer('nextLoveRaidTime');
        gotoPage(page("pagesIDLoveRaid"));
        return;
    }
    if (buyFightsAndReload(trollId, chooseRaidFightPurchase(raid))) return;

    if (await fightSeveral(trollId, { eventGirl, raid }, energy)) return;
    if (energy > 0) await fightOnce(trollId, energy);
    else goHomeForEnergy(energy);
}

/** The girls of the events to fight for at this troll, the mythic one first. */
function readEventGirlsAt(trollId: number): StoredEventGirl[] {
    const mythicGirl = readMythicEventGirl();
    const eventGirl = readEventGirl();
    return [
        ...(mythicEventEnabled.read() && mythicGirl.is_mythic ? [mythicGirl] : []),
        ...(plusEventEnabled.read() && !eventGirl.is_mythic ? [eventGirl] : []),
    ].filter((girl) => girl.girl_id && girl.troll_id === trollId);
}

function leaveForTrollWithGirls(trollId: number): void {
    logHHAuto(`Seems no more girls available at troll ${getTrollName(trollId)}, looking for next troll.`);
    const girlsLeft = girlsLeftByTroll.read() ?? [];
    girlsLeft[trollId - 1] = 0;
    girlsLeftByTroll.write(girlsLeft);

    const nextTroll = chooseTroll();
    if (nextTroll > 0 && nextTroll !== trollId) {
        goToTroll(nextTroll);
    } else {
        logHHAuto(`Same troll found and no girls available, stopping troll fight.`);
        gotoPage(page("pagesIDHome"));
    }
}

function buyFightsAndReload(trollId: number, purchase: FightPurchase | undefined): boolean {
    if (!purchase) return false;
    buyFights(purchase);
    goToTroll(trollId);
    return true;
}

/** False when a single fight is to follow. */
async function fightSeveral(trollId: number, prize: Prize, energy: number): Promise<boolean> {
    const { eventGirl, raid } = prize;
    if (!Number.isInteger(eventGirl?.shards) && !raid?.girl_to_win) return false;
    if (isQuestBattleWanted.read()) return false;
    // Without one of the two buttons the other one is not used either.
    if (!BATCHES.every(({ fights }) => findBatchButton(fights))) return false;

    const missingShards = (eventGirl ? 100 - eventGirl.shards : 0) + (raid ? 100 - raid.girl_shards : 0);
    for (const batch of BATCHES) {
        if (!batch.enabled.read()) continue;
        const button = findBatchButton(batch.fights)!;
        const price = readBatchPrice(button);
        if (isBatchWanted(batch, { prize, energy, missingShards, price })) {
            await fightBatch(trollId, batch, button, price);
            return true;
        }
        logHHAuto(`Unable to use x${batch.fights} for ${price} kobans,fights : ${energy}/${batch.fights}, remaining shards : ${missingShards}/${batch.minShards.read() ?? ""}, kobans : ${HeroHelper.getKoban()}/${kobanReserve.read()}`);
    }
    return false;
}

interface Offer {
    prize: Prize;
    energy: number;
    missingShards: number;
    price: number;
}

function isBatchWanted(batch: Batch, { prize: { eventGirl, raid }, energy, missingShards, price }: Offer): boolean {
    const minShards = batch.minShards.read();
    const mayUseKeptEnergy = eventGirl?.is_mythic || (raid?.girl_to_win && raidIgnoresThreshold.read());
    return minShards !== null && Number.isInteger(minShards) && missingShards >= minShards
        && (price === 0 || canPayAboveReserve(price))
        && energy >= batch.fights + (mayUseKeptEnergy ? 0 : fightThreshold.read())
        && (eventGirl?.is_mythic || batch.forRegularEvents.read());
}

async function fightBatch(trollId: number, { fights }: Batch, button: HTMLElement, price: number): Promise<void> {
    logHHAuto(`Going to crush ${fights} times: ${getTrollName(trollId)} for ${price} kobans.`);
    if (!acquirePostMutex(`troll:battleX${fights}`)) {
        logHHAuto(`Troll: another POST in flight, deferring x${fights} battle`);
        return;
    }
    await sendAndSettle(() => {
        const waitForAnswer = expectBattleAnswer();
        withoutKobanConfirmation(() => button.click());
        logHHAuto(`Crushed ${fights} times: ${getTrollName(trollId)} for ${price} kobans.`);
        if (questRequirement.read() === "battle") questRequirement.write("none");
        takeTrollRewards();
        return waitForAnswer();
    }, `Troll: x${fights}`);
}

async function fightOnce(trollId: number, energy: number): Promise<void> {
    if (isFightButtonDisabled()) {
        logHHAuto("Battle Button seems disabled, force reload of page.");
        gotoPage(page("pagesIDHome"));
        return;
    }
    const button = findFightButton();
    if (!button) {
        switchOffWithoutButton();
        return;
    }

    logHHAuto("Crushing: " + getTrollName(trollId));
    // A slow server: without the stop the script would try again and again
    // without a fight.
    if (energyBeforeLastFight.read() === energy) {
        autoLoopEnabled.write(false);
        logHHAuto("Server seems slow to reply, setting autoloop to false to wait for troll page to load");
    }
    energyBeforeLastFight.write(energy);
    if (!acquirePostMutex('troll:battle')) {
        logHHAuto('Troll: another POST in flight, deferring single battle');
        return;
    }
    await sendAndSettle(() => button.click(), 'Troll: battle');
}

function switchOffWithoutButton(): void {
    logHHAuto("Battle Button was undefined. Disabling all auto-battle.");
    findById("autoTrollBattle").prop("checked", false);
    trollBattleEnabled.write(false);
    if (questRequirement.read() !== "battle") return;
    findById("autoQuest").prop("checked", false);
    questEnabled.write(false);
    logHHAuto("Auto-quest disabled since it requires battle and auto-battle has errors.");
}

function goHomeForEnergy(energy: number): void {
    logHHAuto(`Battle requires 1 power, having ${energy}.`);
    missingEnergy.write(1);
    if (questRequirement.read() === "battle") questRequirement.write("P1");
    gotoPage(page("pagesIDHome"));
}
