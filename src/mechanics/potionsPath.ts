// potionsPath.ts -- what Path of Valor and Path of Glory do alike.
//
// Both are tiered events: points the game counts elsewhere unlock reward
// tiers. createPotionsPath gives one path its flow: read the remaining time,
// collect the claimable tiers the collect list allows, and sweep everything in
// the final window when "Collect all" is on.
//
// Used by: app/pageHandlers.ts, features/pathOfGlory, features/pathOfValor

import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { randomInterval } from "../core/random";
import { autoLoopEnabled } from "../core/scheduler/autoLoopSwitch";
import type { State } from "../core/state/defineState";
import { debugDate } from "../core/timers/duration";
import { checkTimer, getSecondsLeft, getTimer, setTimer } from "../core/timers/timers";
import { ConfigHelper } from "../game/ConfigHelper";
import { findById } from "../game/elementById";
import { gotoPage } from "../game/PageNavigationService";
import { getPage } from "../game/PageHelper";
import {
    countClaimedHalves, findClaimAllButtons, findFirstRow, findOpenTiers, findShownTiers, findTierClaimButton,
    findTiersToClaim, POTIONS_PATH_HALVES, POTIONS_PATH_PASS, PotionsPathTab, readTimeToEndText, scrollTiersToTop,
} from "../game/potionsPathPage";
import { convertTimeToInt } from "../game/timerText";
import { collectAllDelay, getLimitTimeBeforeEnd } from "./collectAllWindow";
import { canCollectCompetitionActive } from "./contestWait";
import { FeatureName, isFeatureUnlocked } from "./featureGate";
import { HomeTileTimer, showTimeLeftOnHomeTile } from "./homeTileTimer";
import { countOpenRewards, showRewardsRecap } from "./rewardsRecap";
import { claimInTurn, ownsPass, pickTier } from "./rewardTrack";

const RECAP_ID = 'HHPovPogRewards';

/** Hides the tiers of which every half the player can claim is claimed. */
export function hideClaimedTiers(): void {
    const claimable = ownsPass(POTIONS_PATH_PASS) ? 2 : 1;
    const claimed = findShownTiers().filter(tier => countClaimedHalves(tier) >= claimable);
    if (claimed.length === 0) return;
    for (const tier of claimed) tier.style.display = "none";
    scrollTiersToTop();
}

export function showPotionsPathRecap(title: string): void {
    if (findById(RECAP_ID).length > 0) return;
    const counts = countOpenRewards(findOpenTiers(), POTIONS_PATH_HALVES.free,
        ownsPass(POTIONS_PATH_PASS) ? POTIONS_PATH_HALVES.paid : "");
    showRewardsRecap(findFirstRow(), RECAP_ID, counts, title);
}

export interface PotionsPathOptions {
    /** The name of the path in the log. */
    label: string;
    shortLabel: string;
    feature: FeatureName;
    /** The config key saying that the game variant has the path. */
    enabledVar: `isEnabled${string}`;
    /** The config key of the page id. */
    pageVar: `pagesID${string}`;
    tab: PotionsPathTab;
    homeTile: Pick<HomeTileTimer, "tile" | "badgeId" | "otherBadgeId">;
    timers: { remaining: string; collect: string; collectAll: string };
    collectEnabled: State<boolean>;
    collectAllEnabled: State<boolean>;
    collectables: State<string[]>;
    endAtSeconds: State<number | undefined>;
}

export function createPotionsPath(options: PotionsPathOptions) {
    const {
        label, shortLabel, feature, enabledVar, pageVar, tab, homeTile, timers,
        collectEnabled, collectAllEnabled, collectables, endAtSeconds,
    } = options;
    // Once per page load: after the page handler has read the end, a collect
    // run does not read it again.
    let isEndRemembered = false;

    const nextRunDelay = () => ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
    const goHome = () => gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));

    function readEnd(): void {
        const timeToEnd = readTimeToEndText(tab);

        if (timeToEnd !== null && (getSecondsLeft(timers.remaining) === 0 || endAtSeconds.read() === undefined)) {
            const secondsToEnd = Number(convertTimeToInt(timeToEnd));
            setTimer(timers.remaining, secondsToEnd);
            endAtSeconds.write(Math.ceil(nowMs() / 1000) + secondsToEnd);
        }
    }

    function findButtonsToCollect(): HTMLElement[] {
        const rewardsToCollect = collectables.read();

        const buttonsToCollect: HTMLElement[] = [];
        const isPassOwned = ownsPass(POTIONS_PATH_PASS);
        for (const tier of findTiersToClaim(tab)) {
            const button = findTierClaimButton(tier);
            if (pickTier(tier, POTIONS_PATH_HALVES, isPassOwned, rewardsToCollect, false, button.getAttribute("tier"))) {
                buttonsToCollect.push(button);
            }
        }
        return buttonsToCollect;
    }

    return {
        /** Whether the collect block has work. */
        isCollectDue(): boolean {
            if (!isFeatureUnlocked(feature)) return false;
            const collectGate = checkTimer(timers.collect)
                && collectEnabled.read()
                && canCollectCompetitionActive();
            // The final window does not wait for the next contest.
            const collectAllGate = collectAllEnabled.read()
                && checkTimer(timers.collectAll)
                && (getTimer(timers.remaining) === -1 || getSecondsLeft(timers.remaining) < getLimitTimeBeforeEnd());
            return collectGate || collectAllGate;
        },

        /** Goes to the page and collects there. True while the script is busy with it. */
        collect(): boolean {
            if (getPage() !== ConfigHelper.getHHScriptVars(pageVar)) {
                logHHAuto(`Switching to ${label} screen.`);
                gotoPage(ConfigHelper.getHHScriptVars(pageVar));
                return true;
            }
            if (!isEndRemembered) readEnd();
            const secondsToEnd = getSecondsLeft(timers.remaining);
            logHHAuto(`${shortLabel} end in ` + debugDate(secondsToEnd));

            // `secondsToEnd > 0` is the guard from #1846: getSecondsLeft
            // returns 0 both for "no such timer" and for "already expired", so
            // without it an unknown remaining time opened the collect-all gate
            // at any distance from the event end -- and collect-all bypasses
            // the player's own tier filter.
            //
            // No check of the collect-all timer here: that timer only
            // schedules the script's own visit. Once on the page inside the
            // final window, the sweep runs whatever brought the script here --
            // the collect round may arrive seconds before that timer runs out
            // and would push it back 6 h.
            if (secondsToEnd > 0 && secondsToEnd < getLimitTimeBeforeEnd() && collectAllEnabled.read()) {
                if (findClaimAllButtons().length > 0) {
                    logHHAuto(`Going to collect all ${shortLabel.toUpperCase()} item at once.`);
                    setTimeout(function () {
                        findClaimAllButtons()[0].click();
                        // Check again later for new items to collect.
                        setTimer(timers.collectAll, collectAllDelay(nextRunDelay(), secondsToEnd));
                        setTimeout(goHome, 500);
                    }, 500);
                    return true;
                }
                setTimer(timers.collectAll, collectAllDelay(nextRunDelay(), secondsToEnd));
            }
            // "Collect all" is the final-window sweep above, not a second
            // switch for the routine round -- that is what its tooltip says
            // ("collect all items before end ... configured with Collect all
            // timer").
            if (checkTimer(timers.collect) && collectEnabled.read()) {
                logHHAuto(`Checking ${label} for collectable rewards.`);
                logHHAuto("setting autoloop to false");
                autoLoopEnabled.write(false);
                const buttonsToCollect = findButtonsToCollect();

                if (buttonsToCollect.length > 0) {
                    claimInTurn(buttonsToCollect, () => {
                        logHHAuto(`${label} collection finished.`);
                        setTimer(timers.collect, nextRunDelay());
                        goHome();
                    });
                    return true;
                }
                logHHAuto(`No ${label} reward to collect.`);
                setTimer(timers.collect, nextRunDelay());
                setTimer(timers.collectAll, collectAllDelay(nextRunDelay(), secondsToEnd));
                goHome();
            }
            return false;
        },

        /** Reads the end of the path from its page, once per page load. */
        rememberEndOnce(): void {
            if (isEndRemembered) return;
            isEndRemembered = true;
            readEnd();
        },

        showTimeLeftOnHomeTile(): void {
            showTimeLeftOnHomeTile({ ...homeTile, timer: timers.remaining, readEndAtSeconds: endAtSeconds.read });
        },

        /** Whether the status panel shows when "Collect all" looks again. */
        isTimeShown(): boolean {
            // The end of the path is known once its page was read; an unknown
            // end counts as running.
            const isRunning = () => getTimer(timers.remaining) === -1 || getSecondsLeft(timers.remaining) > 0;
            return ConfigHelper.getHHScriptVars(enabledVar, false)
                && collectAllEnabled.read()
                && getTimer(timers.collectAll) !== -1
                && isRunning();
        },
    };
}
