// ui.ts -- the styles that keep the ads from covering what the script clicks:
// behind the game on the home page, further down on the other pages.

import { hasCrossPromoPopup } from "../../game/ads";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { adsMovedBackEnabled } from "./state";

const HOME_STYLES = [
    '#sliding-popups#sliding-popups { z-index : 1}',
    '#ad_home { z-index : 1}',
    '.ad-revive-container { z-index : 1}',
];

const OTHER_PAGES_STYLES = [
    '#ad_champions_map { top: 35rem !important; }',
    '#ad_god-path { position: absolute !important; top: 35rem !important; }',
    '#ad_battle { top: 32rem !important; }',
    '#ad_activities { position: absolute !important; top: 32rem !important; }',
    '#ad_quest { top: 25rem !important; }',
    '#ad_labyrinth { top: 30rem !important; }',
    '#ad_labyrinth-pre-battle { top: 30rem !important; }',
    '#ad_shop { top: 35rem !important; }',
    '#ad_season { top: 30rem !important; }',
    '#ad_love_raids {margin-top: 0 !important; }',
    '#ad_harem {margin-top: 5rem !important; }',
];

export function addStyles(): void {
    if (!adsMovedBackEnabled.read()) return;
    const isHome = getPage() === ConfigHelper.getHHScriptVars("pagesIDHome");
    if (isHome && hasCrossPromoPopup()) return;
    for (const style of isHome ? HOME_STYLES : OTHER_PAGES_STYLES) GM_addStyle(style);
}
