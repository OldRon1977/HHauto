// teamSelection.ts -- the team selection of the edit-team page together with
// the gear tools its popup offers.

import { gear } from "../features/gear/feature";
import { team } from "../features/team/feature";
import type { TeamToolPorts } from "../features/team/stuffTeam";
import type { TeamGearActions, TeamSelectionActions } from "../features/team/teamSelection";
import { readAvailableGirls } from "../game/teamPage";
import { readOtherGirlsWithGear, readTeamGirlsWithGear } from "../mechanics/teamGearGirls";
import type { TeamGearMode } from "../mechanics/teamGearPlan";

export function showTeamSelectionButton(
    ports: TeamToolPorts, openSelection: (actions: TeamSelectionActions) => void,
): void {
    team.showSelectionButton({ ...ports, openSelection, gearActions: buildGearActions(ports) });
}

function buildGearActions({ getText, getTooltip, popup, workPause }: TeamToolPorts): TeamGearActions {
    const previewGear = (mode: TeamGearMode) => {
        void gear.previewTeamGear(mode, readTeamGirlsWithGear(), readOtherGirlsWithGear(), getText, popup, workPause);
    };
    return {
        bestGear: () => { previewGear("best"); },
        possibleGear: () => { previewGear("possible"); },
        levelUpGear: () => { gear.previewGirlUpgrade(readTeamGirlsWithGear(), getText, getTooltip, popup, workPause); },
        readGearInventory: async () => {
            // The list does not depend on the girl asked for (game/girlArmor.ts).
            const id = Number(readAvailableGirls()?.[0]?.id_girl ?? 0);
            return id > 0 ? gear.readGirlInventory(id, getText) : null;
        },
    };
}
