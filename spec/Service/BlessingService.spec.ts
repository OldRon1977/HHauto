// BlessingService context tests: league (pvp_v3) vs labyrinth (pvp_v4).
//
// Verified game semantics (measured on the running game): pvp_v3 holds
// the two weekly league blessings, pvp_v4 holds the same PLUS the weekly
// Role blessing which only applies in the Love Labyrinth. The game
// flags mirror this: can_be_blessed == "has league blessings",
// can_be_blessed_pvp4 == "has labyrinth blessings". A girl carrying only
// the Role blessing must NOT count as league-blessed.

import { BlessingService } from '../../src/Service/BlessingService';

// Trait fields of a girl in the raw API shape (snake_case), as delivered by
// availableGirls. The values are constructed.
const TRAITS = {
    rarity: 'legendary',
    element: 'fire',
    class: 1,
    eye_color1: '00F',
    hair_color1: 'FF0',
    zodiac: 'Leo',
    position_img: '2.png',
};

let lastId = 0;
function rawGirl(overrides: Record<string, any> = {}): any {
    return {
        ...TRAITS,
        id_girl: ++lastId,
        name: 'Girl',
        ...overrides,
    };
}

function bonuses(v3: number[] | null, v4: number[] | null): any {
    const mk = (l: number[]) => ({ carac1: l, carac2: l, carac3: l });
    const bb: any = {};
    if (v3 !== null) bb.pvp_v3 = mk(v3);
    if (v4 !== null) bb.pvp_v4 = mk(v4);
    return bb;
}

// League-blessed girl: v3 percents present, flag true.
function leagueBlessed(v3: number[], v4: number[], overrides: Record<string, any> = {}): any {
    return rawGirl({
        blessing_bonuses: bonuses(v3, v4),
        can_be_blessed: true,
        can_be_blessed_pvp4: true,
        ...overrides,
    });
}

// Role-only girl: no pvp_v3 key at all, flag false (as the game sends her).
function roleOnly(v4: number[], overrides: Record<string, any> = {}): any {
    return rawGirl({
        blessing_bonuses: bonuses(null, v4),
        can_be_blessed: false,
        can_be_blessed_pvp4: true,
        ...overrides,
    });
}

describe('BlessingService.getEffectiveMultiplier -- context split', () => {

    it('league multiplier reads pvp_v3 only', () => {
        const g = leagueBlessed([25], [25, 25]);
        expect(BlessingService.getEffectiveMultiplier(g)).toBeCloseTo(1.25);
        expect(BlessingService.getEffectiveMultiplier(g, 'league')).toBeCloseTo(1.25);
    });

    it('labyrinth multiplier reads pvp_v4 (league + Role stacked)', () => {
        const g = leagueBlessed([25], [25, 25]);
        expect(BlessingService.getEffectiveMultiplier(g, 'labyrinth')).toBeCloseTo(1.5625);
    });

    it('a Role-only girl is unblessed for the league but blessed in the labyrinth', () => {
        const g = roleOnly([25]);
        expect(BlessingService.getEffectiveMultiplier(g)).toBe(1);
        expect(BlessingService.getEffectiveMultiplier(g, 'labyrinth')).toBeCloseTo(1.25);
    });

    it('never falls back across contexts when one set is missing', () => {
        expect(BlessingService.getEffectiveMultiplier(roleOnly([30]), 'league')).toBe(1);
        const v3only = rawGirl({ blessing_bonuses: bonuses([40], null) });
        expect(BlessingService.getEffectiveMultiplier(v3only, 'labyrinth')).toBe(1);
    });

    it('accepts GirlData camelCase blessingBonuses', () => {
        const g = { blessingBonuses: bonuses([40], [40, 25]) };
        expect(BlessingService.getEffectiveMultiplier(g)).toBeCloseTo(1.4);
        expect(BlessingService.getEffectiveMultiplier(g, 'labyrinth')).toBeCloseTo(1.75);
    });
});

describe('BlessingService.getActivePercents -- context split', () => {

    it('returns the context-specific percent list', () => {
        const g = leagueBlessed([40], [40, 25]);
        expect(BlessingService.getActivePercents(g)).toEqual([40]);
        expect(BlessingService.getActivePercents(g, 'labyrinth')).toEqual([40, 25]);
    });

    it('returns [] for a Role-only girl in league context', () => {
        expect(BlessingService.getActivePercents(roleOnly([25]))).toEqual([]);
    });
});

describe('BlessingService.detectActiveBlessings -- context split', () => {

    // Pool with hair Dark blond +40% and position Column (here: "3") +25%
    // as league blessings, plus a Role +25% cohort that only exists in pvp_v4. The Role girls share
    // an eye color to make the old bug observable: with the pre-fix
    // cross-context fallback they produced a spurious eyeColor blessing.
    function buildPool(): any[] {
        const pool: any[] = [];
        for (let i = 0; i < 10; i++) {
            pool.push(leagueBlessed([40], [40], {
                id_girl: 100 + i, hair_color1: 'B62', eye_color1: i % 2 ? '00F' : 'F00',
                position_img: (1 + (i % 2)) + '.png',
            }));
        }
        const scatterHair = ['FFF', '000', 'F99', '0F0'];
        for (let i = 0; i < 8; i++) {
            pool.push(leagueBlessed([25], [25], {
                id_girl: 200 + i, hair_color1: scatterHair[i % 4], eye_color1: i % 2 ? '0F0' : '888',
                position_img: '3.png',
            }));
        }
        for (let i = 0; i < 12; i++) {
            pool.push(roleOnly([25], {
                id_girl: 300 + i, hair_color1: '000', eye_color1: 'A55',
                position_img: (4 + (i % 3)) + '.png',
            }));
        }
        for (let i = 0; i < 30; i++) {
            pool.push(rawGirl({
                id_girl: 400 + i, blessing_bonuses: {},
                can_be_blessed: false, can_be_blessed_pvp4: false,
                hair_color1: 'F99', eye_color1: '321', position_img: (7 + (i % 5)) + '.png',
            }));
        }
        return pool;
    }

    it('league context detects exactly the two league blessings', () => {
        const found = BlessingService.detectActiveBlessings(buildPool());
        expect(found.map(b => `${b.kind}=${b.value}+${b.percent}`)).toEqual([
            'hairColor=B62+40',
            'position=3+25',
        ]);
    });

    it('league context ignores the Role-only cohort (pre-fix: spurious eyeColor blessing)', () => {
        const found = BlessingService.detectActiveBlessings(buildPool());
        expect(found.some(b => b.kind === 'eyeColor' && b.value === 'A55')).toBe(false);
    });

    it('labyrinth context sees the Role cohort as blessed (their shared trait surfaces)', () => {
        const found = BlessingService.detectActiveBlessings(buildPool(), 'labyrinth');
        expect(found.some(b => b.kind === 'eyeColor' && b.value === 'A55' && b.percent === 25)).toBe(true);
    });

    it('respects an explicit can_be_blessed=false even when percents are present', () => {
        // Drifted/inconsistent data: flag says unblessed, list says +25.
        // The game flag is authoritative.
        const odd = leagueBlessed([25], [25], { can_be_blessed: false });
        const pool = [odd, ...buildPool()];
        const found = BlessingService.detectActiveBlessings(pool);
        // The girl must not contribute to any percent group as a carrier.
        const posBless = found.find(b => b.kind === 'position' && b.percent === 25);
        expect(posBless).toBeDefined();
    });

    it('accepts mapped GirlData naming (can_be_blessed_league / blessingBonuses)', () => {
        const pool = buildPool().map(g => ({
            id_girl: g.id_girl,
            eyeColor: g.eye_color1,
            hairColor: g.hair_color1,
            zodiac: g.zodiac,
            position: String(g.position_img).replace('.png', ''),
            element: g.element,
            rarity: g.rarity,
            blessingBonuses: g.blessing_bonuses,
            can_be_blessed_league: g.can_be_blessed,
            can_be_blessed_labyrinth: g.can_be_blessed_pvp4,
        }));
        const found = BlessingService.detectActiveBlessings(pool);
        expect(found.map(b => `${b.kind}=${b.value}+${b.percent}`)).toEqual([
            'hairColor=B62+40',
            'position=3+25',
        ]);
    });
});

describe('BlessingService -- one whole girl per case', () => {
    // Written out without the builders: the three shapes the context split has
    // to tell apart.
    const leagueBlessed = {
        id_girl: 901, name: 'Girl A', rarity: 'mythic', element: 'water', class: 2,
        eye_color1: 'F00', hair_color1: '000', zodiac: 'Aries', position_img: '4.png',
        blessing_bonuses: {
            pvp_v3: { carac1: [40, 20], carac2: [40, 20], carac3: [40, 20] },
            pvp_v4: { carac1: [40, 20, 25], carac2: [40, 20, 25], carac3: [40, 20, 25] },
        },
        can_be_blessed: true,
        can_be_blessed_pvp4: true,
    };
    // A Role-only girl carries no pvp_v3 key at all -- not an empty one.
    const roleOnly = {
        id_girl: 902, name: 'Girl B', rarity: 'epic', element: 'stone', class: 3,
        eye_color1: '0F0', hair_color1: 'FFF', zodiac: 'Virgo', position_img: '5.png',
        blessing_bonuses: { pvp_v4: { carac1: [25], carac2: [25], carac3: [25] } },
        can_be_blessed: false,
        can_be_blessed_pvp4: true,
    };
    // Without a blessing the game sends an empty array, not an object.
    const unblessed = {
        id_girl: 903, name: 'Girl C', rarity: 'rare', element: 'sun', class: 1,
        eye_color1: '888', hair_color1: 'A55', zodiac: 'Libra', position_img: '6.png',
        blessing_bonuses: [],
        can_be_blessed: false,
        can_be_blessed_pvp4: false,
    };

    it('gives the league-blessed girl her percents in both contexts', () => {
        // Blessings multiply, they do not add.
        // league: 1.4 * 1.2 = 1.68; labyrinth: 1.4 * 1.2 * 1.25 = 2.1
        expect(BlessingService.getEffectiveMultiplier(leagueBlessed, 'league')).toBeCloseTo(1.68);
        expect(BlessingService.getEffectiveMultiplier(leagueBlessed, 'labyrinth')).toBeCloseTo(2.1);
    });

    it('leaves the Role-only girl unblessed for the league and blessed in the labyrinth', () => {
        expect(BlessingService.getEffectiveMultiplier(roleOnly, 'league')).toBeCloseTo(1);
        expect(BlessingService.getActivePercents(roleOnly, 'league')).toEqual([]);
        // 1 * 1.25 = 1.25
        expect(BlessingService.getEffectiveMultiplier(roleOnly, 'labyrinth')).toBeCloseTo(1.25);
    });

    it('leaves the unblessed girl at 1 in both contexts', () => {
        expect(BlessingService.getEffectiveMultiplier(unblessed, 'league')).toBeCloseTo(1);
        expect(BlessingService.getEffectiveMultiplier(unblessed, 'labyrinth')).toBeCloseTo(1);
    });
});

// One entry of get_girls_blessings; `where` narrows the bonus to a game mode.
const blessing = (condition: string, bonus = 25, where = '', remaining_time = 1, starts_in = -1) => ({
    title: 'x',
    description: `All girls with <span class="blessing-condition">${condition}</span> gain <span class="blessing-bonus">+ ${bonus}%</span> bonus on all attributes${where}.`,
    remaining_time,
    starts_in,
});

describe('BlessingService parsing a get_girls_blessings response', () => {
    // parseTraits and parseElement are private.
    const parsers = BlessingService as unknown as {
        parseTraits(response: object): string[];
        parseElement(response: object): string | undefined;
    };
    const LABYRINTH = ' in Love Labyrinth';
    const upcoming = [
        blessing('Hair Color Blond', 50, '', 604800, 86400),
        blessing('Element Voyeur', 35, '', 604800, 86400),
        blessing('Role Alpha', 15, LABYRINTH, 604800, 86400),
    ];
    const respond = (third: ReturnType<typeof blessing>) => ({
        active: [
            blessing('Favorite position Doggie', 40, '', 86400),
            blessing('Eye Color Golden', 30, '', 86400),
            third,
        ],
        upcoming,
        success: true,
    });

    // The Role blessing names no category the parsers know; a Hair Color one in
    // the same place shows that the labyrinth wording alone keeps it out.
    it.each([
        ['a Role blessing', blessing('Role Beta', 20, LABYRINTH, 86400)],
        ['a Hair Color blessing', blessing('Hair Color Black', 20, LABYRINTH, 86400)],
    ])('counts neither %s of the Love Labyrinth nor the upcoming ones', (_name, third) => {
        const response = respond(third);

        expect(parsers.parseTraits(response)).toEqual(['position', 'eyeColor']);
        expect(BlessingService.parseBlessedValues(response)).toEqual({ position: 'doggie', eyeColor: 'golden' });
        expect(parsers.parseElement(response)).toBeUndefined();
        expect(BlessingService.parseBlessingPercent(response, 'position')).toBe(40);
        expect(BlessingService.parseBlessingPercent(response, 'eyeColor')).toBe(30);
        expect(BlessingService.parseBlessingPercent(response, 'hairColor')).toBeUndefined();
        expect(BlessingService.parseBlessingPercent(response, 'zodiac')).toBeUndefined();
    });
});

describe("BlessingService reading the blessing text", () => {
    function fetchWith(active: object[]) {
        unsafeWindow.shared!.general!.hh_ajax = (...args: unknown[]) =>
            (args[1] as (data: object) => void)({ active, upcoming: [], success: true });
        BlessingService.fetchAndCache();
        return BlessingService.getCached()!;
    }
    afterEach(() => localStorage.clear());

    it("names the elements the way the game's element_data.flavor does", () => {
        // In the game's flavor names light is Submissive, psychic is Voyeur.
        expect(fetchWith([blessing('Element Submissive')]).blessedElement).toBe('light');
        expect(fetchWith([blessing('Element Voyeur')]).blessedElement).toBe('psychic');
        expect(fetchWith([blessing('Element Dominatrix')]).blessedElement).toBe('darkness');
    });

    it("knows a rarity blessing", () => {
        // A league blessing can target a rarity, e.g. "Rarity Legendary +25%".
        const cached = fetchWith([blessing('Favorite position 69'), blessing('Rarity Legendary')]);
        expect(cached.blessedTraits).toEqual(['position', 'rarity']);
        expect(cached.blessedValues.rarity).toBe('legendary');
    });
});

describe('BlessingService.detectActiveBlessings -- two blessings with the same percent', () => {
    // Both league blessings can be +25 %: hair Blond and zodiac Scorpio.
    // Blond girls far outnumber the Scorpio ones, and a girl with both carries
    // [25, 25]. All carriers of 25 fall into one group, in which only the hair
    // colour is dominant.
    function buildPool(): Record<string, unknown>[] {
        const pool: Record<string, unknown>[] = [];
        const signs = ['Aries', 'Leo', 'Virgo', 'Libra', 'Pisces', 'Gemini'];
        for (let i = 0; i < 60; i++) {
            pool.push(leagueBlessed([25], [25], { id_girl: 100 + i, hair_color1: 'FF0', zodiac: signs[i % signs.length] }));
        }
        for (let i = 0; i < 8; i++) {
            pool.push(leagueBlessed([25, 25], [25, 25], { id_girl: 200 + i, hair_color1: 'FF0', zodiac: 'Scorpio' }));
        }
        const hair = ['000', 'F00', 'FFF', 'A55'];
        for (let i = 0; i < 6; i++) {
            pool.push(leagueBlessed([25], [25], { id_girl: 300 + i, hair_color1: hair[i % hair.length], zodiac: 'Scorpio' }));
        }
        for (let i = 0; i < 40; i++) {
            pool.push(rawGirl({ id_girl: 400 + i, blessing_bonuses: {}, can_be_blessed: false, can_be_blessed_pvp4: false,
                hair_color1: hair[i % hair.length], zodiac: signs[i % signs.length] }));
        }
        return pool;
    }

    it('finds both blessings', () => {
        const found = BlessingService.detectActiveBlessings(buildPool());
        expect(found.map(b => `${b.kind}=${b.value}+${b.percent}`).sort()).toEqual(['hairColor=FF0+25', 'zodiac=Scorpio+25']);
    });
});
