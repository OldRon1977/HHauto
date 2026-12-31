// menuButton.ts -- the button in the game's navigation that opens and closes the
// settings menu. Its colour shows what the script is doing.

import { SCRIPT_MENU_ICON } from "../../core/images";
import { masterEnabled } from "../../core/scheduler/autoLoopSwitch";
import { ConfigHelper } from "../../game/ConfigHelper";
import { getPage } from "../../game/PageHelper";
import { refreshMenuState } from "./blockMarks";
import { getMenuValues, setMenuValues } from "./MenuSettings";

const BUTTON_ID = "sMenuButton";

export function addMenuButton(): void {
    if (document.getElementById(BUTTON_ID) !== null) return;
    if (getPage() === ConfigHelper.getHHScriptVars("pagesIDHome")) {
        addButtonStyle({ top: 65 }, { top: 55, right: 40 });
    } else {
        addButtonStyle({ top: 45 }, { top: 60, right: 10 });
    }
    $("#contains_all nav").prepend(`<div class="square_blue_btn" id="${BUTTON_ID}" ><img src="${SCRIPT_MENU_ICON}"></div>`);
    $("#" + BUTTON_ID).on("click", toggleMenu);
}

/** The place of the button in px, on a wide and on a narrow screen. */
function addButtonStyle(wide: { top: number }, narrow: { top: number, right: number }): void {
    GM_addStyle(`#${BUTTON_ID} {`
        + "   position: absolute;"
        + `   top: ${wide.top}px;`
        + "   right: 15px;"
        + "   z-index:5000;"
        + "}"
        + "@media only screen and (max-width: 1025px) {"
        + `#${BUTTON_ID} {`
        + "   width: 40px;"
        + "   height: 40px;"
        + `   top: ${narrow.top}px;`
        + `   right: ${narrow.right}px;`
        + "}}"
    );
}

function toggleMenu(): void {
    const menu = document.getElementById("sMenu");
    if (menu === null) return;
    if (menu.style.display === "none") {
        setMenuValues();
        // setMenuValues() rewrites every input from storage, so a settings
        // import or a reset since the last open would otherwise leave the
        // marks showing the old configuration.
        refreshMenuState();
        menu.style.display = "flex";
        $("#contains_all")[0].style.zIndex = "9";
    } else {
        getMenuValues();
        menu.style.display = "none";
        $("#contains_all")[0].style.zIndex = "";
    }
}

/** Red while the script is switched off, green while it acts, plain while it rests. */
export function showActivity(isActive: boolean): void {
    const button = document.getElementById(BUTTON_ID);
    if (button === null) return;
    if (!masterEnabled.read()) {
        button.style.backgroundColor = "red";
        button.style.backgroundImage = "none";
    } else if (isActive) {
        button.style.backgroundColor = "green";
        button.style.backgroundImage = "none";
    } else {
        button.style.removeProperty("background-color");
        button.style.removeProperty("background-image");
    }
}
