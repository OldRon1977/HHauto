// scrollHint.ts -- the hint on the team list: the scrolls the selected team
// needs for its skills, next to those the player owns.

import type { GetText } from "../../core/feature/GetText";
import { getHero } from "../../game/HeroHelper";
import { addToTeamPanel, onTeamPicked, readSelectedGirls, removeScrollHint } from "../../game/teamPage";
import type { KKTeamGirl } from "../../game/types/KKTeamGirl";
import { afterRedraw } from "../../mechanics/afterRedraw";
import { calculateNeededScrolls, SCROLL_RARITIES, type ScrollRarity } from "./skillScrolls";

const FULL_TEAM = 7;
/** The game marks the picked team in its own click handler. */
const SELECTION_DELAY_MS = 100;

/** For one call per page load: it binds the redraw to the teams of the list. */
export function showScrollHint(getText: GetText): void {
    const redraw = () => {
        removeScrollHint();
        afterRedraw(() => {
            const teamGirls = readSelectedGirls();
            if (teamGirls.length === FULL_TEAM) addHint(teamGirls, getText);
        }, SELECTION_DELAY_MS);
    };
    onTeamPicked(redraw);
    redraw();
}

function addHint(teamGirls: KKTeamGirl[], getText: GetText): void {
    const needed = calculateNeededScrolls(teamGirls);
    const owned = getHero().currencies;
    const lines = SCROLL_RARITIES.map((label) => {
        const rarity = label.toLowerCase() as ScrollRarity;
        if (needed[rarity] === 0) return "";
        return `<span class="scrolls_${rarity}_icn" style="width: 25px;height: 25px;"></span> ${label}: ${needed[rarity]}/${owned[`scrolls_${rarity}`]} <br/>`;
    }).join("");

    const hint = $('<div class="hhScrollTooltip"><span class="scrolls_common_icn" style="width: 25px;height: 25px;"></span></div>');
    hint.css({ position: "absolute", top: "110px", right: "30px" });
    hint.attr("tooltip", `<div style="max-width: 290px;">${getText("skillPointTooltipTitle")}<br />
                            ${lines}<br />${getText("skillPointTooltipDescription")}</div>`);
    addToTeamPanel(hint);
}
