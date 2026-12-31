// ui.ts -- what the script shows for the season: the chances in the arena, the
// status row, the hidden claimed tiers, the reward recap, the time left on the
// home tile.

import { nowMs } from "../../core/clock";
import type { GetText } from "../../core/feature/defineFeature";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { findScoreIcons } from "../../game/seasonArenaPage";
import {
    findFindOpponentsButton, findOverviewSlot, findRewardPairs, findShownPairs, findShownTicks, fitRewardsRow,
    isClaimedHidden, SEASON_HALVES,
} from "../../game/seasonPage";
import { renderEnergyRow } from "../../mechanics/energyRow";
import { showTimeLeftOnHomeTile } from "../../mechanics/homeTileTimer";
import { countOpenRewards, showRewardsRecap } from "../../mechanics/rewardsRecap";
import { addArenaStyle, chooseArenaOpponent } from "../../mechanics/seasonArena";
import { chooseOpponent } from "./decide";
import { isBoosterMissing, isPassOwned, readOpponentChoice } from "./read";
import {
    displayPowerCalc, kissRunThreshold, kissThreshold, maxTierEnabled, maxTierNumber, seasonEnabled, seasonEndAtSeconds,
} from "./state";

const RECAP_ID = 'HHSeasonRewards';

// Once per page load. A flag and not callItOnce around the shared simulation:
// the fight uses the same one and must keep getting its result (#1722).
let isPreviewShown = false;

/** Shows the chances in the arena without fighting. */
export function showChosenOpponent(): void {
    if (findScoreIcons().length >= 3 || isPreviewShown) return;
    isPreviewShown = true;
    addArenaStyle();
    if (displayPowerCalc.read()) {
        void chooseArenaOpponent(opponents => chooseOpponent(opponents, readOpponentChoice()));
    } else if (debugEnabled.read()) {
        logHHAuto("Auto season : Display power calc is disabled, not simulating fight.");
    }
}

export function renderStatusRow(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledSeason", false) || !seasonEnabled.read()) return "";

    return renderEnergyRow({
        titleId: "autoSeasonTitle",
        energy: "kiss",
        timer: "nextSeasonTime",
        threshold: kissThreshold.read(),
        runThreshold: kissRunThreshold.read(),
        isBoosterMissing: isBoosterMissing(),
        ...(maxTierEnabled.read() && { maxTier: maxTierNumber.read() }),
    }, getText);
}

/** Hides the tiers of which everything the player can claim is claimed. */
export function hideClaimedRewards(): void {
    if (isClaimedHidden()) return;

    const pairs = findShownPairs();
    const ticksNeeded = isPassOwned() ? 2 : 1;
    let isModified = false;
    for (const pair of pairs) {
        if (findShownTicks(pair).length >= ticksNeeded) {
            pair.style.display = "none";
            pair.classList.add('HHaHidden');
            isModified = true;
        }
    }
    if (isModified) fitRewardsRow();
}

/**
 * Below "Find Opponents", left-aligned with it. From the button's layout
 * box on every call, as the season target places its button, so a
 * re-render of the page takes the recap along.
 */
function placeRewardsBox(box: HTMLElement | undefined): void {
    const findOpponents = findFindOpponentsButton();
    const container = box?.offsetParent;
    if (!box || !findOpponents || !container) return;
    let top = findOpponents.offsetHeight;
    let left = 0;
    let element: Element | null = findOpponents;
    while (element instanceof HTMLElement && element !== container) {
        top += element.offsetTop;
        left += element.offsetLeft;
        element = element.offsetParent;
    }
    if (element !== container) return;
    box.style.top = (top + 6) + 'px';
    box.style.left = left + 'px';
}

/**
 * The unclaimed-rewards recap. It hangs from the lower edge of "Find
 * Opponents", folded to its title, and opens downwards, so it does not cover
 * the button.
 */
export function showRewardsBox(getText: GetText): void {
    try {
        if (findById(RECAP_ID).length <= 0) {
            const counts = countOpenRewards(findRewardPairs(), SEASON_HALVES.free,
                isPassOwned() ? SEASON_HALVES.paid : "");
            showRewardsRecap(findOverviewSlot(), RECAP_ID, counts, getText('rewardsToCollectTitle'));
            const types = findById(RECAP_ID).find('.slot').length;
            if (types > 0) findById(RECAP_ID).find('h1').append(` (${types})`);
        }
        placeRewardsBox(findById(RECAP_ID).get(0));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const errName = err instanceof Error ? err.name : 'Error';
        logHHAuto(`ERROR in display Season rewards: ${errName}, ${message}`);
    }
}

export function showTimeLeftOnTile(): void {
    showTimeLeftOnHomeTile({
        tile: "season",
        badgeId: "HHAutoSeasonTimer",
        otherBadgeId: "scriptSeasonTime",
        timer: "SeasonRemainingTime",
        // Not an end that is over: the next season has its own, read on its page.
        readEndAtSeconds: () => {
            const endAtSeconds = seasonEndAtSeconds.read();
            return endAtSeconds !== undefined && endAtSeconds > nowMs() / 1000 ? endAtSeconds : undefined;
        },
    });
}
