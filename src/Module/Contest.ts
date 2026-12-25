// Contest.ts -- Handles contest reward claiming and "wait for contest" logic.
//
// Contests are timed competitive events with milestone rewards. This module
// checks for claimable contest rewards, tracks contest end timers, and
// implements the "wait for contest" feature that pauses other automation
// when a contest requiring specific actions is active.
//
// Used by: Service/AutoLoop.ts, Service/AutoLoopPageHandlers.ts, Service/InfoService.ts, Service/Pipeline.config.ts, Service/StartService.ts
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getPage } from "../game/PageHelper";
import { readContestsTimer } from "../game/pageData";
import { getStoredValue } from "../core/storage/storage";
import { convertTimeToInt } from "../game/timerText";
import { canCollectCompetitionActive, contestWaitEnabled, getContestSafeTime } from "../mechanics/contestWait";
import { getTimeLeft } from "../mechanics/timeLeft";
import { checkTimerMustExist, setTimer } from "../core/timers/timers";
import { pInfoRow } from "../core/pInfoRow";
import { gotoPage } from "../game/PageNavigationService";
import { logHHAuto } from "../core/log/log";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK } from "../config/StorageKeys";

export class Contest {
    static getPinfo() {
        const color = !contestWaitEnabled.read() ? 'white' : canCollectCompetitionActive() ? 'LimeGreen' : 'red';
        // Two rows rather than one: the old single line carried two times, which
        // leaves nothing to align right, and "Next" on its own did not say next
        // what.
        return pInfoRow('Contest end', getTimeLeft('contestRemainingTime'), { style: `color:${color}` })
            + pInfoRow('Next contest', getTimeLeft('nextContestTime'), { style: `color:${color}` });
    }
    static getClaimsButton(){
        return $(".contest .ended button[rel='claim']");
    }
    static run(): boolean {
        if(getPage() !== ConfigHelper.getHHScriptVars("pagesIDContests"))
        {
            logHHAuto("Navigating to contests page.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDContests"));
            return true;  // busy: the page is changing, the scheduler comes back next tick
        }
        else
        {
            logHHAuto("On contests page.");
            logHHAuto("Collecting finished contests's reward.");
            const contest_list = Contest.getClaimsButton();
            logHHAuto(`Found ${contest_list.length} contest to be collected`);
            if ( contest_list.length > 0)
            {
                const firstContestEnded = contest_list.first();
                const contestContainer = firstContestEnded.parents('.contest');
                logHHAuto(`Collected contest id : ${contestContainer?.attr('id_contest') }.`);
                firstContestEnded.trigger('click');
                // Remove the claimed contest from the DOM so setTimers() won't
                // see stale claim buttons and create an infinite collect loop.
                contestContainer.remove();
                if ( contest_list.length > 1 )
                {
                    // A reload after every claim would produce N-1 reloads in
                    // quick succession on a 5-tier finish, and each one puts
                    // pressure on the Forbidden race window the POST mutex
                    // exists for. Stay on the page, set
                    // busy=true so the scheduler comes back next tick, and
                    // collect the next reward then. The DOM-removal above
                    // ensures getClaimsButton() reports the remaining
                    // reward count correctly on the follow-up tick.
                    return true;
                }
            }

            return Contest.setTimers();
        }
    }
    static setTimers(): boolean {
        if (getPage() !== ConfigHelper.getHHScriptVars("pagesIDContests")) {
            logHHAuto("Navigating to contests page.");
            gotoPage(ConfigHelper.getHHScriptVars("pagesIDContests"));
            return true;  // busy: the page is changing, the scheduler comes back next tick
        }
        else {
            try{
                const nextContestSelector = '#contests .next_contest .contest_timer span';
                const remainingTimeSelector = '#contests .contest .in_progress .contest_timer .text span';

                const contestsTimer = readContestsTimer()!;
                let nextContestTime = contestsTimer.next_contest;
                const duration = contestsTimer.duration;
                let remaining_time = contestsTimer.remaining_time;
                const safeTime = getContestSafeTime();

                if ($(nextContestSelector).length > 0) {
                    nextContestTime = Number(convertTimeToInt($(nextContestSelector).first().text()));
                    if (nextContestTime < 0) nextContestTime = contestsTimer.next_contest;
                }
                if ($(remainingTimeSelector).length > 0) {
                    remaining_time = Number(convertTimeToInt($(remainingTimeSelector).first().text()));
                    if (remaining_time < 0) remaining_time = contestsTimer.remaining_time;
                }

                if (remaining_time < duration) {
                    setTimer('contestRemainingTime', remaining_time);
                } else
                    setTimer('contestRemainingTime', -1);
                setTimer('nextContestTime', nextContestTime + safeTime);
                if (Contest.getClaimsButton().length > 0) {
                    setTimer('nextContestCollectTime', 0);
                } else {
                    setTimer('nextContestCollectTime', nextContestTime + safeTime);
                }
            } catch {
                logHHAuto('ERROR getting next contest timers, ignore...');
                setTimer('contestRemainingTime', 3600);
                setTimer('nextContestTime', 4000);
                setTimer('nextContestCollectTime', 4000);
            }
            // Not busy
            return false;
        }
    }
    static waitContestActive(){
        return !checkTimerMustExist('contestRemainingTime') && checkTimerMustExist('nextContestTime');
    }
    static styles(){
        if(getStoredValue(HHStoredVarPrefixKey+SK.compactEndedContests) === "true")
        {
            const contestsContainerPath = '#contests > div > div.left_part > .scroll_area > .contest > .contest_header.ended';
            GM_addStyle(contestsContainerPath + ' {'
                + 'height: 50px;'
                + 'font-size: 0.7rem;'
            +'}');
            GM_addStyle(contestsContainerPath + ' > .contest_title {'
                + 'font-size: 14px;'
                + 'left: 140px;'
                + 'bottom: 24px;'
            +'}');
            GM_addStyle(contestsContainerPath + ' > .personal_rewards {'
                + 'height: 40px;'
                + 'margin-top: -42px;'
                + 'padding-top: 1px;'
                + 'width: 380px;'
            +'}');
            GM_addStyle(contestsContainerPath + ' > .personal_rewards > button {'
                + 'height: 23px;'
                + 'margin-right: 241px;'
                + 'margin-top: -6px;'
                + 'width: 120px;'
            +'}');
            GM_addStyle(contestsContainerPath + ' > .contest_expiration_timer {'
                + 'bottom: 95px;'
            +'}');
        }
    }
}