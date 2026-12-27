// TeamModule.ts -- The edit-team page.
//
// Puts the "Team optimization" button on the edit-team page and hands the
// popup behind it (TeamSelectionPopup) its actions: read the hexagons and
// the saved team, save a team in place, the runs from features/team (Unequip
// All, Unequip & Unskill, Level-up team, Stuff Team), and the Team gear
// block: Best gear, Possibly best gear and Level-up gear (features/gear).
// What the page is read for and the team requests are in game/teamPage.ts.
//
// Used by: AutoLoopPageHandlers.ts (team building on the fight pages)
//
import { hhButton } from "../Helper/HHMenuHelper";
import { getTextForUI } from "../Helper/LanguageHelper";
import {
    findAvailableGirl, readAvailableGirls, readEditTeamGirlIds, readSavedTeamIds, saveTeam,
} from "../game/teamPage";
import { randomInterval } from "../core/random";
import { safeReload } from '../game/PageNavigationService';
import { fieldedTeamTheme, themeFromElementCounts } from '../mechanics/teamTheme';
import { TeamSelectionPopup } from './TeamSelectionPopup';
import { gear } from '../features/gear/feature';
import { team } from '../features/team/feature';
import { startWorkPause, workPauseControl } from '../Service/WorkPause';
import { readOtherGirlsWithGear, readTeamGirlsWithGear } from '../mechanics/teamGearGirls';
import type { TeamGearMode } from '../mechanics/teamGearPlan';
import { toGirlData } from '../features/team/teamGirl';
import { fillHHPopUp } from "../Utils/HHPopup";

export class TeamModule {

    /**
     * Edit-team page: one button, "Team optimization", which opens the team
     * popup (TeamSelectionPopup). The popup holds everything the former
     * column did -- Unequip All, picking a team, applying it, Stuff Team --
     * the modes that replaced "Current Best" / "Possible Best", and the Team
     * gear block.
     */
    static moduleChangeTeam()
    {
        if (document.getElementById("hhTeamSelectionOpen") !== null)
        {
            return;
        }
        GM_addStyle('#hhTeamWorkflow{position:absolute;left:60%;top:100px;z-index:10;width:84px;}'
            + '#hhTeamWorkflow .tooltipHH{width:100%;margin:0;padding:0;}'
            + '#hhTeamWorkflow .myButton{display:flex;align-items:center;justify-content:center;'
            + 'box-sizing:border-box;width:100%;height:44px;margin:0;padding:2px 4px;'
            + 'font-size:11px;line-height:13px;text-align:center;overflow:hidden;}');

        $("#contains_all section").append('<div id="hhTeamWorkflow">'
            + hhButton('teamSelOpen', 'hhTeamSelectionOpen', '', '', '')
            + '</div>');

        $("#hhTeamSelectionOpen").on("click", () => TeamModule.openTeamSelection());
    }

    /**
     * The Team optimization popup (TeamSelectionPopup). A team it applies is
     * saved and the page reloaded, so the hexagons show the saved team, and
     * Stuff Team and the Team gear block work on the girls that will
     * actually fight.
     */
    static openTeamSelection() {
        // From here on the player works on the team; the pipeline waits
        // until they leave or stop (WorkPause.ts).
        startWorkPause('team');
        const getText = (labelId: string) => getTextForUI(labelId, 'elementText');
        const getTooltip = (labelId: string) => getTextForUI(labelId, 'tooltip');
        const popup = { open: fillHHPopUp };
        const previewGear = (mode: TeamGearMode) => {
            void gear.previewTeamGear(mode, readTeamGirlsWithGear(), readOtherGirlsWithGear(),
                getText, popup, workPauseControl);
        };
        TeamSelectionPopup.open({
            mapGirl: raw => toGirlData(raw),
            getHexagonIds: () => readEditTeamGirlIds(),
            getSavedIds: () => readSavedTeamIds(),
            saveTeam: (ids, onDone) => saveTeam(ids, (ok, message) => {
                onDone(ok, message);
                if (!ok) return;
                // The gear optimiser on the market page needs the theme of the
                // fielded team (equipment-resonance.md, section 5); the market
                // page has no team data of its own.
                const available = readAvailableGirls();
                const counts: Record<string, number> = {};
                for (const id of ids) {
                    const g = available ? findAvailableGirl(available, id) : undefined;
                    const element = (g?.element_data?.type || g?.element) as string | undefined;
                    if (element) counts[element] = (counts[element] || 0) + 1;
                }
                fieldedTeamTheme.write(themeFromElementCounts(counts));
                safeReload(randomInterval(800, 1200));
            }),
            unequipAll: () => team.unequipAll(),
            prepareCalc: () => team.openUnequipAndUnskill({
                getText, getTooltip, popup, onBack: () => TeamModule.openTeamSelection(),
            }),
            levelUpTeam: () => team.startLevelUpTeam(workPauseControl),
            stuffTeam: () => team.openStuffTeam({ getText, getTooltip, popup, workPause: workPauseControl }),
            bestGear: () => previewGear('best'),
            possibleGear: () => previewGear('possible'),
            levelUpGear: () => gear.previewGirlUpgrade(
                readTeamGirlsWithGear(), getText, getTooltip, popup, workPauseControl),
            readGearInventory: () => {
                // The list does not depend on the girl asked for (game/girlArmor.ts).
                const available = readAvailableGirls();
                const id = available && available.length > 0 ? Number(available[0].id_girl) : 0;
                return id > 0 ? gear.readGirlInventory(id, getText) : Promise.resolve(null);
            },
        });
    }
}
