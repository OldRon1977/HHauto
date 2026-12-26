import { traitLine } from '../../../src/features/team/traits';

const labels = { eyes: 'Eyes', hair: 'Hair' };

describe('traitLine', () => {

    it('lists eyes, hair, zodiac and position in that order', () => {
        const line = traitLine(
            { eyeColor: '00F', hairColor: 'FF0', zodiac: '♏︎ Scorpio', position: '6' },
            labels,
        );
        expect(line).toBe('Eyes Blue &middot; Hair Blond &middot; Scorpio &middot; Pose 6');
    });

    it('leaves out a trait the girl does not carry', () => {
        expect(traitLine({ hairColor: 'FF0', zodiac: '♏︎ Scorpio' }, labels))
            .toBe('Hair Blond &middot; Scorpio');
        expect(traitLine({}, labels)).toBe('');
    });

    it('takes the colour and position names of the game when it has them', () => {
        (window as any).GT = { colors: { FF0: 'Blond (game)' }, figures: ['', '', '', '', '', '', 'Doggy'] };
        try {
            expect(traitLine({ hairColor: 'ff0', position: '6' }, labels))
                .toBe('Hair Blond (game) &middot; Doggy');
        } finally {
            delete (window as any).GT;
        }
    });

    it('shows an unknown colour as its code', () => {
        expect(traitLine({ eyeColor: 'ABC' }, labels)).toBe('Eyes #ABC');
    });
});
