// ui.ts -- what the player sees of the season target: the button on the season
// page, the popup, the notice, the result and the status row.

import { nowMs } from "../../core/clock";
import type { GetText } from "../../core/feature/GetText";
import type { ScriptPopup } from "../../core/feature/ScriptPopup";
import { pInfoRow } from "../../core/pInfoRow";
import { masterEnabled } from "../../core/scheduler/autoLoopSwitch";
import { findById } from "../../game/elementById";
import { findFindOpponentsButton } from "../../game/seasonPage";
import { kobanReserve, spendingEnabled } from "../../mechanics/kobanReserve";
import { passRedsEnabled } from "../../mechanics/seasonArena";
import { dismissResult, endTarget, NOTICE_ID, startTarget } from "./act";
import { describeProgress, parseTarget, SEASON_TARGET_MAX } from "./decide";
import type { ResultReason, SeasonTargetState } from "./decide";
import { readKissPrice } from "./read";
import { readRunningTarget, storedTarget } from "./state";

/** The result notice's text for an end the player did not cause. */
const END_TEXT: Record<ResultReason, string> = {
    reached: 'seasonTargetEndReached',
    noKisses: 'seasonTargetEndNoKisses',
    spendOff: 'seasonTargetEndSpendOff',
    reserve: 'seasonTargetEndReserve',
    noOpponent: 'seasonTargetEndNoOpponent',
    unreadable: 'seasonTargetEndUnreadable',
};

/** How long a result stays up when nobody presses OK. */
const RESULT_SHOWN_MS = 30 * 60_000;

let stylesAdded = false;

/** The stored reason may be one this version does not know. */
function describeEnd(reason: ResultReason, getText: GetText): string {
    return getText(END_TEXT[reason] ?? 'seasonTargetEndReached');
}

/** Puts up the result of an ended target, or retires it. */
export function showResult(getText: GetText): void {
    const state = storedTarget.read();
    if (!state?.ended) return;
    if (nowMs() - state.ended.at >= RESULT_SHOWN_MS) {
        dismissResult();
        return;
    }
    renderNotice('done', getText('seasonTargetResult')
        .replace('{progress}', describeProgress(state, getText))
        .replace('{reason}', describeEnd(state.ended.reason, getText)), getText);
}

/** The progress row in the info box, or the result of the last target. */
export function renderStatusRow(getText: GetText): string {
    const state = storedTarget.read();
    if (!state) return '';
    const value = state.ended
        ? `${describeProgress(state, getText)} -- ${describeEnd(state.ended.reason, getText)}`
        : describeProgress(state, getText);
    return pInfoRow(getText('seasonTarget'), value);
}

/**
 * The button beside "Find Opponents" on the season page. Beside, not below:
 * the rewards recap (#HHSeasonRewards) hangs from the lower edge of that
 * button, and a block in the flow pushed the mojo bar down. To its right are
 * 122 px of the controls column free. Placed from the game button's own box on
 * every call, so a re-render of the page takes it along.
 */
export function showStartButton(getText: GetText, getTooltip: GetText, popup: ScriptPopup): void {
    const blue = findFindOpponentsButton();
    if (!blue) return;
    if (findById('hhSeasonTargetButton').length === 0) {
        addStyles();
        $(blue).closest("a").after(`<div class="tooltipHH" id="hhSeasonTargetButtonHolder">`
            + `<span class="tooltipHHtext">${getTooltip('seasonTarget')}</span>`
            + `<label class="myButton" id="hhSeasonTargetButton">${getText('seasonTarget')}</label></div>`);
        findById('hhSeasonTargetButton').on('click', () => showPopup(getText, popup));
    }
    findById('hhSeasonTargetButtonHolder').css({
        top: blue.offsetTop + 'px',
        left: (blue.offsetLeft + blue.offsetWidth + 8) + 'px',
        height: blue.offsetHeight + 'px',
    });
}

function showPopup(getText: GetText, popup: ScriptPopup): void {
    const t = (key: string) => esc(getText(key));
    const state = readRunningTarget();
    let body: string;
    if (state !== null) {
        body = `<p><b>${esc(describeProgress(state, getText))}</b></p>`
            + `<p class="hhstButtons"><label class="myButton" id="hhSeasonTargetCancel">${t('seasonTargetCancel')}</label></p>`;
    } else {
        const spendAllowed = spendingEnabled.read();
        const bank = kobanReserve.read() || 0;
        const price = readKissPrice();
        const notes: string[] = [];
        if (!masterEnabled.read()) notes.push(t('seasonTargetMasterOff'));
        if (passRedsEnabled.read()) notes.push(t('seasonTargetPassReds'));
        body = `<p>${t('seasonTargetExplain')}</p>`
            + `<p><label><input type="radio" name="hhstMode" value="wins" checked> ${t('seasonTargetModeWins')}</label><br>`
            + `<label><input type="radio" name="hhstMode" value="fights"> ${t('seasonTargetModeFights')}</label></p>`
            + `<p><label>${t('seasonTargetCount')} <input type="number" id="hhstCount" min="1" max="${SEASON_TARGET_MAX}" value="10" style="width:70px;"></label></p>`
            + `<p><label><input type="checkbox" id="hhstBuy"${spendAllowed ? '' : ' disabled'}> ${t('seasonTargetBuy')}</label><br>`
            + `<span class="hhstNote">${spendAllowed
                ? esc(getText('seasonTargetBuyNote').replace('{price}', String(Number.isFinite(price) ? price : '?')).replace('{bank}', String(bank)))
                : t('seasonTargetBuyOff')}</span></p>`
            + notes.map(n => `<p class="hhstWarn">${n}</p>`).join('')
            + `<p class="hhstButtons"><label class="myButton" id="hhSeasonTargetStart">${t('seasonTargetStart')}</label></p>`;
    }
    popup.open('HHSeasonTarget', getText('seasonTarget'), `<div id="hhSeasonTargetPopup">${body}</div>`);
    findById('hhSeasonTargetStart').on('click', () => {
        const target = parseTarget(String(findById('hhstCount').val()));
        if (target === null) {
            findById('hhstCount').css('border-color', 'red');
            return;
        }
        const mode = findById('hhSeasonTargetPopup').find('input[name=hhstMode]:checked').val() === 'fights'
            ? 'fights' : 'wins';
        startTarget(mode, target, findById('hhstBuy').is(':checked'));
        popup.close();
    });
    findById('hhSeasonTargetCancel').on('click', () => {
        popup.close();
        endTarget('cancelled', getText);
    });
}

/** The notice on every page the target works on, with Cancel. */
export function showNotice(state: SeasonTargetState, getText: GetText): void {
    renderNotice('run', getText('seasonTargetNotice').replace('{progress}', describeProgress(state, getText)), getText);
}

/** One notice, two kinds: a running target (Cancel) or a result (OK). */
function renderNotice(kind: 'run' | 'done', text: string, getText: GetText): void {
    addStyles();
    const notice = findById(NOTICE_ID);
    if (notice.length === 0 || notice.attr('data-kind') !== kind) {
        notice.remove();
        const label = getText(kind === 'run' ? 'seasonTargetCancel' : 'seasonTargetOk');
        $(document.body).append(`<div id="${NOTICE_ID}" data-kind="${kind}"><span class="hhSeasonTargetText"></span>`
            + `<label class="myButton" id="hhSeasonTargetNoticeButton">${label}</label></div>`);
        findById('hhSeasonTargetNoticeButton').on('click', () => {
            if (kind === 'run') endTarget('cancelled', getText);
            else dismissResult();
        });
    }
    findById(NOTICE_ID).find('.hhSeasonTargetText').text(text);
}

function addStyles(): void {
    if (stylesAdded) return;
    stylesAdded = true;
    // Blue, where the work pause is red: both stop the pipeline, but this
    // one is working. White on #1a5fb4 is about 6.4:1.
    GM_addStyle('#hhSeasonTarget{position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:6000;'
        + 'display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;'
        + 'max-width:calc(100vw - 32px);box-sizing:border-box;padding:5px 12px;border-radius:6px;'
        + 'background:#1a5fb4;border:1px solid #cfe0ff;box-shadow:0 2px 8px rgba(0,0,0,0.5);'
        + 'color:#fff;font-size:13px;font-weight:600;}'
        // The result: green, white text about 5.9:1.
        + '#hhSeasonTarget[data-kind=done]{background:#26734d;border-color:#d4f5e2;}'
        + '#hhSeasonTarget .myButton{margin:0;padding:2px 10px;font-size:12px;font-weight:normal;}'
        + '#hhSeasonTargetButtonHolder{position:absolute;margin:0;padding:0;z-index:5;}'
        + '#hhSeasonTargetButtonHolder .myButton{display:flex;align-items:center;justify-content:center;'
        + 'box-sizing:border-box;width:106px;height:100%;margin:0;padding:2px 4px;'
        + 'font-size:11px;line-height:12px;text-align:center;}'
        + '#hhSeasonTargetPopup{padding:10px;max-width:480px;font-size:13px;}'
        + '#hhSeasonTargetPopup p{margin:0 0 10px 0;}'
        + '#hhSeasonTargetPopup .hhstNote{color:#555;font-size:12px;}'
        + '#hhSeasonTargetPopup .hhstWarn{color:#b3261e;}'
        + '#hhSeasonTargetPopup .hhstButtons{text-align:center;margin-top:14px;}'
        + '#hhSeasonTargetPopup .hhstButtons .myButton{font-size:14px;padding:6px 22px;}');
}

function esc(value: string): string {
    return String(value).replace(/[&<>"]/g, c =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
}
