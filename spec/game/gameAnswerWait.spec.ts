import {
    installAjaxTracker,
    waitForGameAnswer,
    _resetAjaxTrackerForTests,
} from "../../src/game/ajaxTracker";

type XhrCtor = new (completeAfterMs?: number) => { open(m: string, u: string): void; send(): void };
const g = globalThis as unknown as { XMLHttpRequest: XhrCtor };

// Holds the timing of the wait: a 150 ms lead, then the AJAX-idle wait bounded
// by the caller's budget, then a 250 ms settle.
class FakeXhr {
    public status = 200;
    private listeners: { [k: string]: Array<() => void> } = {};
    constructor(private completeAfterMs = 0) {}
    addEventListener(name: string, cb: () => void): void {
        (this.listeners[name] = this.listeners[name] || []).push(cb);
    }
    open(_method: string, _url: string): void { /* hooked by the tracker */ }
    send(): void {
        setTimeout(() => (this.listeners["loadend"] || []).forEach((cb) => cb()), this.completeAfterMs);
    }
}

function startRequest(ms: number): void {
    const xhr = new g.XMLHttpRequest(ms);
    xhr.open("POST", "/ajax.php");
    xhr.send();
}

describe("waiting for the game's answer", () => {
    let realXhr: XhrCtor;

    beforeEach(() => {
        _resetAjaxTrackerForTests();
        realXhr = g.XMLHttpRequest;
        g.XMLHttpRequest = FakeXhr;
        installAjaxTracker();
    });

    afterEach(() => {
        g.XMLHttpRequest = realXhr;
        _resetAjaxTrackerForTests();
    });

    it("idle -> true after the lead and the settle", async () => {
        const start = Date.now();
        await expect(waitForGameAnswer()).resolves.toBe(true);
        expect(Date.now() - start).toBeGreaterThanOrEqual(390);
    });

    it("an answer inside the budget -> true", async () => {
        startRequest(300);
        await expect(waitForGameAnswer(1000)).resolves.toBe(true);
    });

    it("no answer inside the budget -> false, bounded by it", async () => {
        startRequest(5000);
        const start = Date.now();
        await expect(waitForGameAnswer(300)).resolves.toBe(false);
        const took = Date.now() - start;
        expect(took).toBeGreaterThanOrEqual(150 + 300 + 250 - 10);
        expect(took).toBeLessThan(2000);
    });
});
