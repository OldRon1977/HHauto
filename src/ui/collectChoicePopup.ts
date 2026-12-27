// collectChoicePopup.ts -- the popup in which the player ticks the kinds of
// reward to collect. Features open it through mechanics/collectChoice.ts.
//
// Plain checkboxes, the whole label clickable: the animated switches of the
// settings panel were slow to work through twenty-odd entries.
import { STATE_KEY_PREFIX } from "../core/state/stateRegistry";
import { getStoredArray, setStoredValue } from "../core/storage/storage";
import { ConfigHelper } from "../game/ConfigHelper";
import { fillHHPopUp } from "./HHPopup";
import { getTextForUI } from "./i18n/getTextForUI";

// The collect lists that pick from the generic reward pool. Sultry Mysteries
// picks from a pool of its own -- "progressions" means keys there -- so its
// list takes no part in "copy to all".
const GENERIC_COLLECT_LISTS = [
    "Setting_autoSeasonCollectablesList", "Setting_autoPentaDrillCollectablesList", "Setting_autoFreeBundlesCollectablesList",
    "Setting_autodpEventCollectablesList", "Setting_autoLivelySceneEventCollectablesList", "Setting_autoSeasonalEventCollectablesList",
    "Setting_autoPoVCollectablesList", "Setting_autoPoGCollectablesList", "Setting_autoPoACollectablesList", "Setting_autoDailyGoalsCollectablesList",
].map(key => STATE_KEY_PREFIX + key);

/**
 * Shows the list stored under `listKey` (the full key) with the text `labelId`
 * above it. `rewardsListName` is the game variable with the kinds to choose from.
 * Every tick is stored at once.
 */
export function showCollectChoice(listKey: string, labelId: string, rewardsListName = "possibleRewardsList"): void {
    const rewardNames: Record<string, string> = ConfigHelper.getHHScriptVars(rewardsListName);
    const canCopyToAll = GENERIC_COLLECT_LISTS.includes(listKey);
    fillHHPopUp("menuCollectable", getTextForUI("menuCollectable", "elementText"),
        '<div class="HHAutoScriptMenu HHCollectables">'
        +    '<p>' + getTextForUI(labelId, "elementText") + '</p>'
        +    '<div class="HHCollectablesGrid">' + renderBoxes(rewardNames, getStoredArray<string>(listKey)) + '</div>'
        +    '<div class="HHCollectablesButtons">'
        +       '<button id="toggleCollectables" class="myButton" type="button">Toggle All</button>'
        // Only for a pool that has XP.
        +       (rewardNames.xp ? '<button id="collectAllButXp" class="myButton" type="button">' + getTextForUI("collectAllButXp", "elementText") + '</button>' : '')
        +       (canCopyToAll ? '<button id="collectApplyToAll" class="myButton" type="button" title="' + getTextForUI("collectApplyToAll", "tooltip") + '">' + getTextForUI("collectApplyToAll", "elementText") + '</button>' : '')
        +       '<span id="collectApplyToAllDone"></span>'
        +    '</div>'
        + '</div>');

    const boxes = [...document.querySelectorAll<HTMLInputElement>("#HHAutoPopupGlobalPopup.menuCollectable .menuCollectablesItem")];
    const storeTicked = (): string[] => {
        const ticked = boxes.filter(box => box.checked).map(box => box.id);
        setStoredValue(listKey, JSON.stringify(ticked));
        return ticked;
    };
    const tickWhere = (isTicked: (box: HTMLInputElement) => boolean) => () => {
        boxes.forEach(box => { box.checked = isTicked(box); });
        storeTicked();
    };

    boxes.forEach(box => box.addEventListener("change", storeTicked));
    document.getElementById("toggleCollectables")?.addEventListener("click", tickWhere(box => !box.checked));
    document.getElementById("collectAllButXp")?.addEventListener("click", tickWhere(box => box.id !== "xp"));
    document.getElementById("collectApplyToAll")?.addEventListener("click", () => {
        const ticked = JSON.stringify(storeTicked());
        const others = GENERIC_COLLECT_LISTS.filter(key => key !== listKey);
        others.forEach(key => setStoredValue(key, ticked));
        const done = document.getElementById("collectApplyToAllDone");
        if (done) done.textContent = getTextForUI("collectAppliedToAll", "elementText").replace("{n}", String(others.length));
    });
}

function renderBoxes(rewardNames: Record<string, string>, ticked: string[]): string {
    return Object.entries(rewardNames).map(([id, name]) =>
        '<label class="HHCollectablesItem"><input id="' + id + '" class="menuCollectablesItem" type="checkbox" '
        + (ticked.includes(id) ? "checked" : "") + '><span>' + name + '</span></label>').join("");
}
