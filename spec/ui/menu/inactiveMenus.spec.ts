import { maskInactiveMenus } from "../../../src/ui/menu/inactiveMenus";
import { MockHelper } from "../../testHelpers/MockHelpers";

const GROUPS = ["isEnabledPantheon", "isEnabledPowerPlaces", "isEnabledShop", "isEnabledSomethingElse"];

describe("the groups of features a game does not have", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    afterEach(() => {
        document.body.innerHTML = "";
        restoreLocation();
    });

    it.each([
        { game: "Hentai Heroes", host: "www.hentaiheroes.com", hidden: [] },
        { game: "Horny Heroes", host: "www.hornyheroes.com", hidden: ["isEnabledPantheon", "isEnabledPowerPlaces"] },
    ])("are hidden in $game", ({ host, hidden }) => {
        MockHelper.mockDomain(host, "/home.html");
        document.body.innerHTML = GROUPS.map((id) => `<div id="${id}"></div>`).join("");

        maskInactiveMenus();

        expect(GROUPS.filter((id) => document.getElementById(id)!.style.display === "none")).toEqual(hidden);
    });
});
