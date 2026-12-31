import "../../../src/app/stateSetup";
import { HHEnvVariables } from "../../../src/game/HHEnvVariables";
import { maskInactiveMenus } from "../../../src/ui/menu/inactiveMenus";
import { getMenu } from "../../../src/ui/menu/MenuTemplate";
import { MockHelper } from "../../testHelpers/MockHelpers";

const GROUPS = ["isEnabledPantheon", "isEnabledPowerPlaces", "isEnabledShop", "isEnabledLabyrinth", "isEnabledSomethingElse"];

const gm = GM as unknown as { info?: unknown };

const isHidden =(id: string) => document.getElementById(id)!.style.display === "none";

describe("the groups of features a game does not have", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => { gm.info = { script: { version: "1.2.3" } }; });

    afterEach(() => {
        delete gm.info;
        document.body.innerHTML = "";
        restoreLocation();
    });

    it.each([
        { game: "Hentai Heroes", host: "www.hentaiheroes.com", hidden: [] },
        { game: "Horny Heroes", host: "www.hornyheroes.com", hidden: ["isEnabledPantheon", "isEnabledPowerPlaces", "isEnabledLabyrinth"] },
    ])("are hidden in $game", ({ host, hidden }) => {
        MockHelper.mockDomain(host, "/home.html");
        document.body.innerHTML = GROUPS.map((id) => `<div id="${id}"></div>`).join("");

        maskInactiveMenus();

        expect(GROUPS.filter(isHidden)).toEqual(hidden);
    });

    it("can be hidden for every group of the menu", () => {
        MockHelper.mockDomain("www.hentaiheroes.com", "/home.html");
        document.body.innerHTML = getMenu();
        const ids = Array.from(document.querySelectorAll('[id^="isEnabled"]'), (group) => group.id);
        const variables = HHEnvVariables["HH_prod"] as unknown as Record<string, unknown>;
        const saved = { ...variables };
        try {
            for (const id of ids) variables[id] = false;
            maskInactiveMenus();
        } finally {
            for (const id of ids) delete variables[id];
            Object.assign(variables, saved);
        }

        expect(ids).toContain("isEnabledLabyrinth");
        expect(ids.filter((id) => !isHidden(id))).toEqual([]);
    });
});
