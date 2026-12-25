/**
 * MythicEvent.spec.ts -- the wave timer (#1962).
 *
 * An expired eventMythicNextWave sends the pipeline to the event page. The
 * visit has to end that state whatever the page shows, or the page is loaded
 * again on every tick.
 */
import { MythicEvent } from "../../../src/Module/Events/MythicEvent";
import { checkTimerMustExist, getSecondsLeft, getTimer, setTimer } from "../../../src/core/timers/timers";
import { EventGirl } from "../../../src/model/EventGirl";
import { EventList } from "../../../src/mechanics/eventRegistry";
import { HHEvent } from "../../../src/model/HHEvent";
import { HHEventData } from "../../../src/game/types/HHEventData";
import { MockHelper } from "../../testHelpers/MockHelpers";

const EVENT_ID = "mythic_event_307";
const hhEvent = { eventId: EVENT_ID, eventType: "mythic", isPlusEventMythic: true } as HHEvent;

/** The shard panel the module reads; jsdom has no innerText of its own. */
function renderPage(panel: { shards: number; timer?: string } | null) {
    const info = panel === null ? "" : `<div class="shards-info"><span class="number"></span>${panel.timer === undefined ? "" : '<span class="timer"></span>'}</div>`;
    document.body.innerHTML = `<div id="contains_all"><div id="events"><div class="nc-panel">
        <div class="timer"><span rel="expires">20h</span></div>
        <div class="nc-panel-body"><div class="nc-event-reward-container">
            <div class="nc-events-prize-locations-container">${info}</div></div></div>
        </div></div></div>`;
    if (panel === null) return;
    (document.querySelector(".shards-info .number") as HTMLElement).innerText = String(panel.shards);
    if (panel.timer !== undefined) (document.querySelector(".shards-info .timer") as HTMLElement).innerText = panel.timer;
}

function parse(girlShards = 74): { list: EventList; girls: EventGirl[] } {
    const list: EventList = {};
    const girls: EventGirl[] = [];
    const data = { girls: [{ id_girl: 1, name: "Girl", shards: girlShards, source: { name: "event_troll", anchor_source: { url: "/troll-pre-battle.html?id_opponent=4" } } }] };
    MythicEvent.parse(hhEvent, list, data as unknown as HHEventData, girls, []);
    return { list, girls };
}

describe("MythicEvent.parse -- wave timer (#1962)", () => {
    beforeEach(() => {
        MockHelper.mockDomain();
        setTimer("eventMythicNextWave", -10);
        expect(checkTimerMustExist("eventMythicNextWave")).toBe(true);
    });

    it("takes the next wave from the page", () => {
        renderPage({ shards: 0, timer: "15m" });
        parse();
        expect(getSecondsLeft("eventMythicNextWave")).toBeGreaterThan(800);
    });

    it("lists the girl again once the wave is on", () => {
        renderPage({ shards: 20, timer: "15m" });
        expect(parse().girls).toHaveLength(1);
    });

    it("does not call for another visit when the page has counted down to 0", () => {
        renderPage({ shards: 0, timer: "0s" });
        parse();
        expect(checkTimerMustExist("eventMythicNextWave")).toBe(false);
        expect(getSecondsLeft("eventMythicNextWave")).toBeGreaterThan(50);
    });

    it("ends the expired timer when the page shows no wave, no panel or an owned girl", () => {
        const last = () => { renderPage({ shards: 0 }); return parse().list[EVENT_ID]["isCompleted"]; };
        expect(last()).toBe(true);
        expect(getTimer("eventMythicNextWave")).toBe(-1);

        setTimer("eventMythicNextWave", -10);
        renderPage(null);
        parse();
        expect(getTimer("eventMythicNextWave")).toBe(-1);

        setTimer("eventMythicNextWave", -10);
        renderPage({ shards: 20, timer: "15m" });
        parse(100);
        expect(getTimer("eventMythicNextWave")).toBe(-1);
    });
});
