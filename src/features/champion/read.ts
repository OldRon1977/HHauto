// read.ts -- the champions on the map, with what the player wants of them.

import { readLockedStage, readMapChampions } from "../../game/championMapPage";
import { readEventChampionGirls } from "../../mechanics/eventGirls";
import { judgeEventGirl } from "./decide";
import type { Champion } from "./decide";
import { championFilter, forceStartForEventGirlEnabled } from "./state";

export function readChampions(): Champion[] {
    const wantedIds = championFilter.read().map(Number);
    const eventGirls = forceStartForEventGirlEnabled.read() ? readEventChampionGirls() : [];

    return readMapChampions().map(({ id, impression, restSeconds }) => {
        const girls = eventGirls.filter((girl) => Number(girl.champ_id) === id);
        const eventGirl = girls.length > 0
            ? judgeEventGirl(readLockedStage(id), girls.map((girl) => Number(girl.girl_id)))
            : "none";
        const started = impression !== "0";
        let timer = restSeconds ?? (started ? 0 : -1);
        // Only for a girl who can still be won: a champion who looks ready but
        // is not fought makes the script come back on every tick (#1771).
        if (timer < 0 && eventGirl === "available") timer = 0;
        return { id, impression, started, timer, inFilter: wantedIds.includes(id), eventGirl, eventId: girls[0]?.event_id };
    });
}
