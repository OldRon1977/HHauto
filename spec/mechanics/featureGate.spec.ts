import { FeatureName, forgetReportedState, isFeatureUnlocked, requirementFor } from "../../src/mechanics/featureGate";
import { ConfigHelper } from "../../src/game/ConfigHelper";
import type { KKHero } from "../../src/game/types/KKHero";
import { storeHaremSize } from "../testHelpers/HaremSize";
import { MockHelper } from "../testHelpers/MockHelpers";

/**
 * The table side of the gate: which module needs what, and what the adapter
 * reads to decide it.
 *
 * The decision itself is covered in featureGate.pure.spec.ts. What matters
 * here is the part a pure test cannot reach -- that every feature has a row,
 * that the rows carry the numbers the game actually enforces, and that a
 * locked feature does not fill the log (v8.12.12: one such line was 692 of
 * 2532 lines in a twelve-minute run).
 */

/** Every name the table is expected to answer for. */
const ALL_FEATURES: FeatureName[] = [
    'league', 'pantheon', 'sultryMysteries', 'pathOfGlory', 'pathOfValor',
    'doublePenetration', 'placeOfPower', 'pathOfAttraction',
];

describe("FeatureGate -- the table", () => {
    beforeEach(() => {
        MockHelper.mockDomain('www.hentaiheroes.com', '/home.html');
        forgetReportedState();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        localStorage.clear();
        forgetReportedState();
    });

    it.each(ALL_FEATURES)("%s has a row that resolves", (name) => {
        // A feature added to FeatureName without a row in GATES fails here
        // instead of returning undefined at runtime.
        const requirement = requirementFor(name);
        expect(typeof requirement.gameHasFeature).toBe('boolean');
        const named = [requirement.minLevel, requirement.minGirls, requirement.minWorld]
            .filter(v => v !== undefined);
        expect(named.length).toBeGreaterThan(0);
        for (const value of named) expect(Number.isFinite(value)).toBe(true);
    });

    // The numbers the game enforces, as measured or read off its own locked
    // pages. If a game update moves one, this is the single place to change.
    it.each<[FeatureName, 'minLevel' | 'minGirls' | 'minWorld', number]>([
        ['league', 'minLevel', 20],
        ['pantheon', 'minLevel', 15],
        ['sultryMysteries', 'minLevel', 15],
        ['pathOfGlory', 'minLevel', 30],
        ['pathOfValor', 'minLevel', 30],
        ['doublePenetration', 'minLevel', 40],
        ['placeOfPower', 'minGirls', 10],
        ['placeOfPower', 'minWorld', 3],
        ['pathOfAttraction', 'minGirls', 10],
        ['pathOfAttraction', 'minWorld', 2],
    ])("%s requires %s %i", (name, key, expected) => {
        expect(requirementFor(name)[key]).toBe(expected);
    });

    it("does not require girls for Double Penetration", () => {
        // The old comment there claimed ten girls and the code never checked
        // it. The claim is unmeasured, so it stays an open question in
        // docs/reference rather than a condition -- and this test says so out
        // loud, in case someone adds it from the comment alone.
        expect(requirementFor('doublePenetration').minGirls).toBeUndefined();
    });
});

/** The hero the page serves: its level and the world its adventure is in. */
function showHero(level: number, world: number): void {
    if (!unsafeWindow.shared) unsafeWindow.shared = {};
    unsafeWindow.shared!.Hero = { infos: { level, questing: { id_world: world } } } as unknown as KKHero;
}

function removeHero(): void {
    delete unsafeWindow.shared?.Hero;
}

describe("FeatureGate -- what it reads", () => {
    beforeEach(() => {
        MockHelper.mockDomain('www.hentaiheroes.com', '/home.html');
        forgetReportedState();
    });

    afterEach(() => {
        jest.restoreAllMocks();
        removeHero();
        delete (unsafeWindow as unknown as { girls_data_list?: unknown }).girls_data_list;
        document.body.innerHTML = '';
        localStorage.clear();
        forgetReportedState();
    });

    it("does not fetch the girl count for a gate that is only about level", () => {
        // readGirlCount goes through storage and, without a cache, the page
        // globals. A level gate has no use for it.
        MockHelper.mockPage(ConfigHelper.getHHScriptVars('pagesIDWaifu'));
        showHero(50, 4);
        let reads = 0;
        Object.defineProperty(unsafeWindow, 'girls_data_list', {
            configurable: true,
            get: () => { reads++; return {}; },
        });

        expect(isFeatureUnlocked('league')).toBe(true);
        expect(reads).toBe(0);

        // The list is watched: a gate with a girl condition reads it.
        isFeatureUnlocked('placeOfPower');
        expect(reads).toBeGreaterThan(0);
    });

    it("does not fetch the hero level for a gate that is only about girls and world", () => {
        let reads = 0;
        if (!unsafeWindow.shared) unsafeWindow.shared = {};
        unsafeWindow.shared!.Hero = {
            infos: { get level() { reads++; return 1; }, questing: { id_world: 4 } },
        } as unknown as KKHero;
        storeHaremSize(13);

        expect(isFeatureUnlocked('pathOfAttraction')).toBe(true);
        expect(reads).toBe(0);

        // The level is watched: a level gate reads it.
        isFeatureUnlocked('league');
        expect(reads).toBeGreaterThan(0);
    });

    it("keeps Place of Power shut on an account with too few girls", () => {
        storeHaremSize(9);
        showHero(1, 4);

        expect(isFeatureUnlocked('placeOfPower')).toBe(false);
    });

    it("keeps Place of Power shut in world 2 with girls to spare", () => {
        storeHaremSize(50);
        showHero(1, 2);

        expect(isFeatureUnlocked('placeOfPower')).toBe(false);
    });
});

describe("FeatureGate -- what it says about a locked feature", () => {
    const logged = () => jest.mocked(console.log).mock.calls.map(c => String(c[0]));

    beforeEach(() => {
        MockHelper.mockDomain('www.hentaiheroes.com', '/home.html');
        forgetReportedState();
        jest.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
        removeHero();
        localStorage.clear();
        forgetReportedState();
    });

    it("names the count it saw, once, however often it is asked", () => {
        storeHaremSize(9);
        showHero(1, 4);

        isFeatureUnlocked('placeOfPower');
        isFeatureUnlocked('placeOfPower');
        isFeatureUnlocked('placeOfPower');

        const notices = logged().filter(l => l.includes('Place of Power is locked'));
        expect(notices).toHaveLength(1);
        expect(notices[0]).toContain('needs 10 girls, the harem holds 9');
    });

    it("says it again once the answer has changed", () => {
        storeHaremSize(7);
        showHero(1, 4);

        isFeatureUnlocked('placeOfPower');
        storeHaremSize(8);
        isFeatureUnlocked('placeOfPower');

        expect(logged().filter(l => l.includes('Place of Power is locked'))).toHaveLength(2);
    });

    it("says nothing once the feature is open", () => {
        storeHaremSize(13);
        showHero(1, 4);

        expect(isFeatureUnlocked('placeOfPower')).toBe(true);
        expect(logged().filter(l => l.includes('is locked'))).toHaveLength(0);
    });

    it("stays quiet about a feature this game does not have", () => {
        // Not the account's doing, and constant on that variant -- a line
        // per tick about it would be pure noise.
        MockHelper.mockDomain('www.hornyheroes.com', '/home.html');
        showHero(500, 4);

        expect(isFeatureUnlocked('pantheon')).toBe(false);
        expect(logged().filter(l => l.includes('locked'))).toHaveLength(0);
    });
});
