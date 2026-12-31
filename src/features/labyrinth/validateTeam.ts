// validateTeam.ts -- the Validate button of the labyrinth team editor.
//
// The game ships #validate-team disabled, enables it once the team holds
// MIN_TEAM_SIZE girls (1 in the labyrinth editor, measured), and disables
// it again on the click while it saves the team (action=edit_team). Only
// a successful save navigates on; a failed one leaves the button disabled
// for good (edit_team.js). Clicking only an enabled button is therefore not
// enough: a disabled one means clicking nothing on every tick (measured on a
// user log, 114 rounds in four minutes until the player left the page by
// hand). So a button that stays disabled for VALIDATE_GRACE_MS reloads the
// editor once and, if that does not help, pauses the labyrinth for
// EDITOR_STUCK_PAUSE_SECONDS. The game's answer to a failed save is logged,
// so the cause can be read from the log.

import { nowMs } from "../../core/clock";
import { logHHAuto } from "../../core/log/log";
import { setTimer } from "../../core/timers/timers";
import { ConfigHelper } from "../../game/ConfigHelper";
import { describeTeamPlaces, findValidateButton, onTeamSaveAnswer } from "../../game/labyrinthTeamPage";
import { gotoPage, safeReload } from "../../game/PageNavigationService";
import { editorReload } from "./state";

/** How long Validate may stay disabled -- a save and its navigation take a few seconds. */
const VALIDATE_GRACE_MS = 15_000;
/** A reload this recent counts as tried already. */
const EDITOR_RELOAD_WINDOW_MS = 10 * 60 * 1000;
const EDITOR_STUCK_PAUSE_SECONDS = 30 * 60;

/** Since when Validate is seen disabled on this page; reset by every page load. */
let validateBlockedSince = 0;
let saveWatchInstalled = false;
let lastTeamSaveAnswer = "none";

/** Log the game's answer when it refuses to save the team. */
function watchTeamSave(): void {
    if (saveWatchInstalled) return;
    saveWatchInstalled = true;
    onTeamSaveAnswer((status, body) => {
        const ok = status === 200 && (body as { success?: unknown })?.success !== false;
        lastTeamSaveAnswer = `HTTP ${status} ${JSON.stringify(body ?? null).slice(0, 200)}`;
        if (!ok) logHHAuto(`Labyrinth team save refused: ${lastTeamSaveAnswer}`);
    });
}

/**
 * Press Validate on a full team, or get out of an editor whose Validate
 * stays disabled. True keeps the labyrinth block, false releases it.
 */
export function validateTeam(): boolean {
    watchTeamSave();
    const validate = findValidateButton();
    if (validate.length > 0 && !validate.prop('disabled')) {
        validateBlockedSince = 0;
        validate.trigger('click');
        return true;
    }
    const now = nowMs();
    if (validateBlockedSince === 0) validateBlockedSince = now;
    if (now - validateBlockedSince < VALIDATE_GRACE_MS) return true;

    const detail = `slots ${describeTeamPlaces()}, button ${validate.length > 0 ? 'disabled' : 'missing'},`
        + ` last save answer ${lastTeamSaveAnswer}`;
    const reloadedAt = editorReload.read()?.reloadedAt ?? 0;
    if (now - reloadedAt > EDITOR_RELOAD_WINDOW_MS) {
        logHHAuto(`Labyrinth team editor: Validate stays disabled on a full team (${detail}). Reloading the editor once.`);
        editorReload.write({ reloadedAt: now });
        safeReload();
        return true;
    }
    logHHAuto(`Labyrinth team editor: Validate still disabled after a reload (${detail}).`
        + ` Pausing the labyrinth for ${EDITOR_STUCK_PAUSE_SECONDS / 60} minutes.`);
    editorReload.clear();
    setTimer('nextLabyrinthTime', EDITOR_STUCK_PAUSE_SECONDS);
    gotoPage(ConfigHelper.getHHScriptVars("pagesIDHome"));
    return false;
}
