import { fieldedTeamTheme, themeFromElementCounts, themeFromTeamData } from "../../src/mechanics/teamTheme";
import { emptyTeamSlot, themedTeam } from "../testHelpers/TeamData";

describe('themeFromElementCounts', () => {
    it('needs three girls of one element, otherwise Balanced', () => {
        expect(themeFromElementCounts({ sun: 2, fire: 2, water: 3 })).toBe('water');
        expect(themeFromElementCounts({ sun: 2, fire: 2, water: 2 })).toBe('balanced');
        expect(themeFromElementCounts({})).toBe('balanced');
    });

    it('picks the larger stack when two elements clear the threshold', () => {
        expect(themeFromElementCounts({ sun: 3, fire: 4 })).toBe('fire');
    });
});

describe('the stored theme', () => {
    beforeEach(() => localStorage.clear());

    it('reads anything that is not a known theme as none', () => {
        const readStored = (text: string) => {
            localStorage.setItem("HHAuto_Temp_teamTheme", text);
            return fieldedTeamTheme.read();
        };
        expect(readStored('sun')).toBe('sun');
        expect(readStored('balanced')).toBe('balanced');
        expect(readStored('')).toBeNull();
        expect(readStored('elemental')).toBeNull();
    });

    it('is none before a team was seen', () => {
        expect(fieldedTeamTheme.read()).toBeNull();
    });
});

describe('themeFromTeamData', () => {
    it('takes the theme the game declares', () => {
        expect(themeFromTeamData(themedTeam)).toBe('darkness');
    });

    it('falls back to theme_elements when theme is absent or unknown', () => {
        const { theme: _drop, ...withoutTheme } = themedTeam;
        expect(themeFromTeamData(withoutTheme)).toBe('darkness');
        expect(themeFromTeamData({ ...themedTeam, theme: 'elemental' })).toBe('darkness');
    });

    it('reads a themeless but manned team as Balanced', () => {
        expect(themeFromTeamData({ ...themedTeam, theme: null, theme_elements: [] }))
            .toBe('balanced');
    });

    it('reads an empty team slot as no theme at all', () => {
        expect(emptyTeamSlot.girls).toHaveLength(0);
        expect(themeFromTeamData(emptyTeamSlot)).toBeNull();
        expect(themeFromTeamData(null)).toBeNull();
        expect(themeFromTeamData(undefined)).toBeNull();
    });
});
