// selectionPopup.ts -- the "Team optimization" popup on the edit-team page: the
// rubrics (rubricButtons.ts) and, on the right, the tools for the team.
//
// Unequip All and Stuff Team show the state they act on: the gear on the
// team, and whether the hexagons match the saved team. Level-up team, Stuff
// Team and the gear block work on the girls in the hexagons, the league fights
// the saved team; only Stuff Team asks when the two differ.

import { findById } from "../../game/elementById";
import type { GirlGearItem } from "../../game/girlArmor";
import { readEditTeamGirlIds, readSavedTeamIds } from "../../game/teamPage";
import { gearPieces } from "./baseStats";
import { startLevelUpTeam } from "./levelUpTeam";
import { bindRubricButtons } from "./rubricButtons";
import { readRawGirls } from "./rubricPool";
import { addSelectionStyle, renderSelection } from "./selectionLayout";
import { prepareSummary } from "./skillModel";
import { openStuffTeam, type TeamToolPorts } from "./stuffTeam";
import { teamKey } from "./teamModel";
import { unequipAll } from "./unequipAll";
import { openUnequipAndUnskill } from "./unequipAndUnskill";

/** The gear block of the popup; its tools are another feature (features/gear). */
export interface TeamGearActions {
    /** Plan and equip the hexagon girls' gear. */
    bestGear: () => void;
    possibleGear: () => void;
    /** Plan the gear of every owned girl, the best items to the girls with most stars. */
    starGear: () => void;
    /** Level the hexagon girls' worn mythics. */
    levelUpGear: () => void;
    /** Every girl item not worn by anyone; null when unreadable. */
    readGearInventory: () => Promise<GirlGearItem[] | null>;
}

/** What the caller hands in. */
export interface TeamSelectionPorts extends TeamToolPorts {
    gearActions: TeamGearActions;
}

export function openTeamSelection(ports: TeamSelectionPorts): void {
    // From here on the player works on the team; the blocks wait until they
    // leave or stop.
    ports.workPause.start("team");
    addSelectionStyle();
    ports.popup.open("hhTeamSelectionPopup", ports.getText("teamSelTitle"), renderSelection(ports.getText, ports.getTooltip));
    bindRubricButtons({ ...ports, readGearInventory: ports.gearActions.readGearInventory });
    bindTools(ports);
    showStatus(ports);
}

function bindTools(ports: TeamSelectionPorts): void {
    const { getText, gearActions, workPause } = ports;
    const onClick = (id: string, action: () => void) => { findById(id).on("click", () => { action(); }); };
    onClick("hhTsSlowInfoToggle", () => { findById("hhTsSlowInfo").toggle(); });
    onClick("hhTsUnequip", () => {
        void unequipAll((isLocked) => { findById("hhTsUnequip").toggleClass("tsDisabled", isLocked); });
    });
    onClick("hhTsPrepare", () => {
        openUnequipAndUnskill({ ...ports, onBack: () => { openTeamSelection(ports); } });
    });
    // No question before the run (the player asked for none): the
    // tooltip says what it spends.
    onClick("hhTsLevelUp", () => {
        if (!startLevelUpTeam(workPause)) findById("hhTsLevelUpState").html(getText("levelUpTeamNone"));
    });
    onClick("hhTsStuff", () => {
        if (!isHexagonTeamSaved() && !window.confirm(getText("teamSelStuffUnsaved"))) return;
        openStuffTeam(ports);
    });
    onClick("hhTsBestGear", gearActions.bestGear);
    onClick("hhTsPossibleGear", gearActions.possibleGear);
    onClick("hhTsStarGear", gearActions.starGear);
    onClick("hhTsLevelUpGear", gearActions.levelUpGear);
}

function isHexagonTeamSaved(): boolean {
    const hexagons = readEditTeamGirlIds();
    return hexagons.length > 0 && teamKey(hexagons) === teamKey(readSavedTeamIds());
}

function showStatus({ getText }: TeamSelectionPorts): void {
    const girls = readRawGirls();
    const pieces = readEditTeamGirlIds().reduce((sum, id) => {
        const girl = girls.find(({ id_girl }) => Number(id_girl) === id);
        return sum + (girl ? gearPieces(girl) : 0);
    }, 0);
    findById("hhTsGearState").html(getText("teamSelGearState").replace("{pieces}", String(pieces)));
    const { withGear, withSkills } = prepareSummary(girls);
    findById("hhTsPrepState").html(getText("prepareCalcState")
        .replace("{gear}", String(withGear)).replace("{skills}", String(withSkills)));
    findById("hhTsSavedState").html(isHexagonTeamSaved()
        ? `<span class="tsGood">${getText("teamSelSaved")}</span>`
        : `<span class="tsWarn">${getText("teamSelUnsaved")}</span>`);
}
