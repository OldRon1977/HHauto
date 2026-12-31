// infoPanel.ts -- what stands in the info panel (ui/infoPanel.ts): whether the
// script is on, the blocks the watchdog switched off, and the rows of the
// features with their next run, energies and counts.
//
// A row for an event shows only while that event runs: outside it the row could
// only say "Time's up!" or n/a, and its switch stays on for the next event.
//
// Used by: autoLoop.ts, on every tick
import type { GetText, TimerRow } from "../core/feature/defineFeature";
import { pInfoRow } from "../core/pInfoRow";
import { masterEnabled } from "../core/scheduler/autoLoopSwitch";
import { autoDisabledBlocks } from "../core/scheduler/blockState";
import { paranoiaEnabled, paranoiaStatus } from "../core/scheduler/paranoiaSwitch";
import { boosters } from "../features/boosters/feature";
import { bossBang } from "../features/bossBang/feature";
import { bundles } from "../features/bundles/feature";
import { champion } from "../features/champion/feature";
import { clubChampion } from "../features/clubChampion/feature";
import { contest } from "../features/contest/feature";
import { dailyGoals } from "../features/dailyGoals/feature";
import { labyrinth } from "../features/labyrinth/feature";
import { league } from "../features/league/feature";
import { loveRaids } from "../features/loveRaids/feature";
import { market } from "../features/market/feature";
import { missions } from "../features/missions/feature";
import { mythicEvent } from "../features/mythicEvent/feature";
import { pachinko } from "../features/pachinko/feature";
import { pantheon } from "../features/pantheon/feature";
import { pathOfGlory } from "../features/pathOfGlory/feature";
import { pathOfValor } from "../features/pathOfValor/feature";
import { pentaDrill } from "../features/pentaDrill/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { salary } from "../features/salary/feature";
import { season } from "../features/season/feature";
import { seasonal } from "../features/seasonal/feature";
import { seasonTarget } from "../features/seasonTarget/feature";
import { sultryMysteries } from "../features/sultryMysteries/feature";
import { troll } from "../features/troll/feature";
import { readRaidsInOrder } from "../mechanics/loveRaids";
import { getTimeLeft } from "../mechanics/timeLeft";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { updateInfoPanel } from "../ui/infoPanel";
import { recheckMenuFields } from "../ui/menu/fieldChecks";

export function refreshInfoPanel(): void {
    recheckMenuFields();
    updateInfoPanel(renderContent);
}

const getLabelText: GetText = (labelId) => getTextForUI(labelId, "elementText");

function renderContent(): string {
    const masterLine = masterEnabled.read()
        ? "<span style='color:LimeGreen'>HH auto ++ ON</span>"
        : "<span style='color:red'>HH auto ++ OFF</span>";
    return masterLine + "<ul>" + renderDisabledBlocks() + renderParanoiaRow() + renderFeatureRows() + "</ul>";
}

/** The reason is in the tooltip; the click on [reactivate] is handled in ui/infoPanel.ts. */
function renderDisabledBlocks(): string {
    return Object.entries(autoDisabledBlocks.read() ?? {}).map(([blockId, { reason }]) => pInfoRow(
        `&lt;ERROR&gt; ${blockId.replace(/^handle/, "")}`
            + ` <span data-reactivate-block="${blockId}" style="cursor:pointer;text-decoration:underline">[reactivate]</span>`,
        "",
        { style: "color:red", title: `${reason} -- please share a debug logfile to report this.` },
    )).join("");
}

function renderParanoiaRow(): string {
    return paranoiaEnabled.read() ? pInfoRow(String(paranoiaStatus.read()), getTimeLeft("paranoiaSwitch")) : "";
}

function renderTimerRow(row: TimerRow): string {
    return row.isShown() ? pInfoRow(getLabelText(row.labelId), getTimeLeft(row.timer)) : "";
}

/** The stored raids in the order the player chose: a title with the count, then one row per raid. */
function renderRaidRows(): string {
    const raids = readRaidsInOrder();
    if (raids.length === 0) return "";
    const rows = raids.map((raid) => pInfoRow(
        `&nbsp;&nbsp;${raid.event_name}`,
        `${raid.girl_shards}/100 · ${raid.end_datetime}`,
    )).join("");
    return pInfoRow(getLabelText("activeRaidsTitle"), String(raids.length)) + rows;
}

/** In the order the player sees. */
function renderFeatureRows(): string {
    return [
        contest.renderStatusRows(),
        troll.renderStatusRows(getLabelText),
        renderTimerRow(salary.timerRow),
        season.renderStatusRows(getLabelText),
        // A running season target shows its count whether autoSeason is on or not.
        seasonTarget.renderStatusRows(getLabelText),
        renderTimerRow(season.timerRow),
        pentaDrill.renderStatusRows(getLabelText),
        renderTimerRow(pentaDrill.timerRow),
        league.renderStatusRows(getLabelText),
        renderTimerRow(champion.timerRow),
        renderTimerRow(clubChampion.timerRow),
        pantheon.renderStatusRows(getLabelText),
        labyrinth.renderStatusRows(getLabelText),
        renderTimerRow(loveRaids.timerRow),
        renderRaidRows(),
        renderTimerRow(market.timerRow),
        renderTimerRow(boosters.timerRow),
        renderTimerRow(missions.timerRow),
        renderTimerRow(dailyGoals.timerRow),
        renderTimerRow(bundles.timerRow),
        renderTimerRow(contest.timerRow),
        renderTimerRow(placeOfPower.timerRow),
        pachinko.renderStatusRows(getLabelText),
        renderTimerRow(mythicEvent.timerRow),
        sultryMysteries.renderStatusRows(getLabelText),
        renderTimerRow(bossBang.timerRow),
        renderTimerRow(seasonal.timerRow),
        renderTimerRow(pathOfValor.timerRow),
        renderTimerRow(pathOfGlory.timerRow),
        market.renderStatusRows(getLabelText),
    ].join("");
}
