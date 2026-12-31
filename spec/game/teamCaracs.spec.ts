// What the edit-team page says about a team: the harem synergy shares and the
// battle type. The request for the team's stats is covered in ajax.spec.ts.

import { readBattleType, readHaremSynergies } from '../../src/game/teamCaracs';

const page = unsafeWindow as unknown as { synergies?: unknown; battle_type?: string };

const FALLBACK = {
    darkness: 0.07, light: 0.07, psychic: 0.07, stone: 0.07, sun: 0.07,
    fire: 0.35, nature: 0.10, water: 0.10,
};

afterEach(() => {
    delete page.synergies;
    delete page.battle_type;
});

describe('harem synergy shares', () => {

    it('reads the harem shares from the game payload when present', () => {
        page.synergies = [
            { element: { type: 'darkness' }, harem_bonus_multiplier: 0.03 },
            { element: { type: 'fire' }, harem_bonus_multiplier: 0.21 },
        ];
        const harem = readHaremSynergies();
        expect(harem.darkness).toBe(0.03);
        expect(harem.fire).toBe(0.21);
        // Untouched elements keep the built-harem fallback.
        expect(harem.nature).toBe(0.10);
    });

    it('gives the built-harem values without the page variable', () => {
        expect(readHaremSynergies()).toEqual(FALLBACK);
    });

    it('does not carry a changed result into the next call', () => {
        const first = readHaremSynergies();
        first.darkness = 0.99;
        expect(readHaremSynergies()).toEqual(FALLBACK);
    });

    it('passes over an unknown element and a share that is no number', () => {
        page.synergies = [
            { element: { type: 'plasma' }, harem_bonus_multiplier: 0.5 },
            { element: { type: 'water' }, harem_bonus_multiplier: 'n/a' },
        ];
        expect(readHaremSynergies()).toEqual(FALLBACK);
    });
});

describe('battle type', () => {

    it('prefers the page global', () => {
        page.battle_type = 'labyrinth';
        expect(readBattleType()).toBe('labyrinth');
    });

    it('takes the address when the page names none', () => {
        const before = window.location.href;
        window.history.replaceState({}, '', '?battle_type=trolls');
        try {
            expect(readBattleType()).toBe('trolls');
        } finally {
            window.history.replaceState({}, '', before);
        }
    });

    it('falls back to leagues', () => {
        expect(readBattleType()).toBe('leagues');
    });
});
