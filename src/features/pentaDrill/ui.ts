// ui.ts -- what the script shows for the penta drill: the mark on the chosen
// opponent, the reward recap, the status row.

import type { GetText } from "../../core/feature/defineFeature";
import { POWER_CALC_IMAGES } from "../../core/images";
import { debugEnabled } from "../../core/log/debugMode";
import { logHHAuto } from "../../core/log/log";
import { pInfoRow } from "../../core/pInfoRow";
import { ConfigHelper } from "../../game/ConfigHelper";
import { findById } from "../../game/elementById";
import { readPentaDrillOpponents } from "../../game/pageData";
import { findOpenTiers, findOpponentCard, findOverviewSlot, PENTA_DRILL_HALVES } from "../../game/pentaDrillPage";
import type { KKPentaDrillOpponents } from "../../game/types/KKPentaDrillOpponents";
import { renderEnergyRow } from "../../mechanics/energyRow";
import { LAST_LEVEL, readRefusal } from "../../mechanics/girlAwakening";
import { countOpenRewards, showRewardsRecap } from "../../mechanics/rewardsRecap";
import { chooseWeakestOpponent, countWithoutXp } from "./decide";
import { isBoosterMissing, isPassOwned } from "./read";
import { drillRunThreshold, drillThreshold, pentaDrillEnabled, teamXp, xpTrainingEnabled } from "./state";

const RECAP_ID = 'HHPentaDrillRewards';

let isMarkStyleAdded = false;

function addMarkStyle(): void {
    if (isMarkStyleAdded) return;
    isMarkStyleAdded = true;
    GM_addStyle('#powerLevelScouterChosen {'
        + 'position: absolute;'
        + 'top: 10.7rem;'
        + 'left: 15rem;'
        + 'width: 25px;}'
    );
}

/** Chooses the opponent in the arena and marks it; undefined when there is none. */
export function chooseAndMarkOpponent(): KKPentaDrillOpponents | undefined {
    try {
        const opponent = chooseWeakestOpponent(readPentaDrillOpponents() ?? []);
        if (opponent === undefined) {
            logHHAuto("PentaDrill : no opponents available to choose from.");
            return undefined;
        }
        if (debugEnabled.read()) {
            logHHAuto(`Lowest Penta drill opponent is ${opponent.player.nickname} with power ${opponent.player.total_power}`);
        }
        const card = findOpponentCard(opponent.player?.id_fighter);
        addMarkStyle();
        card.append(`<img id="powerLevelScouterChosen" src=${POWER_CALC_IMAGES.chosen}>`);
        return opponent;
    } catch (err) {
        logHHAuto("Catched error : Could not choose Penta drill opponent : " + err);
    }
    return undefined;
}

export function showRewardsBox(getText: GetText): void {
    try {
        if (findById(RECAP_ID).length > 0) return;
        const counts = countOpenRewards(findOpenTiers(), PENTA_DRILL_HALVES.free,
            isPassOwned() ? PENTA_DRILL_HALVES.paid : "");
        showRewardsRecap(findOverviewSlot(), RECAP_ID, counts, getText('rewardsToCollectTitle'));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR in display PentaDrill rewards: ${message}`);
    }
}

export function renderStatusRow(getText: GetText): string {
    if (!ConfigHelper.getHHScriptVars("isEnabledPentaDrill", false) || !pentaDrillEnabled.read()) return "";

    const energyRow = renderEnergyRow({
        titleId: "autoPentaDrillTitle",
        energy: "drill",
        timer: "nextPentaDrillTime",
        threshold: drillThreshold.read(),
        runThreshold: drillRunThreshold.read(),
        isBoosterMissing: isBoosterMissing(),
    }, getText);
    return energyRow + renderXpRow(getText);
}

/** Who gains experience, as of the last visit of the pre-battle page. */
function renderXpRow(getText: GetText): string {
    const girls = teamXp.read();
    if (!xpTrainingEnabled.read() || !girls) return "";
    const { gaining, atCap, finished } = girls;

    let value = `${gaining}/${gaining + countWithoutXp(girls)} ${getText("pentaDrillXpGaining")}`;
    if (atCap.length > 0) value += `, ${atCap.length} ${getText("pentaDrillXpBlocked")}`;
    if (finished.length > 0) value += `, ${finished.length} ${getText("pentaDrillXpFinished")}`;
    const reasons = [
        ...atCap.map((girl) => `${girl.name}: ${readRefusal(girl)?.text || `${getText("pentaDrillXpCap")} ${girl.cap}`}`),
        ...finished.map((name) => `${name}: ${getText("pentaDrillXpFinished")} (${LAST_LEVEL})`),
    ];
    return pInfoRow(getText("pentaDrillXpRow"), value, {
        style: atCap.length > 0 ? "color:orange!important;" : "",
        title: reasons.join("\n"),
    });
}
