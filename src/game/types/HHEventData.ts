// The event data the event page carries, in window.event_data or
// window.current_event.

import { KKEventGirl } from "./KKEventGirl";

export interface HHEventData {
    girls?: KKEventGirl[];
    event_name?: string;
    [key: string]: unknown;
}
