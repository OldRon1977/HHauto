// MenuTemplate.ts
//
// DOM construction (layout): assembles the full settings panel (div#sMenu) —
// a fixed header (name, version, master switch), the tabbed body built by
// MenuTabs, and a fixed footer with the save/load and tool buttons.
// `debugEnabled` gates rows that were hidden by survey feedback. Pure string
// production; the returned markup is injected by StartService, which also hands
// in the patterns of the text fields.
//
// The panel carries the layout as a class (menuStacked, #1834) so the tab rail
// and the stacked list share one markup and one set of element ids.
//
// The master switch lives in the header rather than in the Global tab: it is
// the one control that has to be reachable from every area. There is still
// exactly one of it — a second copy would mean a duplicate DOM id and break
// MenuSettings.

import { debugEnabled } from "../../core/log/debugMode";
import type { InputPatterns } from "./menuAreas";
import { MenuPorts } from "./MenuPorts";
import { buildTabbedBody } from "./MenuTabs";
import { hhButton, hhMenuSwitch } from "./MenuWidgets";
import { singlePageMenuEnabled } from "./state";

export function getMenu(patterns: InputPatterns) {
    const { getTextForUI } = MenuPorts;

    const header = `<div class="menuHead">`
        + `<div class="menuBrand">`
            + `<span class="menuName">HH Automatic ++</span>`
            + `<span class="menuVer">${GM.info.script.version}</span>`
        + `</div>`
        + `<div class="menuMaster">${hhMenuSwitch('master')}</div>`
        + `<div class="menuWarn">${getTextForUI("noOtherScripts", "elementText")}</div>`
    + `</div>`;

    const footer = `<div class="menuFoot">`
        + hhButton('saveConfig', 'saveConfig')
        + hhButton('loadConfig', 'loadConfig')
        + hhButton('saveDefaults', 'saveDefaults')
        + hhButton('blockOrder', 'blockOrder')
        + hhButton('menuOrder', 'menuOrder')
        + `<div class="menuFootRight">`
            + hhButton('settingsSurvey', 'settingsSurvey')
            + hhButton('gitHub', 'git')
            + hhButton('ReportBugs', 'ReportBugs')
            + hhButton('DebugMenu', 'DebugMenu')
        + `</div>`
    + `</div>`;

    // The layout is a class on the panel, not a different markup: see
    // applyMenuLayout in MenuTabs.
    const layoutClass = singlePageMenuEnabled.read() ? ' menuStacked' : '';

    return `<div id="sMenu" class="HHAutoScriptMenu${layoutClass}" style="display: none;">`
        + header
        + buildTabbedBody(patterns, debugEnabled.read())
        + footer
    + `</div>`;
}
