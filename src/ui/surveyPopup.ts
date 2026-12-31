// surveyPopup.ts -- asks the player to share which settings are in use, so
// that unused features can be removed.
//
// It opens on its own only in SURVEY_VERSION (versionPopup.ts), and at any
// time from the button in the menu. The player shares the answers through a
// Google Form or copies them. For each setting they only say on, off, default
// or changed; besides that the script version, the site, the day and the block
// order. No personal data is collected.
//
// The hash of the last answers sent is stored. The same answers are not sent
// again; the player is thanked all the same, so as not to reveal the check.
import { nowMs } from "../core/clock";
import { logHHAuto } from "../core/log/log";
import { chosenBlockOrder } from "../core/scheduler/blockState";
import { defineState } from "../core/state/defineState";
import { readSettingTexts } from "../core/state/settingTexts";
import type { SettingText } from "../core/state/settingTexts";
import { STATE_KEY_PREFIX } from "../core/state/stateRegistry";
import { numberType, textType } from "../core/state/stateTypes";
import { readHostName } from "../game/pageLoad";
import { fillHHPopUp, maskHHPopUp } from "./HHPopup";
import { closeForThisVersion, countReminder, countRemindersLeft, isVersionPopupDue } from "./versionPopup";
import type { VersionPopup } from "./versionPopup";

/** The version the survey opens in on its own, "0" for none. */
const SURVEY_VERSION: string = "0";

const FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSe1_iM197Xfq2kEKR2jBA64_r28BpOerTlMywVfMEmsvXvDMQ/formResponse';
const FORM_FIELD = 'entry.875507092';

const surveyPopup: VersionPopup = {
    version: SURVEY_VERSION,
    maxReminders: 3,
    closedInVersion: defineState({ key: "Temp_surveyShown", kind: "persistent", type: textType, default: "0" }),
    reminderCount: defineState({ key: "Temp_surveyDismissCount", kind: "persistent", type: numberType, default: 0 }),
};

const lastSentHash = defineState({ key: "Temp_surveyLastHash", kind: "persistent", type: textType });

export function isSurveyDue(): boolean {
    return isVersionPopupDue(surveyPopup);
}

export function showSurvey(): void {
    fillSurvey(buildQuestion());
    const answers = buildAnswers();
    $('#surveyShareAnon').off('click').on('click', () => sendAnswers(answers));
    $('#surveyCopy').off('click').on('click', () => copyAnswers(answers));
    $('#surveyRemind').off('click').on('click', (event) => {
        event.preventDefault();
        remindLater();
    });
    $('#surveyDismiss').off('click').on('click', (event) => {
        event.preventDefault();
        dismiss();
    });
}

function buildAnswers(): string {
    const blockOrder = chosenBlockOrder.read() ?? [];
    return [
        `HHAuto Settings Survey`,
        `Version: ${GM.info.script.version}`,
        `Site: ${readHostName()}`,
        `Date: ${new Date(nowMs()).toISOString().split('T')[0]}`,
        `---`,
        // Sorted, because the hash of the answers must not change with the
        // order of the settings.
        ...readSettingTexts().map(describeSetting),
        `PipelineOrder: ${blockOrder.length > 0 ? blockOrder.join(',') : "DEFAULT"}`,
    ].join('\n');
}

function describeSetting({ key, text, defaultText, isSwitch }: SettingText): string {
    const name = key.slice(STATE_KEY_PREFIX.length).replace(/^(Setting_|Temp_)/, "");
    const isDefault = text === defaultText;
    if (!isSwitch) return `${name}: ${isDefault ? "DEFAULT" : "CHANGED"}`;
    const position = text === "true" ? "ON" : "OFF";
    return `${name}: ${isDefault ? `DEFAULT (${position})` : position}`;
}

/** GM_xmlhttpRequest, because the form does not allow requests from other sites. */
function sendAnswers(answers: string): void {
    // Without the date, which changes daily.
    const hash = hashText(answers.split('\n').filter((line) => !line.startsWith('Date:')).join('\n'));
    if (lastSentHash.read() === hash) {
        logHHAuto("Settings survey skipped: settings unchanged since last submission.");
        closeForThisVersion(surveyPopup);
        showThankYou();
        return;
    }

    GM_xmlhttpRequest({
        method: 'POST',
        url: FORM_URL,
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
        },
        data: `${FORM_FIELD}=${encodeURIComponent(answers)}`,
        onload: (response: { status: number }) => {
            if (response.status === 200) {
                logHHAuto("Settings survey submitted successfully via Google Form.");
                lastSentHash.write(hash);
                closeForThisVersion(surveyPopup);
                showThankYou();
            } else {
                logHHAuto("Settings survey submission failed: " + response.status);
                showError();
            }
        },
        onerror: () => {
            logHHAuto("Settings survey submission error.");
            showError();
        }
    });
}

function copyAnswers(answers: string): void {
    GM_setClipboard(answers, 'text');
    logHHAuto("Settings survey data copied to clipboard.");
    closeForThisVersion(surveyPopup);
    showCopied();
}

function remindLater(): void {
    logHHAuto(`Settings survey postponed (${countReminder(surveyPopup)}).`);
    maskHHPopUp();
}

function dismiss(): void {
    closeForThisVersion(surveyPopup);
    logHHAuto("Settings survey permanently dismissed.");
    maskHHPopUp();
}

/** djb2. Not cryptographic, it only shows whether the answers have changed. */
function hashText(text: string): string {
    let hash = 5381;
    for (let i = 0; i < text.length; i++) {
        hash = ((hash << 5) + hash) + text.charCodeAt(i);
        hash = hash & hash; // to a 32-bit integer
    }
    return String(hash >>> 0);
}

function fillSurvey(content: string): void {
    fillHHPopUp("settingsSurvey", "HHAuto Settings Survey", content);
}

function buildQuestion(): string {
    const left = countRemindersLeft(surveyPopup);
    return '<div style="padding:10px; max-width:500px; color:#333;">'
        + '<p style="margin-bottom:10px;">Help us improve HHAuto! We\'d like to know which settings you actually use so we can optimize the script.</p>'
        + '<p style="margin-bottom:10px; font-size:11px;">This is <b>completely anonymous</b> — we only collect ON/OFF status of settings, your script version, and site name. No personal data or IDs.</p>'
        + '<p style="margin-bottom:10px; font-size:11px; padding:6px; background:#fff3cd; border:1px solid #ffc107; border-radius:4px;"><b>Note:</b> Tampermonkey may ask for permission to send data. Temporary or one-time rights are sufficient — no need to grant permanent ones.</p>'
        + '<div style="display:flex; flex-direction:column; gap:8px; margin-top:15px;">'
        +   '<label class="myButton" id="surveyShareAnon" style="text-align:center; cursor:pointer; padding:8px;">&#x1f4e4; Share anonymously (Google Form)</label>'
        +   '<label class="myButton" id="surveyCopy" style="text-align:center; cursor:pointer; padding:8px;">&#x1f4cb; Copy to clipboard</label>'
        + '</div>'
        + '<div style="display:flex; justify-content:space-between; margin-top:15px; font-size:11px;">'
        +   (left > 0
                ? '<a id="surveyRemind" href="#" style="color:#666;">Remind me later (' + left + ' left)</a>'
                : '<span></span>')
        +   '<a id="surveyDismiss" href="#" style="color:#999;">Don\'t ask again</a>'
        + '</div>'
        + '</div>';
}

function showThankYou(): void {
    fillSurvey('<div style="padding:10px; color:#333; text-align:center;">'
        + '<p style="font-size:16px; margin-bottom:10px;">&#x2705; Thank you!</p>'
        + '<p>Your settings have been submitted anonymously. This helps us make HHAuto better!</p>'
        + '</div>');
}

function showCopied(): void {
    fillSurvey('<div style="padding:10px; color:#333; text-align:center;">'
        + '<p style="font-size:16px; margin-bottom:10px;">&#x1f4cb; Copied!</p>'
        + '<p>Your settings data has been copied to the clipboard. You can paste it anywhere you like (e.g. a GitHub issue or discussion).</p>'
        + '</div>');
}

function showError(): void {
    fillSurvey('<div style="padding:10px; color:#333; text-align:center;">'
        + '<p style="font-size:16px; margin-bottom:10px;">&#x274c; Submission failed</p>'
        + '<p>Something went wrong. Please try the clipboard option instead.</p>'
        + '<div style="margin-top:10px;">'
        +   '<label class="myButton" id="surveyErrorCopy" style="text-align:center; cursor:pointer; padding:8px;">&#x1f4cb; Copy to clipboard</label>'
        + '</div>'
        + '</div>');
    const answers = buildAnswers();
    $('#surveyErrorCopy').off('click').on('click', () => copyAnswers(answers));
}
