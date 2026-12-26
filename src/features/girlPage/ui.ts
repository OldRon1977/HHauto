// ui.ts -- the button beside each skill that raises it as far as it goes.

import type { GetText } from "../../core/feature/GetText";
import { addToRaisableSkills, findOwnSkillButtons, findSkillUpgradeButtons, readSkillId } from "../../game/girlPage";
import { upgradeSkill } from "./skills";
import { skillButtonsEnabled } from "./state";

/** On every tick on the girl's page; the game draws the skills anew after an upgrade. */
export function showSkillButtons(getText: GetText, getTooltip: GetText): void {
    if (!skillButtonsEnabled.read() || findOwnSkillButtons().length > 0) return;
    const showAgain = () => showSkillButtons(getText, getTooltip);

    addToRaisableSkills('<div class="tooltipHH">'
        + '<span class="tooltipHHtext">' + getTooltip('haremGirlUpSkill') + '</span>'
        + '<label style="font-size: initial;" class="myButton hhsingleskill">' + getText('haremGirlUpSkill')
        + '</label></div>');

    findOwnSkillButtons().on("click", async (event) => {
        await upgradeSkill(String(readSkillId(event.currentTarget)));
        setTimeout(showAgain, 200);
    });
    findSkillUpgradeButtons().on("click", () => {
        setTimeout(showAgain, 500);
    });
}
