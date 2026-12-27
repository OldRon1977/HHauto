// stateSetup.ts
//
// Makes sure that every stored value outside the features is registered, and
// tells the storage layer the two things it cannot know itself. index.ts loads
// this file for its effect; it exports nothing.
//
// A value is declared with defineState (core/state/defineState.ts) in the file
// that owns it, and is registered once that file is loaded. The imports below
// load those files whoever else needs them, because a key that is not
// registered is ignored on write and undefined on read.
// spec/app/stateRegistry.spec.ts holds every entry in place.
import { showCollectChoice } from "../ui/collectChoicePopup";
// Declares the script version that ran last.
import "../core/lastRunVersion";
// Declares the defaults the player saved.
import "../core/state/playerDefaults";
// Declares Setting_master, Temp_autoLoop and Temp_autoLoopTimeMili.
import "../core/scheduler/autoLoopSwitch";
// Declares what the block scheduler remembers and the switch of its log detail.
import "../core/scheduler/blockState";
// Declares the count and the time of the "Forbidden" answers.
import "../core/scheduler/forbiddenBackoff";
// Declares the block that acted last.
import "../core/scheduler/lastAction";
// Declares the mouse pause.
import "../core/scheduler/mousePause";
// Declares the switch, the schedule and the state of the paranoia bursts and rests.
import "../core/scheduler/paranoiaSwitch";
// Declares Temp_pipelineLogContext, which the debug export carries.
import "../core/scheduler/pipeLogger";
// Declares the boosters the player owns and those the shop sells.
import "../mechanics/boosterInventory";
// Declares how the team against a champion is built.
import "../mechanics/championTeam";
// Declares the switches of both champions and what their timers depend on.
import "../mechanics/championTimers";
// Declares how long before the end of an event everything is collected.
import "../mechanics/collectAllWindow";
// Declares the two settings of "wait for contest".
import "../mechanics/contestWait";
// Declares the energies as the loop last saw them.
import "../mechanics/energyChanges";
// Declares how often equipping the Sandalwood perfume has failed.
import "../mechanics/equipBooster";
// Declares the stored list of equipped boosters and whether they are equipped
// on their own.
import "../mechanics/equippedBoosters";
// Declares which event girls the player fights for, and the girls found.
import "../mechanics/eventGirls";
// Declares the list of the running events and the ids the game refused.
import "../mechanics/eventRegistry";
// Declares when and how many fights are bought, and x50 fights.
import "../mechanics/fightPurchase";
// Declares the stored number of owned girls.
import "../mechanics/haremSize";
// Declares what a run of the harem tools keeps between the pages.
import "../mechanics/haremToolRun";
// Declares whether kobans may be spent and how many are never spent.
import "../mechanics/kobanReserve";
// Declares the league opponents kept for the team selection.
import "../mechanics/leagueOpponents";
// Declares the stored love raids and the settings that choose between them.
import "../mechanics/loveRaids";
// Declares the switch and the list of the pantheon daily goal.
import "../mechanics/pantheonDailyGoal";
// Declares what is still to be spent before a paranoia rest.
import "../mechanics/paranoiaSpendings";
// Declares the settings of the quests and what the quest is waiting for.
import "../mechanics/questNeeds";
// Declares for which girls the Sandalwood perfume is put on, and its doses.
import "../mechanics/sandalwood";
// Declares whether three red season opponents are paid away.
import "../mechanics/seasonArena";
// Declares the theme of the fielded team.
import "../mechanics/teamTheme";
// Declares the switch of the troll battles, the last world on the main adventure
// and which trolls are open.
import "../mechanics/trolls";
// Declares Temp_Debug.
import "../core/log/debugMode";
import { configureStorage } from "../core/storage/storage";
import { defineState } from "../core/state/defineState";
import { STATE_KEY_PREFIX } from "../core/state/stateRegistry";
import { booleanType, isRecord, jsonType, textType } from "../core/state/stateTypes";
import { setCollectChoicePopup } from "../mechanics/collectChoice";

const objectType = jsonType(isRecord);
const listOfUnknownType = jsonType((value): value is unknown[] => Array.isArray(value));

configureStorage({
    spendingSwitchKey: STATE_KEY_PREFIX + "Setting_spendKobans0",
    // Usually the largest temp value after the log, and rebuilt on the league page.
    dropWhenFullKeys: [STATE_KEY_PREFIX + "Temp_LeagueOpponentList"],
});
setCollectChoicePopup(showCollectChoice);

// The log of an older version, one object of lines (logStore.importLegacyLog).
defineState({ key: "Temp_Logging", kind: "session", type: objectType });
// Nothing in src/ reads or writes these four by name. They stay registered so
// that the debug export, the defaults and "delete temp vars" still cover them.
defineState({ key: "Temp_freshStart", kind: "session", type: textType, default: "no", storage: "Storage()" });
defineState({ key: "Temp_teamInfoCollapsed", kind: "persistent", type: booleanType, default: false });
defineState({ key: "Temp_raidGirls", kind: "cache", type: listOfUnknownType });
defineState({ key: "Temp_TrollInvalid", kind: "session", type: booleanType, default: false });
