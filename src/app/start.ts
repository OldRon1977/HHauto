// start.ts -- the start of the script, once per page load.
//
// boot.ts decides whether the page is ready, buildMenu.ts (ui/menu/) puts the
// settings menu on it, pageStart.ts does the rest.
//
// Used by: src/index.ts (entry point)
import { deleteTempValues } from "../core/state/storedValues";
import { LABY_PATH_STRATEGIES } from "../features/labyrinth/plannedPath";
import { LABY_DIFFICULTY } from "../features/labyrinth/state";
import { monthlyCard } from "../features/monthlyCard/feature";
import { LEVEL_CHOICES, RARITY_CHOICES } from "../features/pentaDrill/teamBuild";
import { saveDebugLog } from "../ui/debugLogFile";
import { getTextForUI } from "../ui/i18n/getTextForUI";
import { addInfoPanel } from "../ui/infoPanel";
import { addMenu, bindMenuPopups, bindMenuTools, fillMenu } from "../ui/menu/buildMenu";
import { bindFieldChecks } from "../ui/menu/fieldChecks";
import { isNewsDue, showNews } from "../ui/newsPopup";
import { isSurveyDue, showSurvey } from "../ui/surveyPopup";
import { showTranslationPopup } from "../ui/translationPopup";
import { bootScript } from "./boot";
import { addFeatureStyles, beginPage, prepareStart, scheduleFirstTick } from "./pageStart";

export function startScript(): void {
    bootScript({ saveDebugLog, onHeroLoaded: setUpScript });
}

function setUpScript(): void {
    prepareStart(deleteTempValues);
    // A monthly card raises the limits of some fields.
    addMenu(monthlyCard.readInputPatterns());
    addInfoPanel();
    addFeatureStyles();
    fillMenu({ difficulties: LABY_DIFFICULTY, pathStrategies: LABY_PATH_STRATEGIES },
        { rarities: RARITY_CHOICES, levels: LEVEL_CHOICES });
    bindMenuTools();
    bindFieldChecks();

    if (!beginPage()) return;

    // They do not hold the loop up.
    if (isNewsDue()) showNews();
    if (isSurveyDue()) showSurvey();

    scheduleFirstTick();
    bindMenuPopups();
    GM_registerMenuCommand(getTextForUI("translate", "elementText"), showTranslationPopup);
}
