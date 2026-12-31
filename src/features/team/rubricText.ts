// rubricText.ts -- the progress and the result of a rubric, as the team popup
// shows them.

import type { GetText } from "../../core/feature/GetText";
import { formatChange, renderBreakdown } from "./breakdownText";
import type { HexagonComparison, OpponentSummary, RubricResult } from "./calculateRubric";
import type { TieBreakResult } from "./gearTieBreak";
import { SAME_SCORE } from "./girlRating";
import type { Rubric, RubricProgress } from "./rubric";
import type { Forecast } from "./rubricPool";
import type { TeamScore } from "./rubricScore";
import { getGirlName, indexGirls, pickGirls, type GirlData } from "./teamGirl";
import { teamKey } from "./teamModel";
import { traitLine } from "./traits";
import { renderWhyNotField } from "./whyNotText";

export function renderProgress(progress: RubricProgress, getText: GetText): string {
    switch (progress.step) {
        case "readingHarem":
            return getText("teamSelReadingHarem").replace("{page}", String(progress.page));
        case "readingGear":
            return getText("teamSelReadingGear");
        default:
            return getText(progress.step === "measuring" ? "teamSelMeasuring" : "teamSelSimulating")
                .replace("{done}", String(progress.done)).replace("{total}", String(progress.total));
    }
}

export function renderResult(rubric: Rubric, result: RubricResult, hexagons: number[], getText: GetText): string {
    const { best, comparison, girls } = result;
    // The tie-break line names swaps against the calculation's own pick. When
    // the hexagons already hold the proposed girls, those swaps are done, and
    // the line would ask for them again.
    const tieLine = result.tie && teamKey(best.ids) !== teamKey(hexagons) ? renderTie(result.tie, girls, getText) : "";
    // The hexagons against the proposal, split by cause: the question a player
    // with a hand-built team asks first.
    const hexagonLine = comparison
        ? `<div class="tsSub">${renderBreakdown("teamSelHexBreakdown", comparison.breakdown, getText)}</div>` : "";
    return renderSources(result, getText)
        + `<div>${renderHeadline(best, getText)}${renderGain(result, tieLine !== "", getText)}</div>`
        + hexagonLine
        + `<div class="tsSub">${renderCaracs(best, getText)} &middot; ${result.candidateCount} ${getText("teamSelCandidates")}</div>`
        + renderModelNote(rubric, getText)
        + tieLine
        + `<div>${renderTeam(result, hexagons, getText)}</div>`
        + renderWhyNotField(rubric.id, result, getText);
}

/** What the result rests on besides the girls: the opponent list, the coming blessings. */
function renderSources({ opponents, forecast }: RubricResult, getText: GetText): string {
    const sources = [
        opponents ? renderOpponents(opponents, getText) : "",
        forecast ? renderForecast(forecast, getText) : "",
    ].filter((text) => text).join(" &middot; ");
    return sources ? `<div class="tsSub">${sources}</div>` : "";
}

function renderOpponents({ openFights, opponents, ageMinutes }: OpponentSummary, getText: GetText): string {
    return getText("teamSelSnapshot")
        .replace("{fights}", String(openFights))
        .replace("{opponents}", String(opponents))
        .replace("{minutes}", String(ageMinutes));
}

function renderForecast({ conditions, unresolved, startsInSec }: Forecast, getText: GetText): string {
    const parts = [conditions.map(({ text, percent }) => `${text} +${percent} %`).join(", ") || "--"];
    if (startsInSec > 0) {
        const hours = Math.floor(startsInSec / 3600);
        parts.push(getText("teamSelChangeIn")
            .replace("{d}", String(Math.floor(hours / 24))).replace("{h}", String(hours % 24)));
    }
    if (unresolved.length > 0) {
        parts.push(`<span class="tsWarn">${getText("teamSelUnresolved")}: ${unresolved.join(", ")}</span>`);
    }
    return parts.join(" &middot; ");
}

function renderHeadline({ score, winChance }: TeamScore, getText: GetText): string {
    if (winChance === null) return getText("teamSelEff").replace("{eff}", score.toExponential(3));
    return getText("teamSelPoints")
        .replace("{points}", score.toFixed(0)).replace("{win}", `${(winChance * 100).toFixed(1)} %`);
}

/**
 * As strong as the hexagons but other girls: only the gear tie-break makes
 * that, and then applying it is worth something. The bar is the one of the
 * reasons under the girls (SAME_SCORE), so the headline never says "no better"
 * above a girl shown as stronger.
 */
function renderGain({ best, hexagonScore }: RubricResult, hasTieLine: boolean, getText: GetText): string {
    if (!hexagonScore?.score || hexagonScore.score < 0) return "";
    const gain = best.score / hexagonScore.score - 1;
    if (gain > SAME_SCORE) return ` <span class="tsGood">(${formatChange(gain)} ${getText("teamSelVsCurrent")})</span>`;
    return hasTieLine
        ? ` <span class="tsGood">(${getText("teamSelSameMoreResonance")})</span>`
        : ` <span class="tsSub">(${getText("teamSelIsCurrent")})</span>`;
}

function renderCaracs({ caracs }: TeamScore, getText: GetText): string {
    return `${getText("teamSelDamage")} ${Math.round(caracs.damage).toLocaleString()} &middot; `
        + `${getText("teamSelEgo")} ${Math.round(caracs.ego).toLocaleString()} &middot; `
        + `${getText("teamSelDefense")} ${Math.round(caracs.defense).toLocaleString()}`;
}

/**
 * Every rubric scores the girls without today's gear and skills; next week and
 * full development also change their blessings or level.
 */
function renderModelNote({ week, possible }: Rubric, getText: GetText): string {
    const model = week === "next" || possible ? ` ${getText("teamSelModelNote")}` : "";
    return `<div class="tsSub">${getText("teamSelSkillNote")}${model}</div>`;
}

function renderTie({ swaps, before, after }: TieBreakResult, girls: GirlData[], getText: GetText): string {
    const swapped = swaps
        .map(({ position, from, to }) => `${position + 1}. ${getGirlName(girls, from)} &rarr; ${getGirlName(girls, to)}`)
        .join(", ");
    return `<div class="tsGood">${getText("teamSelGearTie")
        .replace("{before}", String(before.matches)).replace("{after}", String(after.matches))
        .replace("{swaps}", swapped)}</div>`;
}

/** The proposed girls, leader first; those the hexagons do not hold stand out. */
function renderTeam({ best, girls, comparison }: RubricResult, hexagons: number[], getText: GetText): string {
    const reasons = comparison ? renderReasons(comparison, girls, getText) : new Map<number, string>();
    const labels = { eyes: getText("teamSelTraitEyes"), hair: getText("teamSelTraitHair") };
    const renderSubLine = (text: string | undefined) => (text ? `<br/><span class="tsSub tsTraits">${text}</span>` : "");
    return pickGirls(indexGirls(girls), best.ids).map((girl, index) => {
        const label = `${index === 0 ? "&#9733; " : ""}${girl.name} <span class="tsSub">(${girl.element}, ${girl.rarity})</span>`;
        return (hexagons.includes(girl.id_girl) ? label : `<b class="tsGood">${label}</b>`)
            + renderSubLine(traitLine(girl, labels))
            + renderSubLine(reasons.get(girl.id_girl));
    }).join("<br/>");
}

/**
 * Why each proposed girl the hexagons do not hold is in: the hexagon girl she
 * replaces, and what she brings over her, split by cause. A girl of the same
 * strength says so -- she is the gear tie-break's.
 */
function renderReasons({ replacements }: HexagonComparison, girls: GirlData[], getText: GetText): Map<number, string> {
    return new Map(replacements.map(({ inId, outId, gain }) => {
        const text = Math.abs(gain.total) <= SAME_SCORE
            ? getText("teamSelReplacesEqual")
            : renderBreakdown("teamSelReplaces", gain, getText);
        return [inId, text.replace("{girl}", getGirlName(girls, outId))];
    }));
}
