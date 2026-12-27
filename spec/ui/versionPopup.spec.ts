import { defineState } from "../../src/core/state/defineState";
import { numberType, textType } from "../../src/core/state/stateTypes";
import { closeForThisVersion, countReminder, countRemindersLeft, isVersionPopupDue } from "../../src/ui/versionPopup";

const closedInVersion = defineState({ key: "Temp_specClosedIn", kind: "persistent", type: textType, default: "0" });
const reminderCount = defineState({ key: "Temp_specReminders", kind: "persistent", type: numberType, default: 0 });
const popup = { version: "2.0.0", maxReminders: 2, closedInVersion, reminderCount };

const gm = GM as unknown as { info?: unknown };
const runVersion = (version: string) => { gm.info = { script: { version } }; };

describe("a popup that belongs to one version", () => {
    beforeEach(() => {
        localStorage.clear();
        runVersion("2.0.0");
    });

    afterEach(() => {
        delete gm.info;
    });

    it.each([
        { title: "the same version", version: "2.0.0", running: "2.0.0", isDue: true },
        { title: "an older script", version: "2.0.0", running: "1.9.9", isDue: false },
        { title: "a newer script", version: "2.0.0", running: "2.0.1", isDue: false },
        { title: "no version, which means switched off", version: "0", running: "0", isDue: false },
    ])("with $title: due is $isDue", ({ version, running, isDue }) => {
        runVersion(running);
        expect(isVersionPopupDue({ ...popup, version })).toBe(isDue);
    });

    it("is not due again after it was closed", () => {
        closeForThisVersion(popup);
        expect(closedInVersion.read()).toBe("2.0.0");
        expect(isVersionPopupDue(popup)).toBe(false);
    });

    it("is due until the last reminder is used up", () => {
        expect(countReminder(popup)).toBe("1/2");
        expect(isVersionPopupDue(popup)).toBe(true);
        expect(countReminder(popup)).toBe("2/2");
        expect(countRemindersLeft(popup)).toBe(0);
        expect(isVersionPopupDue(popup)).toBe(false);
    });

    it("can be put off without a limit", () => {
        const endless = { ...popup, maxReminders: Infinity };
        reminderCount.write(1000);
        expect(countReminder(endless)).toBe("1001/∞");
        expect(isVersionPopupDue(endless)).toBe(true);
    });

    it("starts from zero after the popup of another version was closed", () => {
        closedInVersion.write("1.0.0");
        reminderCount.write(2);
        expect(isVersionPopupDue(popup)).toBe(true);
        expect(closedInVersion.read()).toBe("0");
        expect(reminderCount.read()).toBe(0);
    });

    it("keeps what it knows while another version runs", () => {
        closedInVersion.write("1.0.0");
        reminderCount.write(2);
        runVersion("3.0.0");
        expect(isVersionPopupDue(popup)).toBe(false);
        expect(closedInVersion.read()).toBe("1.0.0");
        expect(reminderCount.read()).toBe(2);
    });
});
