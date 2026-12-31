// pipeline.ts -- every action the script takes, in the default order.
//
// A condition between two features stands here, because a feature does not ask
// for the settings of another one.
import type { AutoLoopContext } from "../core/scheduler/AutoLoopContext";
import { isParanoiaSwitchDue } from "../core/scheduler/paranoiaSwitch";
import { ads } from "../features/ads/feature";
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
import { pachinko } from "../features/pachinko/feature";
import { pantheon } from "../features/pantheon/feature";
import { pathOfGlory } from "../features/pathOfGlory/feature";
import { pathOfValor } from "../features/pathOfValor/feature";
import { pentaDrill } from "../features/pentaDrill/feature";
import { placeOfPower } from "../features/placeOfPower/feature";
import { quest } from "../features/quest/feature";
import { salary } from "../features/salary/feature";
import { season } from "../features/season/feature";
import { seasonal } from "../features/seasonal/feature";
import { sultryMysteries } from "../features/sultryMysteries/feature";
import { troll } from "../features/troll/feature";
import { ConfigHelper } from "../game/ConfigHelper";
import { readEnergy } from "../game/HeroHelper";
import { isAnyQuestEnabled, questThreshold } from "../mechanics/questNeeds";
import { afterFight, isBattlePage } from "./battlePages";
import { isBoosterStatusNeeded } from "./boosterStatus";
import { eventParsing } from "./eventParsing";
import { goHome } from "./goHome";
import { haremSizeVisit } from "./haremSizeVisit";
import { fromApp, fromFeature } from "./pipelineBlock";
import type { HandlerConfig } from "./pipelineBlock";

function isOnQuestPage({ currentPage }: AutoLoopContext): boolean {
    return currentPage === ConfigHelper.getHHScriptVars("pagesIDQuest") || currentPage === "side-quests";
}

/**
 * The position is the default order; the player can change it in the Block
 * Order popup, within the constraints of schedulerSetup.ts. When no block holds the
 * slot or the focus, the scheduler runs the first one that is ready, one per
 * tick.
 *
 * Cheap actions and rewards come first, the long fights, quests and the
 * labyrinth last.
 *
 * There is deliberately no block that names the troll as the last action when a
 * mythic wave is due, to reserve the slot for handleTrollBattle: only one block
 * runs per tick, so the reservation would reach nobody, and handleTrollBattle
 * starts for a mythic girl by itself.
 */
export const pipeline: HandlerConfig[] = [
    // Pinned: it stores the events and event girls that later blocks read.
    fromApp(eventParsing),
    // The number of girls goes into the team power of every fight.
    fromApp(haremSizeVisit),
    fromFeature(salary.block, () => !isParanoiaSwitchDue()),
    // Stores the boosters that handleAutoEquipBoosters equips.
    fromFeature(market.createBlock(isBoosterStatusNeeded), () => !isParanoiaSwitchDue()),
    fromFeature(boosters.block),
    // One click for a few kobans, and the ad expires within a day.
    fromFeature(ads.block),
    // Leaves the quest page alone while there is a quest to do. The quest needs
    // several reloads, and the last action is reset on the idle tick in
    // between, so it does not hold this block back.
    fromFeature(missions.block, (context) => !isOnQuestPage(context) || !isAnyQuestEnabled()),
    fromFeature(pachinko.block),
    fromFeature(seasonal.blocks.freeCard),
    fromFeature(bundles.block),
    fromFeature(season.blocks.collect),
    fromFeature(pentaDrill.blocks.collect),
    fromFeature(seasonal.blocks.collect),
    fromFeature(seasonal.blocks.rankRewards),
    fromFeature(pathOfValor.block),
    fromFeature(pathOfGlory.block),
    fromFeature(contest.block),
    fromFeature(dailyGoals.block),
    // Leaves the energy the player keeps for the quests.
    fromFeature(champion.blocks.buyTicket, () => readEnergy("quest") > questThreshold.read()),
    fromFeature(placeOfPower.block),
    fromFeature(clubChampion.block),
    fromFeature(champion.blocks.fight),
    fromFeature(loveRaids.block),
    // Leaves the page after a fight to handleGenericBattle (battlePages.ts, #1740).
    fromFeature(troll.block, ({ currentPage }) => !isBattlePage(currentPage)),
    fromFeature(bossBang.blocks.read),
    fromFeature(bossBang.blocks.play),
    // Needs the entry that handleEventParsing stores.
    fromFeature(sultryMysteries.block),
    fromFeature(league.block),
    fromFeature(season.blocks.fight),
    fromFeature(quest.createBlock(troll.takeFightStep)),
    fromFeature(pantheon.block),
    fromFeature(pentaDrill.blocks.fight),
    fromFeature(labyrinth.block),
    // For a battle page that no other block takes.
    fromApp(afterFight),
    // Pinned: it leaves the page when nothing else is to be done.
    fromApp(goHome),
];
