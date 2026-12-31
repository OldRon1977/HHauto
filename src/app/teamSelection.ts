// teamSelection.ts -- the team selection of the edit-team page together with
// the gear tools its popup offers.

import { gear } from "../features/gear/feature";
import { team } from "../features/team/feature";
import type { TeamGearActions } from "../features/team/selectionPopup";
import type { TeamToolPorts } from "../features/team/stuffTeam";
import { fetchGirlInventory } from "../game/girlArmor";
import { readAvailableGirls } from "../game/teamPage";
import { readAllGirlsWithGear, readOtherGirlsWithGear, readTeamGirlsWithGear } from "../mechanics/teamGearGirls";
import type { TeamGearMode } from "../mechanics/teamGearPlan";

export function showTeamSelectionButton(ports: TeamToolPorts): void {
    team.showSelectionButton({ ...ports, gearActions: buildGearActions(ports) });
}

function buildGearActions({ getText, getTooltip, popup, workPause }: TeamToolPorts): TeamGearActions {
    const previewGear = (mode: TeamGearMode) => {
        void gear.previewTeamGear(mode, readTeamGirlsWithGear(), readOtherGirlsWithGear(), getText, popup, workPause);
    };
    return {
        bestGear: () => { previewGear("best"); },
        possibleGear: () => { previewGear("possible"); },
        starGear: () => {
            // Every owned girl, most stars first: the planner gives the best items to the first ones.
            const keys = { title: "HHStarGear", intro: "HHStarGearIntro" };
            void gear.previewTeamGear("best", readAllGirlsWithGear(), [], getText, popup, workPause, keys);
        },
        levelUpGear: () => { gear.previewGirlUpgrade(readTeamGirlsWithGear(), getText, getTooltip, popup, workPause); },
        readGearInventory: async () => {
            // The list does not depend on the girl asked for (game/girlArmor.ts).
            const id = Number(readAvailableGirls()?.[0]?.id_girl ?? 0);
            // Without progress: the status line belongs to "Best gear", which may be open.
            return id > 0 ? fetchGirlInventory(id) : null;
        },
    };
}
