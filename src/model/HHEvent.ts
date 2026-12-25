// HHEvent as returned by EventModule.getEvent(): the event type, a flag per
// supported event kind, and isEnabled. The stored event list is
// mechanics/eventRegistry.ts, the event data the event page carries is
// game/types/HHEventData.ts.

/** Return type of EventModule.getEvent() */
export interface HHEvent {
    eventTypeKnown: boolean;
    eventId: string;
    eventType: string;
    isPlusEvent: boolean;
    isPlusEventMythic: boolean;
    isBossBangEvent: boolean;
    isSultryMysteriesEvent: boolean;
    isDPEvent: boolean;
    isLivelyScene: boolean;
    isPoa: boolean;
    isCumback: boolean;
    isKinky: boolean;
    isEnabled: boolean;
}
