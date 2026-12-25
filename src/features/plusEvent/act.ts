// act.ts -- collects the chest of the regular event.

import { logHHAuto } from "../../core/log/log";
import { findEventChestButton } from "../../game/plusEventPage";
import type { EventEntry } from "../../mechanics/eventRegistry";
import { eventChestCollectEnabled } from "./state";

/** Only once every girl is won and the player wants the chest. */
export function collectEventChest(entry: EventEntry): void {
    if (!entry.isCompleted || !eventChestCollectEnabled.read()) return;
    const button = findEventChestButton();
    if (button.length === 0) return;
    logHHAuto("Collect event chest");
    button.trigger("click");
}
