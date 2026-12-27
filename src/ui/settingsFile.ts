// settingsFile.ts -- the settings as a file: "Save config" and "Load config" of
// the settings menu.
import { nowMs } from "../core/clock";
import { looksLikeJson } from "../core/json";
import { logHHAuto } from "../core/log/log";
import { exportSettings } from "../core/state/storedValues";
import { getStorageItem } from "../core/storage/storage";
import { safeReload } from "../game/PageNavigationService";
import { fillHHPopUp } from "./HHPopup";
import { getTextForUI } from "./i18n/getTextForUI";

/** Offers the settings as a download. */
export function saveSettingsFile(): void {
    const link = document.createElement("a");
    link.download = `HH_SaveSettings_${nowMs()}.json`;
    link.href = URL.createObjectURL(new Blob([JSON.stringify(exportSettings())], { type: "application/json" }));
    link.click();
}

/** Opens the popup that takes a settings file. */
export function showSettingsFileLoader(): void {
    // getMenuValues (ui/menu/MenuSettings.ts) knows the popup by the class
    // "loadConfig": while it is open, the menu does not overwrite what was loaded.
    fillHHPopUp("loadConfig", getTextForUI("loadConfig", "elementText"),
        '<p>After you select the file the settings will be automatically updated.</p>'
        + '<p> If nothing happened, then the selected file contains errors.</p>'
        + '<p id="LoadConfError"style="color:#f53939;"></p>'
        + '<p><label><input type="file" id="myfile" accept=".json" name="myfile"> </label></p>');
    const input = document.getElementById("myfile") as HTMLInputElement;
    input.addEventListener("change", () => {
        showError(" ");
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => loadSettings(String(reader.result));
        reader.readAsText(file);
    });
}

/** Stores what the text of a settings file holds and reloads the page. */
export function loadSettings(fileText: string): void {
    if (!looksLikeJson(fileText)) {
        showError("Selected file broken!");
        logHHAuto("the json is Not ok");
        return;
    }
    logHHAuto("the json is ok");
    for (const [exportName, value] of Object.entries(JSON.parse(fileText) as Record<string, unknown>)) {
        // An exported file holds null for every setting the player never
        // touched. Web storage would turn it into the text "null", which reads
        // back as null and breaks the lists (#1846). Left out, the value gets
        // its default on the next start.
        if (value === null || value === undefined) {
            logHHAuto(`${exportName}: not set in the file, keeping the default`);
            continue;
        }
        logHHAuto(`${exportName}:${value}`);
        const [storageName, key] = exportName.split(".");
        getStorageItem(storageName)[key] = value;
    }
    // Waits for a request of the game that is still open, so the reload does
    // not cancel it (#1598).
    safeReload();
}

function showError(text: string): void {
    const line = document.getElementById("LoadConfError");
    if (line) line.innerText = text;
}
