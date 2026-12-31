import { isDisplayedHHPopUp } from "../../src/ui/HHPopup";
import { HHAuto_ToolTips } from "../../src/ui/i18n/empty";
import { showTranslationPopup } from "../../src/ui/translationPopup";

const globals = window as unknown as { GM_info?: unknown };
const saved = {
    GM_info: globals.GM_info,
    createObjectURL: URL.createObjectURL,
    en: HHAuto_ToolTips.en,
    de: HHAuto_ToolTips.de,
};

let content: Blob | undefined;
let fileName: string;

const cell = (item: string, type: string) =>
    document.querySelector<HTMLElement>(`#HH_TranslateTo_${item} [type="${type}"]`)!;
const save = () => document.getElementById("saveTranslationAsTxt")!.click();
const readContent = () => {
    jest.useRealTimers();
    return new Promise<string>(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(content!);
    });
};

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(1_700_000_000_000);
    document.body.innerHTML = "";
    document.documentElement.lang = "de_DE";
    globals.GM_info = { script: { version: "9.9.9" }, version: "1.2.3" };
    // A small table of invented texts in place of the real ones.
    HHAuto_ToolTips.en = {
        translate: { version: "1.0.0", elementText: "Translate" },
        saveTranslationText: { version: "1.0.0", elementText: "Help" },
        saveTranslation: { version: "1.0.0", elementText: "Save translation" },
        sample: { version: "2.0.0", elementText: "Alpha", tooltip: "Alpha tip" },
        bare: { version: "3.0.0", elementText: "Beta", tooltip: "" },
    };
    HHAuto_ToolTips.de = {
        sample: { version: "2.0.0", elementText: "Anton", tooltip: "Anton Hinweis" },
    };
    content = undefined;
    fileName = "";
    // jsdom has no createObjectURL.
    URL.createObjectURL = jest.fn((blob: Blob) => { content = blob; return "blob:translation"; });
    jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        fileName = this.download;
    });
    showTranslationPopup();
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    document.documentElement.lang = "";
    globals.GM_info = saved.GM_info;
    URL.createObjectURL = saved.createObjectURL;
    HHAuto_ToolTips.en = saved.en;
    HHAuto_ToolTips.de = saved.de;
});

describe("the translation popup", () => {
    it("has one row for each English text", () => {
        expect(isDisplayedHHPopUp()).toBe("translationPopUp");
        expect(Array.from(document.querySelectorAll(".tItemsTBody tr"), row => row.id)).toEqual([
            "HH_TranslateTo_translate",
            "HH_TranslateTo_saveTranslationText",
            "HH_TranslateTo_saveTranslation",
            "HH_TranslateTo_sample",
            "HH_TranslateTo_bare",
        ]);
        expect(cell("sample", "elementText").innerHTML).toBe("Anton");
        expect(cell("bare", "elementText").className).toBe("tEditableDiv tReworkedCell");
        expect(cell("bare", "tooltip").hasAttribute("contenteditable")).toBe(false);
    });

    it("opens with empty cells in a language without any translation", async () => {
        document.body.innerHTML = "";
        document.documentElement.lang = "ja_JP";
        showTranslationPopup();
        expect(isDisplayedHHPopUp()).toBe("translationPopUp");
        expect(cell("sample", "elementText").innerHTML).toBe("");
        cell("sample", "elementText").innerHTML = "Berta";
        save();
        expect(await readContent()).toBe(
            'Translated to : ja\n'
            + 'From version : 9.9.9\n'
            + 'HHAuto_ToolTips.sample = { version: "2.0.0", elementText: "Berta"};\n');
    });

    it("offers no file when nothing was changed", () => {
        save();
        expect(content).toBeUndefined();
        expect(fileName).toBe("");
    });

    it("writes a changed translation into the file", async () => {
        cell("sample", "elementText").innerHTML = "Berta";
        save();
        expect(fileName).toBe("HH_TranslateTo_de_1700000000000.txt");
        expect(content!.type).toBe("text/plain");
        expect(await readContent()).toBe(
            'Translated to : de\n'
            + 'From version : 9.9.9\n'
            + 'HHAuto_ToolTips.sample = { version: "2.0.0", elementText: "Berta", tooltip: "Anton Hinweis"};\n');
    });

    it("closes the line of a text without tooltip", async () => {
        cell("bare", "elementText").innerHTML = "Cesar";
        save();
        expect(await readContent()).toBe(
            'Translated to : de\n'
            + 'From version : 9.9.9\n'
            + 'HHAuto_ToolTips.bare = { version: "3.0.0", elementText: "Cesar"};\n');
    });

    it("writes one line for each changed text", async () => {
        cell("translate", "elementText").innerHTML = "Dora";
        cell("sample", "elementText").innerHTML = "Berta";
        save();
        expect(await readContent()).toBe(
            'Translated to : de\n'
            + 'From version : 9.9.9\n'
            + 'HHAuto_ToolTips.translate = { version: "1.0.0", elementText: "Dora"};\n'
            + 'HHAuto_ToolTips.sample = { version: "2.0.0", elementText: "Berta", tooltip: "Anton Hinweis"};\n');
    });
});
