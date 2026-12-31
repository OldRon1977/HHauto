// newsPopup.ts -- the "What's New" popup: breaking changes, reset settings and
// new features the player should know about.
//
// To show it for a release, set NEWS_VERSION, NEWS_TITLE and NEWS_CONTENT.
// When it opens and for how long is in versionPopup.ts.
import { logHHAuto } from "../core/log/log";
import { defineState } from "../core/state/defineState";
import { numberType, textType } from "../core/state/stateTypes";
import { fillHHPopUp, maskHHPopUp } from "./HHPopup";
import { closeForThisVersion, countReminder, countRemindersLeft, isVersionPopupDue } from "./versionPopup";
import type { VersionPopup } from "./versionPopup";

/** "Remind me later" is offered this often. Infinity: until the player closes the popup. */
const MAX_REMINDERS: number = 3;

// Must equal the released version exactly: a mismatch means the popup silently
// never appears, and adding a paragraph without moving this number changes
// nothing on screen. If the release number changes, change it here and in the
// title too. "0" switches the popup off.
export const NEWS_VERSION: string = "8.29.0";

const NEWS_TITLE = "HHAuto v8.29.0";

const NEWS_CONTENT = `
  <div style="padding:10px; max-width:520px; color:#333;">

    <p style="font-size:15px; font-weight:bold; margin-bottom:6px; color:#c60;">Team optimization: why this girl?</p>
    <p style="margin:0 0 10px 0;">The <b>Team optimization</b> popup now explains its proposals.</p>
    <ul style="margin:0 0 10px 18px; padding:0;">
      <li style="margin-bottom:6px;"><b>Why she is in</b> &mdash; under every proposed girl that is not in your hexagons: the girl she replaces and what she brings, split into stats, elements and Tier 3.</li>
      <li style="margin-bottom:6px;"><b>Your team against the proposal</b> &mdash; when your hexagons hold another team, the gap between them is split the same way.</li>
      <li style="margin-bottom:6px;"><b>Why not?</b> &mdash; type any girl's name under a result to compare her directly: what she would change on each position of the proposed team. In the league rubrics you also see the change in expected points.</li>
      <li>Girls the calculation cannot tell apart no longer replace one another.</li>
    </ul>

    <p style="font-size:15px; font-weight:bold; margin-bottom:6px; color:#090;">Team gear: the whole harem</p>
    <ul style="margin:0 0 10px 18px; padding:0;">
      <li style="margin-bottom:6px;"><b>Best gear</b> and <b>Possibly best gear</b> now plan with every item you own, including what girls outside the team wear. <b>Unequip All</b> beforehand is no longer needed.</li>
      <li>The plan names the girl an item comes from. Only what the team gets is taken off her; the rest of the harem keeps its gear.</li>
    </ul>

    <p style="margin-bottom:0; font-size:11px; color:#888;">Full details in the <a href="https://github.com/OldRon1977/HHauto/blob/main/CHANGELOG.md" target="_blank" rel="noopener">CHANGELOG</a>.</p>
  </div>
`;

const newsPopup: VersionPopup = {
    version: NEWS_VERSION,
    maxReminders: MAX_REMINDERS,
    closedInVersion: defineState({ key: "Temp_featurePopupShown", kind: "persistent", type: textType, default: "0" }),
    reminderCount: defineState({ key: "Temp_featurePopupDismissCount", kind: "persistent", type: numberType, default: 0 }),
};

export function isNewsDue(): boolean {
    return isVersionPopupDue(newsPopup);
}

export function showNews(): void {
    fillHHPopUp("featurePopup", NEWS_TITLE, NEWS_CONTENT + buildButtons());
    $('#featurePopupRemind').off('click').on('click', (event) => {
        event.preventDefault();
        remindLater();
    });
    $('#featurePopupClose').off('click').on('click', close);
}

function buildButtons(): string {
    const left = countRemindersLeft(newsPopup);
    const remindLabel = Number.isFinite(left) ? `Remind me later (${left} left)` : 'Remind me later';
    return '<div style="display:flex; justify-content:space-between; margin-top:15px; padding:0 10px 10px 10px; font-size:12px;">'
        +   (left > 0
                ? '<a id="featurePopupRemind" href="#" style="color:#666;">' + remindLabel + '</a>'
                : '<span></span>')
        +   '<label class="myButton" id="featurePopupClose" style="cursor:pointer; padding:6px 16px;">OK</label>'
        + '</div>';
}

function remindLater(): void {
    logHHAuto(`Feature popup postponed (${countReminder(newsPopup)}).`);
    maskHHPopUp();
}

function close(): void {
    closeForThisVersion(newsPopup);
    logHHAuto("Feature popup dismissed for version " + NEWS_VERSION + ".");
    maskHHPopUp();
}
