// read.ts -- whether the player is in a club.

import { logHHAuto } from "../../core/log/log";
import { getHHVars } from "../../game/gameVars";

/** Only a club id of null or false means no club; data that cannot be read counts as none. */
export function readIsInClub(): boolean {
    let clubId = null;
    try {
        clubId = getHHVars("Chat_vars.CLUB_INFO.id_club", false);
    } catch (e) {
        logHHAuto("Catched error : Couldn't parse CLUB_INFO : " + e);
    }
    return clubId !== null && clubId !== false;
}
