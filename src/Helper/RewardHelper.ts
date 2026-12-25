// RewardHelper.ts
//
// Handles the post-battle reward popup: after a troll fight that
// drops girl shards, ObserveAndGetGirlRewards() uses a MutationObserver
// to detect the popup, parse which girl received shards, update stored
// event progress, and navigate to the next appropriate page.
//
// What a reward slot holds is read by game/rewardSlot.ts, the recap of the
// rewards still to claim is mechanics/rewardsRecap.ts, choosing and claiming
// tiers is mechanics/rewardTrack.ts.
//
// Why MutationObserver: The reward popup is rendered asynchronously by
// the game after the battle animation. Polling would be wasteful and
// unreliable; observing attribute changes catches it immediately.
//
// Used by: GenericBattle (post-fight navigation), LivelyScene (icons), and the
//          modules that close a reward popup
import { gotoPage } from "../game/PageNavigationService";
import { logHHAuto } from "../core/log/log";
import { ConfigHelper } from "../game/ConfigHelper";
import { getStoredJSON, setStoredValue } from "../core/storage/storage";
import { randomInterval } from "../core/random";
import { EventModule } from "../Module/Events/EventModule";
import { LoveRaidManager } from "../Module/Events/LoveRaidManager";
import { queryStringGetParam } from "../game/UrlHelper";
import { closeGirlRewardPopupIfAny, closeRewardPopupIfAny } from "../mechanics/rewardPopup";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";
import { EventGirl } from '../model/EventGirl';

export class RewardHelper {
    static getRewardsIconHref(rewardType: string) {
        let html = '';
        if (rewardType) {
            switch (rewardType) {
                case 'girl_shards': html += '/images/pictures/design/shards.png' ; break;
                case 'energy_kiss': html += '/images/pictures/design/ic_kiss.png'; break;
                case 'energy_quest': html += '/images/pictures/design/ic_energy_quest.png'; break;
                case 'energy_fight': html += '/images/pictures/design/ic_energy_fight.png'; break;
                case 'energy_drill': html += '/images/penta_drill/penta_drill.png'; break;
                case 'xp': html += ''; break;
                case 'soft_currency': html += '/images/pictures/design/ic_topbar_soft_currency.png'; break;
                case 'hard_currency': html += '/images/pictures/design/ic_topbar_hard_currency.png'; break;
                case 'event_cash': html += ''; break;
                case 'ticket': html += '/images//pictures/design/champion_ticket.png'; break;
                default:
            }
        }
        return html;
    }
    /** closeRewardPopupIfAny of mechanics/rewardPopup.ts; kept here so spies on RewardHelper see the call. */
    static closeRewardPopupIfAny(logging=true, popupId='') {
        return closeRewardPopupIfAny(logging, popupId);
    }

    /** closeGirlRewardPopupIfAny of mechanics/rewardPopup.ts. */
    static closeGirlRewardPopupIfAny(logging=true, popupId='') {
        return closeGirlRewardPopupIfAny(logging, popupId);
    }
    static ObserveAndGetGirlRewards()
    {
        const inCaseTimer = setTimeout(function(){gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));}, 60000); //in case of issue
        function parseReward()
        {
            const eventsGirlz: EventGirl[] = getStoredJSON(HHStoredVarPrefixKey + TK.eventsGirlz, []);
            const eventGirl: EventGirl = EventModule.getEventGirl();
            const eventMythicGirl: EventGirl = EventModule.getEventMythicGirl();
            if (!eventsGirlz || eventsGirlz.length == 0)
            {
                return -1;
            }
            const foughtTrollId:number = Number(queryStringGetParam(window.location.search,'id_opponent'));
            const loveRaid = LoveRaidManager.getAllRaids();
            const foughtTrollFromLoveRaid = loveRaid.find(raid => raid.trollId === foughtTrollId);
            if (eventMythicGirl.troll_id && foughtTrollId != eventMythicGirl.troll_id && eventGirl.troll_id && foughtTrollId != eventGirl.troll_id && !foughtTrollFromLoveRaid) {
                logHHAuto(`Troll from mythic event (${eventMythicGirl.troll_id}) or from event (${eventGirl.troll_id}) or from LoveRaid not fought, was (${foughtTrollId}) instead.
                Can be issue in event variable (mythic event finished: ${EventModule.isEventActive(eventMythicGirl.event_id)},  event finished: ${EventModule.isEventActive(eventGirl.event_id) })`);
            }
            if ($('#rewards_popup #reward_holder .shards_wrapper').length === 0)
            {
                clearTimeout(inCaseTimer);
                logHHAuto("No girl in reward going back to Troll");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: foughtTrollId });
                return;
            }
            let renewEvent = "";
            let needLoveRaidUpdate = false;
            let loveRaidGirlWon = false;
            const girlShardsWon = $('.shards_wrapper .slot_girl_shards');
            logHHAuto("Detected girl shard reward");
            for (var currGirl=0; currGirl <= girlShardsWon.length; currGirl++)
            {
                const girlIdSrc = $("img",girlShardsWon[currGirl]).attr("src") || '';
                const girlId = Number(girlIdSrc.split('/')[5]);
                const previousGirlShards = Math.min(Number($('.shards[shards]', girlShardsWon[currGirl]).attr('shards')), 100);
                let wonShards = Number($('.shards[shards]', girlShardsWon[currGirl]).text().replace(/^\D+/g, ''));
                if (!(wonShards > 0)) {
                    logHHAuto('ERROR: Unable to gate number of shards won, default 1 shard.');
                    wonShards = 1;
                }
                const girlShards = Math.min(previousGirlShards + wonShards, 100);
                if (eventsGirlz.length >0)
                {
                    const girlIndex = eventsGirlz.findIndex((element) =>element.girl_id === girlId);
                    if (girlIndex !==-1)
                    {
                        eventsGirlz[girlIndex].shards = girlShards;
                        if (girlShards === 100)
                        {
                            renewEvent = eventsGirlz[girlIndex].event_id;
                        }
                        if (wonShards > 0)
                        {
                            logHHAuto("Won "+wonShards+" event shards for "+eventsGirlz[girlIndex].name);
                        }
                    }
                }
                if (eventMythicGirl.girl_id === girlId)
                {
                    eventMythicGirl.shards = girlShards;
                    if (girlShards === 100)
                    {
                        renewEvent = eventMythicGirl.event_id;
                    }
                }
                else if (eventGirl.girl_id === girlId)
                {
                    eventGirl.shards = girlShards;
                    if (girlShards === 100)
                    {
                        renewEvent = eventGirl.event_id;
                    }
                }

                else if(loveRaid.some(raid => raid.id_girl === girlId)) {
                    needLoveRaidUpdate = true;
                    const raid = loveRaid.find(raid => raid.id_girl === girlId);
                    raid!.girl_shards = girlShards;
                    if (girlShards === 100) {
                        loveRaidGirlWon = true;
                    }
                }
            }
            if (needLoveRaidUpdate) {
                LoveRaidManager.saveLoveRaids(loveRaid);
            }
            setStoredValue(HHStoredVarPrefixKey+TK.eventsGirlz, JSON.stringify(eventsGirlz));
            if (eventGirl?.girl_id) EventModule.saveEventGirl(eventGirl);
            if (eventMythicGirl?.girl_id) EventModule.saveEventGirl(eventMythicGirl);
            if (renewEvent !== ""
                || eventGirl?.girl_id && EventModule.checkEvent(eventGirl.event_id)
                || eventMythicGirl?.girl_id && EventModule.checkEvent(eventMythicGirl.event_id)
            )
            {
                clearTimeout(inCaseTimer);
                logHHAuto(`Need to check back event page: '${renewEvent}' or '${eventGirl?.event_id ?? ''}' or '${eventMythicGirl?.event_id ?? ''}' `);
                if (renewEvent !== "")
                {
                    EventModule.parseEventPage(renewEvent);
                }
                else if (eventMythicGirl?.girl_id && EventModule.checkEvent(eventMythicGirl.event_id))
                {
                    EventModule.parseEventPage(eventMythicGirl.event_id);
                }
                else if (eventGirl?.girl_id && EventModule.checkEvent(eventGirl.event_id)) {
                    EventModule.parseEventPage(eventGirl.event_id);
                }
                return;
            } else if (loveRaidGirlWon) {
                clearTimeout(inCaseTimer);
                logHHAuto("Parse again love Raid.");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDLoveRaid"));
                return;
            }
            else
            {
                clearTimeout(inCaseTimer);
                logHHAuto("Go back to troll after troll fight.");
                gotoPage(ConfigHelper.getHHScriptVars("pagesIDTrollPreBattle"), { id_opponent: foughtTrollId });
                return;
            }
        }

        const observerReward = new MutationObserver(function(mutations) {
            mutations.forEach(parseReward);
        });

        if ($('#rewards_popup').length >0)
        {
            if ($('#rewards_popup')[0].style.display !== "block" && $('#rewards_popup')[0].style.display !== "")
            {
                setStoredValue(HHStoredVarPrefixKey+TK.autoLoop, "false");
                logHHAuto("setting autoloop to false to wait for troll rewards");
                observerReward.observe($('#rewards_popup')[0], {
                    childList: false
                    , subtree: false
                    , attributes: true
                    , characterData: false
                });
            }
            else
            {
                parseReward();
            }
        }

        const observerPass = new MutationObserver(function(mutations) {
            mutations.forEach(function(_mutation)
                            {
                const querySkip = '#contains_all #new_battle .new-battle-buttons-container #new-battle-skip-btn.blue_text_button[style]';
                if ($(querySkip).length === 0
                    || $(querySkip)[0].style.display!=="block"
                )
                {
                    return;
                }
                else
                {
                    setTimeout(function()
                            {
                        $(querySkip)[0].click();
                        logHHAuto("Clicking on pass battle.");
                    }, randomInterval(800,1200));
                }
            })
        });

        observerPass.observe($('#contains_all .new-battle-buttons-container #new-battle-skip-btn.blue_text_button')[0], {
            childList: false
            , subtree: false
            , attributes: true
            , characterData: false
        });
    }
}
