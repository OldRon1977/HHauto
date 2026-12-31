// Declares autoBuyBoostersFilter with its second check.
import "../../../src/features/market/state";
import { bindFieldChecks, recheckMenuFields } from "../../../src/ui/menu/fieldChecks";

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const isRed = (id: string) => field(id).style.backgroundColor === "red";

function type(id: string, text: string): void {
    field(id).value = text;
    field(id).dispatchEvent(new Event("input"));
}

function showFields(digits: string, buyList = ""): void {
    document.body.innerHTML = `
        <div id="sMenu">
            <input id="digits" pattern="[0-9]+" value="${digits}">
            <input id="autoBuyBoostersFilter" pattern="[^x]+" value="${buyList}">
            <input id="free" value="anything">
        </div>
        <input id="outside" pattern="[0-9]+" value="text">`;
}

describe("the check of the menu fields", () => {
    afterEach(() => { document.body.innerHTML = ""; });

    it("turns a field red at once when its text does not fit, and no other", () => {
        showFields("text");
        bindFieldChecks();
        expect(["digits", "autoBuyBoostersFilter", "free", "outside"].map(isRed)).toEqual([true, false, false, false]);
    });

    it("follows what the player types", () => {
        showFields("12");
        bindFieldChecks();
        expect(isRed("digits")).toBe(false);
        type("digits", "12a");
        expect(isRed("digits")).toBe(true);
        type("digits", "12");
        expect(isRed("digits")).toBe(false);
    });

    // The same booster on two entries: which amount counts is not clear (#1844).
    it("rejects a booster that stands twice in the list to buy, from the start and while typing", () => {
        showFields("1", "B1:5;B1:9");
        bindFieldChecks();
        expect(isRed("autoBuyBoostersFilter")).toBe(true);
        expect(field("autoBuyBoostersFilter").validationMessage)
            .toBe("Each booster may appear only once -- B1 is listed twice.");
        type("autoBuyBoostersFilter", "B1:5;B2:9");
        expect(isRed("autoBuyBoostersFilter")).toBe(false);
        type("autoBuyBoostersFilter", "B1:5;B1:9");
        expect(isRed("autoBuyBoostersFilter")).toBe(true);
    });

    it("finds a wrong value the script has written itself", () => {
        showFields("12");
        bindFieldChecks();
        field("digits").value = "text";
        expect(isRed("digits")).toBe(false);
        recheckMenuFields();
        expect(isRed("digits")).toBe(true);
    });
});
