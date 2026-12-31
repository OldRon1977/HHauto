import { HHAuto_ToolTips } from '../../../src/ui/i18n/empty';
import '../../../src/ui/i18n/en';
import '../../../src/ui/i18n/de';
import '../../../src/ui/i18n/fr';
import '../../../src/ui/i18n/es';

/**
 * Keys the code never spells out in one piece: it builds them at runtime by
 * concatenation, so no plain-text search for the key finds a reference.
 *
 * Twice now a "this key is referenced nowhere" sweep has deleted keys from
 * this family -- once the nine restored in 8.10.41, then the labyrinth row
 * selectors and the harem equipment/skills popups, which reached the screen
 * as "en/<key>/elementText not found." until 8.10.46. This list is the
 * counter-evidence: each entry names the call site that builds it.
 */
const BUILT_AT_RUNTIME: ReadonlyArray<readonly [string, string]> = [
    // features/labyrinth/teamEditor.ts: CLASS_SELECT_ID + row for Back/Mid/Front
    ['autoLabyrinthBuildBack', "showTeamTools, CLASS_SELECT_ID + row"],
    ['autoLabyrinthBuildMid', "showTeamTools, CLASS_SELECT_ID + row"],
    ['autoLabyrinthBuildFront', "showTeamTools, CLASS_SELECT_ID + row"],
    // mechanics/haremToolMessage.ts: getText('give' + action)
    ['giveexperience', "showToolMessage, 'give' + action"],
    ['giveaffection', "showToolMessage, 'give' + action"],
    ['giveequipment', "showToolMessage, 'give' + action"],
    ['giveskills', "showToolMessage, 'give' + action"],
    // mechanics/haremToolMessage.ts: getText('cost' + action)
    ['costexperience', "showToolMessage, 'cost' + action"],
    ['costaffection', "showToolMessage, 'cost' + action"],
    ['costskills', "showToolMessage, 'cost' + action"],
];

describe('i18n keys built by concatenation', () => {
    it.each(BUILT_AT_RUNTIME)('en.ts still has %s (%s)', (key) => {
        expect(HHAuto_ToolTips.en[key]).toBeDefined();
        expect(HHAuto_ToolTips.en[key].elementText).toBeTruthy();
    });

    // A missing localized key falls back to English, so this is not fatal --
    // but the four files are kept in step, and a gap here means one language
    // lost a text the others still have.
    it.each(['de', 'fr', 'es'])('%s has them too', (lang) => {
        const missing = BUILT_AT_RUNTIME
            .map(([key]) => key)
            .filter((key) => !HHAuto_ToolTips[lang as 'de' | 'fr' | 'es'][key]);
        expect(missing).toEqual([]);
    });
});
