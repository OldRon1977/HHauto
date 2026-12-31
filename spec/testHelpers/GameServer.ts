// GameServer.ts -- the game's server for specs that wait for an answer.
//
// Replaces the network only: XMLHttpRequest becomes a fake that answers after
// a given time. The real AJAX tracker is installed on it, so the code under
// test waits with its own functions.
import { _resetAjaxTrackerForTests, installAjaxTracker } from "../../src/game/ajaxTracker";

class FakeXhr {
    public status = 200;
    public answerMs = 0;
    public onAnswer: () => void = () => {};
    private readonly loadEnd: Array<() => void> = [];

    addEventListener(name: string, listener: () => void): void {
        if (name === "loadend") this.loadEnd.push(listener);
    }

    open(_method: string, _url: string): void { /* hooked by the tracker */ }

    send(): void {
        setTimeout(() => {
            this.onAnswer();
            this.loadEnd.forEach((listener) => listener());
        }, this.answerMs);
    }
}

export interface GameServer {
    /** A POST to /ajax.php; `onAnswer` runs when the answer arrives, before the request counts as done. */
    request(answerMs: number, onAnswer?: () => void): void;
    /** Puts the real XMLHttpRequest back and resets the tracker. */
    restore(): void;
}

export function fakeGameServer(): GameServer {
    const realXhr = window.XMLHttpRequest;
    _resetAjaxTrackerForTests();
    window.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
    installAjaxTracker();
    return {
        request(answerMs, onAnswer = () => {}) {
            const xhr = new window.XMLHttpRequest() as unknown as FakeXhr;
            xhr.answerMs = answerMs;
            xhr.onAnswer = onAnswer;
            (xhr as unknown as XMLHttpRequest).open("POST", "/ajax.php");
            (xhr as unknown as XMLHttpRequest).send();
        },
        restore() {
            _resetAjaxTrackerForTests();
            window.XMLHttpRequest = realXhr;
        },
    };
}
