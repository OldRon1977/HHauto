// paranoia.ts -- the change between burst and rest.
//
// To play like a human the script alternates between bursts, in which it acts,
// and rests, in which it sits on the home page. How long each lasts is drawn
// from the player's schedule (core/scheduler/paranoiaSwitch.ts).
//
// Before a rest it can spend the energy that would overflow meanwhile
// (mechanics/paranoiaSpendings.ts): the first call plans, the features spend,
// and the rest starts once nothing is left. The end of the rest is drawn with
// the plan and kept, since the plan was made for that length. A running mythic
// event can hold the rest off, and its next wave can end it early.
//
// autoLoop.ts asks once the timer "paranoiaSwitch" is over.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { randomInterval } from "../core/random";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import { isBurstOngoing, paranoiaSchedule, paranoiaStatus, restEndAtMs, spendBeforeRestEnabled } from "../core/scheduler/paranoiaSwitch";
import { getSecondsLeft, getTimer, setTimer } from "../core/timers/timers";
import { leagueEnabled } from "../features/league/state";
import { pantheonEnabled } from "../features/pantheon/state";
import { placeOfPower } from "../features/placeOfPower/feature";
import { girlFocus, seasonEnabled } from "../features/season/state";
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { readEnergy, readEnergyCap, readSecondsPerEnergyPoint, readSecondsToNextEnergy } from "../game/HeroHelper";
import { gotoPage } from "../game/PageNavigationService";
import { mythicBypassesRest, readMythicEventGirl } from "../mechanics/eventGirls";
import { isFeatureUnlocked } from "../mechanics/featureGate";
import { chooseEventFightPurchase } from "../mechanics/fightPurchase";
import { clearPlannedSpendings, isSpendingBlocked, planSpendings, readTotalPlannedSpending } from "../mechanics/paranoiaSpendings";
import type { PlannedEnergy } from "../mechanics/paranoiaSpendings";
import { isAnyQuestEnabled } from "../mechanics/questNeeds";
import { trollBattleEnabled } from "../mechanics/trolls";

/** So many calls wait for one plan to be spent, and after so many dropped plans the rest starts unspent. */
const MAX_ROUNDS = 10;
/** How long a mythic event holds the rest off before it is asked again. */
const BYPASS_SECONDS = 60;

let waitedRounds = 0;
let droppedPlans = 0;

interface Spender {
    energy: PlannedEnergy;
    /** What the log calls it. */
    name: string;
    canSpend: () => boolean;
}

const isInGame = (flag: string) => Boolean(ConfigHelper.getHHScriptVars(flag, false));

const SPENDERS: Spender[] = [
    {
        energy: "challenge", name: "league",
        canSpend: () => leagueEnabled.read() && isFeatureUnlocked("league") && !isSpendingBlocked("challenge"),
    },
    {
        energy: "quest", name: "quest",
        canSpend: () => isInGame("isEnabledQuest") && isAnyQuestEnabled() && !isSpendingBlocked("quest"),
    },
    {
        energy: "fight", name: "troll",
        canSpend: () => isInGame("isEnabledTrollBattle") && trollBattleEnabled.read()
            && Number(getHHVars("Hero.infos.questing.id_world")) > 0,
    },
    {
        energy: "kiss", name: "Season",
        canSpend: () => {
            if (!isInGame("isEnabledSeason") || !seasonEnabled.read()) return false;
            if (girlFocus.read() === "off") return true;
            logHHAuto("Season auto is on but Season focus restricts fights, no spending kisses.");
            return false;
        },
    },
    {
        energy: "worship", name: "Pantheon",
        canSpend: () => isInGame("isEnabledPantheon") && pantheonEnabled.read() && !isSpendingBlocked("worship"),
    },
];

/** Forgets what was to be spent before the rest, and when that was to end. */
export function forgetRestPlan(): void {
    waitedRounds = 0;
    clearPlannedSpendings();
    restEndAtMs.clear();
}

/** The points to spend so that the energy does not reach its cap in this time. */
function countOverflow({ energy, name }: Spender, seconds: number): number {
    const gained = Math.ceil((seconds - Number(readSecondsToNextEnergy(energy))) / readSecondsPerEnergyPoint(energy));
    const amount = readEnergy(energy);
    const cap = readEnergyCap(energy);
    const total = amount + gained;
    const overflow = total >= cap ? total - cap + 1 : 0;
    logHHAuto(`Setting Paranoia spendings for ${name} : ${amount}+${gained} max gained in ${seconds} secs => (${total}/${cap}) `
        + (overflow > 0 ? `spending ${overflow}` : "No spending"));
    return overflow;
}

function planForRest(seconds: number): void {
    const plan = new Map<PlannedEnergy, number>();
    for (const spender of SPENDERS) {
        const points = spender.canSpend() ? countOverflow(spender, seconds) : 0;
        if (points > 0) plan.set(spender.energy, points);
    }
    planSpendings(plan);
}

/** Seconds, drawn from a text like "140-320". */
function drawSeconds(range: string): number {
    const [min, max] = range.split("-");
    return randomInterval(Number(min), Number(max));
}

/**
 * The schedule: the length of a burst, the length of a rest by name of the
 * period, and until which hour of the day each period lasts, as in
 * "140-320/Sleep:28800-30400|Active:250-460/6:Sleep|24:Active".
 */
function readSchedule() {
    const [burst, rests, hours] = paranoiaSchedule.read().split("/")
        .map((part) => part.split("|").map((entry) => entry.split(":")));
    const hour = new Date(nowMs()).getHours();
    const period = hours.find(([until]) => hour < Number(until))?.[1];
    return {
        period,
        drawBurst: () => drawSeconds(burst[0][0]),
        drawRest: () => drawSeconds(new Map(rests.map(([name, range]) => [name, range])).get(period!)!),
    };
}

/** A mythic girl is there, with fights left or to be bought. */
function isMythicFightPossible(): boolean {
    const girl = readMythicEventGirl();
    if (!girl.girl_id || !girl.is_mythic) return false;
    if (readEnergy("fight") > 0) {
        logHHAuto("Forced bypass Paranoia for mythic (can fight).");
        return true;
    }
    if (chooseEventFightPurchase(girl)) {
        logHHAuto("Forced bypass Paranoia for mythic (can buy).");
        return true;
    }
    return false;
}

function goHome(): void {
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
}

/** The seconds until the next change, or undefined while the rest has to wait. */
function endBurst(drawRest: () => number): number | undefined {
    const plannedEndAtMs = restEndAtMs.read();
    let seconds = plannedEndAtMs ? (plannedEndAtMs - nowMs()) / 1000 : drawRest();

    if (mythicBypassesRest.read()) {
        if (getTimer("eventMythicNextWave") !== -1 && seconds > getSecondsLeft("eventMythicNextWave")) {
            logHHAuto("Forced rest only until next mythic wave.");
            seconds = getSecondsLeft("eventMythicNextWave");
        }
        if (isMythicFightPossible()) {
            setTimer("paranoiaSwitch", BYPASS_SECONDS);
            return undefined;
        }
    }

    const pointsLeft = readTotalPlannedSpending();
    if (spendBeforeRestEnabled.read() && pointsLeft !== 0) {
        if (pointsLeft === undefined) {
            restEndAtMs.write(nowMs() + seconds * 1000);
            planForRest(seconds);
            return undefined;
        }
        // A plan nobody spends must not hold the rest off for good. A dropped
        // one is made anew by the next call.
        waitedRounds++;
        if (waitedRounds > MAX_ROUNDS) {
            logHHAuto(`${MAX_ROUNDS} times flip without actions, clearParanoiaSpending and update (count: ${droppedPlans++}) `);
            forgetRestPlan();
        }
        if (droppedPlans < MAX_ROUNDS) return undefined;
        logHHAuto(`${MAX_ROUNDS} times clearParanoiaSpending and update, let flip continue`);
    }

    droppedPlans = 0;
    forgetRestPlan();
    placeOfPower.beforeRest();
    isBurstOngoing.write(false);
    goHome();
    return seconds;
}

function startBurst(drawBurst: () => number): number {
    // Off until the home page has loaded; the start of the script there switches it on.
    autoLoopEnabled.write(false);
    logHHAuto("setting autoloop to false");
    isBurstOngoing.write(true);
    return drawBurst();
}

/** The current burst or rest is over: start the other one, or put the rest off. */
export function flipParanoia(isBurst: boolean): void {
    const { period, drawBurst, drawRest } = readSchedule();
    const seconds = isBurst ? endBurst(drawRest) : startBurst(drawBurst);
    if (seconds === undefined) return;

    const status = `${period} ${isBurst ? "rest" : "burst"}`;
    logHHAuto("PARANOIA: " + status);
    paranoiaStatus.write(status);
    setTimer("paranoiaSwitch", seconds);
    // On the home page the events that are not completed are looked at again.
    if (isBurstOngoing.read()) goHome();
}
