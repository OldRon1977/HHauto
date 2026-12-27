// The module keeps the popup handed in, so each test loads it anew.
function load() {
    jest.resetModules();
    return require("../../src/mechanics/collectChoice") as typeof import("../../src/mechanics/collectChoice");
}

describe("askWhatToCollect", () => {
    it("fails loudly while no popup is handed in", () => {
        const { askWhatToCollect, defineCollectList } = load();
        const list = defineCollectList("Setting_list");
        expect(() => askWhatToCollect(list, "label"))
            .toThrow("askWhatToCollect used before setCollectChoicePopup() was called");
    });

    it("opens the popup for the list and the text it is asked for", () => {
        const { askWhatToCollect, defineCollectList, setCollectChoicePopup } = load();
        const list = defineCollectList("Setting_list");
        const popup = jest.fn();
        setCollectChoicePopup(popup);
        askWhatToCollect(list, "label");
        expect(popup.mock.calls).toEqual([[list, "label", undefined]]);
    });
});
