// The module keeps the popup handed in, so each test loads it anew.
function load() {
    jest.resetModules();
    return require("../../src/mechanics/collectChoice") as typeof import("../../src/mechanics/collectChoice");
}

describe("askWhatToCollect", () => {
    it("fails loudly while no popup is handed in", () => {
        const { askWhatToCollect } = load();
        expect(() => askWhatToCollect("HHAuto_Setting_list", "label"))
            .toThrow("askWhatToCollect used before setCollectChoicePopup() was called");
    });

    it("opens the popup for the list and the text it is asked for", () => {
        const { askWhatToCollect, setCollectChoicePopup } = load();
        const popup = jest.fn();
        setCollectChoicePopup(popup);
        askWhatToCollect("HHAuto_Setting_list", "label");
        expect(popup.mock.calls).toEqual([["HHAuto_Setting_list", "label"]]);
    });
});
