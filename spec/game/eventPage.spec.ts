import { readDisplayedEventId, readEventEndText } from "../../src/game/eventPage";
import { MockHelper } from "../testHelpers/MockHelpers";

describe("eventPage", () => {
    beforeEach(() => MockHelper.mockDomain());

    const showTabs = (tabs: string) => {
        document.body.innerHTML = `<div id="contains_all"><div id="events"><div class="events-list">${tabs}</div></div></div>`;
    };

    it("names the open event, not the others in the list", () => {
        showTabs(`<a class="event-title" href="/event.html?tab=event_7">A</a>
            <a class="event-title active" href="/event.html?tab=sm_event_49&sess=x">B</a>`);
        expect(readDisplayedEventId()).toBe("sm_event_49");
    });

    it("names none when no tab is open or its link has no id", () => {
        showTabs(`<a class="event-title" href="/event.html?tab=event_7">A</a>`);
        expect(readDisplayedEventId()).toBe("");
        showTabs(`<a class="event-title active" href="/event.html">A</a>`);
        expect(readDisplayedEventId()).toBe("");
    });

    it("has no end text without a countdown", () => {
        showTabs("");
        expect(readEventEndText()).toBe("");
    });
});
