import { readTimeUnitLabels } from "../../src/game/timeUnitLabels";

describe("timeUnitLabels", () => {
    const frenchPage = {
        __: {
            DateTime: {
                time_short_days: "j",
                time_short_hours: "h",
                time_short_min: "m",
                time_short_sec: "s",
            },
        },
    };

    afterEach(() => {
        delete unsafeWindow.Phoenix;
    });

    it("gives the English labels on a page without Phoenix", () => {
        expect(readTimeUnitLabels()).toEqual({ days: "d", hours: "h", minutes: "m", seconds: "s" });
    });

    it("gives the labels of the page", () => {
        unsafeWindow.Phoenix = frenchPage;

        expect(readTimeUnitLabels()).toEqual({ days: "j", hours: "h", minutes: "m", seconds: "s" });
    });

    it("lets convertTimeToInt read a timer in the page's language", () => {
        unsafeWindow.Phoenix = frenchPage;

        jest.isolateModules(() => {
            const { convertTimeToInt } = require("../../src/Helper/TimeHelper");
            // 2 * 86400 + 5 * 3600 + 30 * 60 + 4
            expect(convertTimeToInt("2j 5h 30m 4s")).toBe(192604);
        });
    });
});
