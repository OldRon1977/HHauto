// eventKinds.ts -- the events the script knows, for mechanics/eventKinds.ts.
import { bossBang } from "../features/bossBang/feature";
import { cumbackContests } from "../features/cumbackContests/feature";
import { doublePenetration } from "../features/doublePenetration/feature";
import { kinkyCumpetition } from "../features/kinkyCumpetition/feature";
import { livelyScene } from "../features/livelyScene/feature";
import { mythicEvent } from "../features/mythicEvent/feature";
import { pathOfAttraction } from "../features/pathOfAttraction/feature";
import { plusEvent } from "../features/plusEvent/feature";
import { sultryMysteries } from "../features/sultryMysteries/feature";
import { setEventKinds } from "../mechanics/eventKinds";

/** Once per page load, before the script starts. The order is the one of the visits from the home page. */
export function registerEventKinds(): void {
    setEventKinds([
        plusEvent.event,
        mythicEvent.event,
        pathOfAttraction.event,
        bossBang.event,
        sultryMysteries.event,
        cumbackContests.event,
        kinkyCumpetition.event,
        doublePenetration.event,
        livelyScene.event,
    ]);
}
