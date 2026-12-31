// settingsMenu.ts -- the settings menu of the script.

export function isSettingsMenuOpen(): boolean {
    const menu = document.getElementById("sMenu");
    return menu !== null && menu.style.display !== "none";
}
