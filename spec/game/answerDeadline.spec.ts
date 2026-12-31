import { startAnswerDeadline } from "../../src/game/answerDeadline";

describe("startAnswerDeadline", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("gives up when the deadline has passed", () => {
        const giveUp = jest.fn();
        startAnswerDeadline(giveUp, 8000);
        jest.advanceTimersByTime(7999);
        expect(giveUp).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(giveUp).toHaveBeenCalledTimes(1);
    });

    it("does not give up once it is stopped", () => {
        const giveUp = jest.fn();
        const stop = startAnswerDeadline(giveUp, 8000);
        jest.advanceTimersByTime(5000);
        stop();
        jest.advanceTimersByTime(10_000);
        expect(giveUp).not.toHaveBeenCalled();
    });
});
