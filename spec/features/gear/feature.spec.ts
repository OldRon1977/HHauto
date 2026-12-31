import { gear } from "../../../src/features/gear/feature";
import { resolveTheme } from "../../../src/features/gear/theme";
import { emptyTeamSlot, themedTeam } from "../../testHelpers/TeamData";

const THEME_KEY = "HHAuto_Temp_teamTheme";

function showTeams(teams: unknown): void {
    (unsafeWindow as unknown as { teams_data: unknown }).teams_data = teams;
}

beforeEach(() => {
    localStorage.clear();
    showTeams(undefined);
});

afterEach(() => showTeams(undefined));

describe("the theme on the team list", () => {
    it("stores the theme of the team selected for battle, not of the first one", () => {
        showTeams({
            1: { ...themedTeam, theme: "sun", selected_for_battle_type: [] },
            2: { ...themedTeam, theme: "water", selected_for_battle_type: ["leagues"] },
        });
        gear.onPage();
        expect(localStorage.getItem(THEME_KEY)).toBe("water");
    });

    it("takes the first team with girls when none is selected", () => {
        showTeams({
            1: { ...emptyTeamSlot, selected_for_battle_type: [] },
            2: { ...themedTeam, theme: "fire", selected_for_battle_type: [] },
        });
        gear.onPage();
        expect(localStorage.getItem(THEME_KEY)).toBe("fire");
    });

    it("keeps the stored theme when the page lists no team", () => {
        localStorage.setItem(THEME_KEY, "stone");
        gear.onPage();
        showTeams({ 1: { ...emptyTeamSlot, selected_for_battle_type: [] } });
        gear.onPage();
        expect(localStorage.getItem(THEME_KEY)).toBe("stone");
    });
});

describe("resolveTheme", () => {
    it("prefers the stored theme over the page", () => {
        localStorage.setItem(THEME_KEY, "balanced");
        showTeams({ 1: { ...themedTeam, theme: "sun", selected_for_battle_type: ["leagues"] } });
        expect(resolveTheme()).toBe("balanced");
    });

    it("falls back to the page when nothing usable is stored", () => {
        showTeams({ 1: { ...themedTeam, theme: "sun", selected_for_battle_type: ["leagues"] } });
        expect(resolveTheme()).toBe("sun");
        localStorage.setItem(THEME_KEY, "elemental");
        expect(resolveTheme()).toBe("sun");
    });

    it("knows no theme on a page without teams", () => {
        expect(resolveTheme()).toBeNull();
    });
});
