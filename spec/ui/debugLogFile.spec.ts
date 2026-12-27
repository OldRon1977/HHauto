// Declares the list below; only declared values are exported.
import "../../src/features/pathOfAttraction/state";
import "../../src/config/HHStoredVars";
import { describeTimeZone, saveDebugLog } from "../../src/ui/debugLogFile";

const LIST_KEY = "HHAuto_Setting_autoPoACollectablesList";

const dateAt = (timezoneOffset: number) => {
    const date = new Date(1_700_000_000_000);
    date.getTimezoneOffset = () => timezoneOffset;
    return date;
};

describe("describeTimeZone", () => {
    it.each([
        [-120, "UTC+02:00"],
        [210, "UTC-03:30"],
        [0, "UTC+00:00"],
    ])("names the offset of %i minutes", (offset, expected) => {
        // The zone's name, where Intl knows one, stands in front.
        expect(describeTimeZone(dateAt(offset)).split(", ").pop()).toBe(expected);
    });
});

describe("saving the debug log", () => {
    const globals = window as unknown as { GM_info?: unknown };
    const savedInfo = globals.GM_info;
    const savedCreateObjectURL = URL.createObjectURL;

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
        globals.GM_info = savedInfo;
        URL.createObjectURL = savedCreateObjectURL;
        localStorage.clear();
    });

    it("offers a JSON file with the script, the page and the stored values", async () => {
        jest.useFakeTimers();
        jest.setSystemTime(1_700_000_000_000);
        globals.GM_info = { script: { version: "9.9.9" }, scriptHandler: "TestMonkey", version: "1.2.3" };
        localStorage.setItem(LIST_KEY, '["gems"]');
        let content: Blob | undefined;
        // jsdom has no createObjectURL.
        URL.createObjectURL = jest.fn((blob: Blob) => { content = blob; return "blob:log"; });
        let fileName = "";
        jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            fileName = this.download;
        });

        saveDebugLog();

        expect(fileName).toBe("HH_DebugLog_1700000000000.log");
        expect(content!.type).toBe("application/json");
        jest.useRealTimers();
        const text = await new Promise<string>(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsText(content!);
        });
        const log = JSON.parse(text) as Record<string, unknown>;
        expect(Object.keys(log).slice(0, 7)).toEqual([
            "HHAuto_browserVersion", "HHAuto_scriptHandler", "HHAuto_version", "HHAuto_HHSite",
            "HHAuto_timeZone", "HHAuto_storageSize", "HHAuto_storageBreakdown",
        ]);
        expect(log.HHAuto_version).toBe("9.9.9");
        expect(log.HHAuto_scriptHandler).toBe("TestMonkey 1.2.3");
        expect(log.HHAuto_HHSite).toBe("http://localhost");
        expect(log["localStorage." + LIST_KEY]).toBe('["gems"]');
    });
});
