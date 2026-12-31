// act.ts -- claims the tiers, the rank rewards and the free card of the
// seasonal event.

import { logHHAuto } from "../../core/log/log";
import { randomInterval } from "../../core/random";
import { randomPause } from "../../core/randomPause";
import { resumeAutoLoop } from "../../core/scheduler/autoLoopResume";
import { autoLoopEnabled } from "../../core/scheduler/autoLoopSwitch";
import { checkTimer, getSecondsLeft, setTimer } from "../../core/timers/timers";
import { waitForGameAnswer } from "../../game/ajaxTracker";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getHHVars } from "../../game/gameVars";
import { gotoPage } from "../../game/PageNavigationService";
import { getPage } from "../../game/PageHelper";
import {
    findCardsTab, findEventRankTab, findFreeCardButtons, findTierClaimButton, findTiersToClaim, findTopRankTab,
    isTwoRowTrack, readTimeToEndText, SEASONAL_HALVES, SEASONAL_ONE_ROW_HALVES,
} from "../../game/seasonalPage";
import { convertTimeToInt } from "../../game/timerText";
import { collectAllDelay, isFinalWindowOpen } from "../../mechanics/collectAllWindow";
import { closeRewardPopupIfAny } from "../../mechanics/rewardPopup";
import { claimInTurn, pickTier } from "../../mechanics/rewardTrack";
import { isEventActive, isPassOwned, readSecondsToRankReset } from "./read";
import { seasonalCollectables, seasonalCollectAllEnabled, seasonalCollectEnabled } from "./state";
import { removeCollectAllButtonIfNeeded } from "./ui";

// Once per page load: after the page handler has read the end, a collect
// run does not read it again.
let isEndRemembered = false;

const isOnEventPage = () => getPage() === ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent");
const nextRunDelay = () => ConfigHelper.getHHScriptVars("maxCollectionDelay") + randomInterval(60, 180);
const goHome = () => gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));

function goToEventPage(): void {
    logHHAuto("Switching to SeasonalEvent screen.");
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDSeasonalEvent"));
}

function readEnd(): void {
    const timeToEnd = readTimeToEndText();
    if (timeToEnd !== null) setTimer("SeasonalEventRemainingTime", Number(convertTimeToInt(timeToEnd)));
}

/** Reads the end of the event from its page, once per page load. */
export function rememberEndOnce(): void {
    if (isEndRemembered) return;
    isEndRemembered = true;
    readEnd();
}

/** Goes to the page and claims tiers there. True while the script is busy with it. */
export function collectRewards(manualCollectAll = false): boolean {
    if (!isOnEventPage()) {
        if (isEventActive()) {
            goToEventPage();
            return true;
        }
        // Only the game's globals are read here, no page is loaded, so an
        // hourly look costs nothing and finds a new event on its first day.
        logHHAuto("No SeasonalEvent active.");
        setTimer('nextSeasonalEventCollectTime', randomInterval(3600, 4200));
        setTimer('nextSeasonalEventCollectAllTime', randomInterval(3600, 4200));
        return false;
    }

    try {
        if (!isEndRemembered) readEnd();
        const isTwoRow = isTwoRowTrack();
        const secondsToEnd = getSecondsLeft("SeasonalEventRemainingTime");
        const needToCollect = checkTimer('nextSeasonalEventCollectTime') && seasonalCollectEnabled.read();
        // Inside the final window the sweep runs on every visit; the collect-all
        // timer only schedules the script's own visit. The collect round may
        // arrive seconds before that timer runs out and would push it back 6 h.
        const needToCollectAllBeforeEnd = isFinalWindowOpen(secondsToEnd) && seasonalCollectAllEnabled.read();
        if (secondsToEnd <= 0 && seasonalCollectAllEnabled.read() && checkTimer('nextSeasonalEventCollectAllTime')) {
            logHHAuto("SeasonalEvent end unknown, not collecting all.");
            // Left run out, this timer would start the block again on every tick.
            setTimer('nextSeasonalEventCollectAllTime', nextRunDelay());
        }

        if (!needToCollect && !needToCollectAllBeforeEnd && !manualCollectAll) return false;

        if (needToCollect) logHHAuto("Checking SeasonalEvent for collectable rewards.");
        if (needToCollectAllBeforeEnd) logHHAuto("Going to collect all SeasonalEvent rewards.");
        if (manualCollectAll) logHHAuto("Going to collect all SeasonalEvent rewards after collect all button usage.");
        logHHAuto("setting autoloop to false");
        autoLoopEnabled.write(false);

        const buttonsToCollect = findButtonsToCollect(isTwoRow, needToCollectAllBeforeEnd || manualCollectAll);
        const finish = () => {
            // The player stays on the page after the button; no page change
            // starts the loop again there.
            if (manualCollectAll) resumeAutoLoop();
            else goHome();
            removeCollectAllButtonIfNeeded();
        };

        if (buttonsToCollect.length > 0) {
            claimInTurn(buttonsToCollect, () => {
                logHHAuto("SeasonalEvent collection finished.");
                setTimer('nextSeasonalEventCollectTime', nextRunDelay());
                finish();
            });
            return true;
        }
        logHHAuto("No SeasonalEvent reward to collect.");
        setTimer('nextSeasonalEventCollectTime', nextRunDelay());
        setTimer('nextSeasonalEventCollectAllTime', collectAllDelay(nextRunDelay(), secondsToEnd));
        finish();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const errName = err instanceof Error ? err.name : 'Error';
        logHHAuto(`ERROR: Can't collect rewards retry later: ${errName}, ${message}`);
        setTimer('nextSeasonalEventCollectTime', nextRunDelay());
        // Left run out, this timer would start the block again on every tick.
        setTimer('nextSeasonalEventCollectAllTime',
            collectAllDelay(nextRunDelay(), getSecondsLeft("SeasonalEventRemainingTime")));
        resumeAutoLoop();
    }
    return false;
}

function findButtonsToCollect(isTwoRow: boolean, collectAnyway: boolean): HTMLElement[] {
    const rewardsToCollect = seasonalCollectables.read();
    const halves = isTwoRow ? SEASONAL_HALVES : SEASONAL_ONE_ROW_HALVES;
    const isPassPaid = isTwoRow && isPassOwned();

    const buttonsToCollect: HTMLElement[] = [];
    for (const tier of findTiersToClaim(isTwoRow)) {
        const button = findTierClaimButton(tier);
        if (pickTier(tier, halves, isPassPaid, rewardsToCollect, collectAnyway, button.getAttribute("tier"))) {
            buttonsToCollect.push(button);
        }
    }
    return buttonsToCollect;
}

export async function collectRankRewards(): Promise<boolean> {
    if (isOnEventPage()) {
        const isTwoRow = isTwoRowTrack();
        const topRank = findTopRankTab();
        const eventRank = findEventRankTab();
        if (!isTwoRow && topRank.length === 0 && eventRank.length === 0) {
            logHHAuto('Not Mega Event');
            setTimer('nextMegaEventRankCollectTime', 604800); // 1 week delay
            return false;
        } else if (topRank.length > 0 || eventRank.length > 0) {
            logHHAuto('Not Mega Event but rank tab exist');
        }
        logHHAuto('Collect Mega Event Rank Rewards');
        // switch tabs. Each tab loads its board with a `leaderboard`
        // request; the rank timer is read from it. Measured with the
        // server answering after 3 s: read after a fixed pause, the timer
        // was missing and the next visit came after 7 h instead of the
        // 2 d 23 h left.
        if (topRank.length > 0) {
            topRank.trigger("click");
            await waitForGameAnswer();
        }
        await randomPause(400, 600);
        closeRewardPopupIfAny();
        if (eventRank.length > 0) {
            eventRank.trigger("click");
            await waitForGameAnswer();
        }
        await randomPause(400, 600);
        closeRewardPopupIfAny();

        setTimer('nextMegaEventRankCollectTime', readSecondsToRankReset() + randomInterval(3600, 4000));
    } else if (isEventActive()) {
        goToEventPage();
        return true;
    } else {
        logHHAuto("No SeasonalEvent active.");
        setTimer('nextMegaEventRankCollectTime', 604800); // 1 week delay
    }
    return false;
}

export async function collectFreeCard(): Promise<boolean> {
    // mega_event_data only exists on the SeasonalEvent page itself (live
    // verified: undefined on /home.html, defined on /seasonal.html), so
    // the "already collected" shortcut can only be evaluated once we're
    // actually there -- checking it before the page test made getHHVars
    // log a spurious "not found" and silently disabled the shortcut for
    // every call that started from another page.
    if (isOnEventPage()) {
        const cardsOwned = getHHVars('mega_event_data.cards') as string | string[] | null;
        if (cardsOwned && cardsOwned.indexOf('1') >= 0) {
            logHHAuto(`Free cards already collected (${cardsOwned}), wait for next seasonal event`);
            setTimer('nextSeasonalCardCollectTime', getSecondsLeft("SeasonalEventRemainingTime") + randomInterval(3600, 4000));
            return false;
        }

        const cardTabs = findCardsTab();
        if (cardTabs.length > 0) {
            logHHAuto('Collect free cards from Seasonal Event');
            // switch tabs
            cardTabs.trigger("click");
            await randomPause(400, 600);

            const freeCardClaimButton = findFreeCardButtons();
            if (freeCardClaimButton.length > 0) freeCardClaimButton.trigger("click");
            await randomPause(400, 600);
            closeRewardPopupIfAny(); // Close card popup
            await randomPause(400, 600);
            closeRewardPopupIfAny(); // Close card reward popup
            if (freeCardClaimButton.length > 1) {
                logHHAuto('There is still free cards to collect, try again');
                freeCardClaimButton.trigger("click");
                await randomPause(400, 600);
                closeRewardPopupIfAny();
            }
        }

        setTimer('nextSeasonalCardCollectTime', getSecondsLeft("SeasonalEventRemainingTime") + randomInterval(3600, 4000));
    } else if (isEventActive()) {
        goToEventPage();
        return true;
    } else {
        logHHAuto("No SeasonalEvent active.");
        setTimer('nextSeasonalCardCollectTime', 604800); // 1 week delay
    }
    return false;
}
