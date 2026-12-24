import { getHero, HeroHelper, readLoadedHero, setOnMissingHero } from "../../src/game/HeroHelper";

// The game does not serve a consistent hero snapshot: measured 2026-09-09,
// two page loads six seconds apart carried level 36 and level 17. Every
// getLevel() >= LEVEL_MIN_* gate reads this, so a stale-low value silently
// switches off Path of Valor, Path of Glory and League.
describe("getLevel keeps the highest level it has seen", function() {
  const KEY = "HHAuto_Temp_heroMaxLevel";

  beforeEach(function() {
    localStorage.removeItem(KEY);
    unsafeWindow.shared!.Hero = { infos: { id: 1, level: 36 } } as never;
  });

  afterEach(function() {
    localStorage.removeItem(KEY);
  });

  it("returns the live level and remembers it", function() {
    expect(HeroHelper.getLevel()).toBe(36);
    expect(localStorage.getItem(KEY)).toBe("1:36");
  });

  it("ignores a page that serves a lower level", function() {
    expect(HeroHelper.getLevel()).toBe(36);

    unsafeWindow.shared!.Hero = { infos: { id: 1, level: 17 } } as never;

    expect(HeroHelper.getLevel()).toBe(36);
    expect(localStorage.getItem(KEY)).toBe("1:36");
  });

  it("follows a real level-up upwards", function() {
    HeroHelper.getLevel();
    unsafeWindow.shared!.Hero = { infos: { id: 1, level: 37 } } as never;

    expect(HeroHelper.getLevel()).toBe(37);
    expect(localStorage.getItem(KEY)).toBe("1:37");
  });

  it("returns the live level when nothing has been remembered", function() {
    unsafeWindow.shared!.Hero = { infos: { id: 1, level: 3 } } as never;

    expect(HeroHelper.getLevel()).toBe(3);
  });

  // The key is one per browser and game site; a second account in the
  // same browser must not inherit the first one's level.
  it("does not carry a level over to another account", function() {
    expect(HeroHelper.getLevel()).toBe(36);

    unsafeWindow.shared!.Hero = { infos: { id: 1000, level: 12 } } as never;

    expect(HeroHelper.getLevel()).toBe(12);
    expect(localStorage.getItem(KEY)).toBe("1000:12");
  });

  it("drops a stored level without a hero id", function() {
    localStorage.setItem(KEY, "36");
    unsafeWindow.shared!.Hero = { infos: { id: 1000, level: 12 } } as never;

    expect(HeroHelper.getLevel()).toBe(12);
    expect(localStorage.getItem(KEY)).toBe("1000:12");
  });

  it("uses the live level and stores nothing on a page without a hero id", function() {
    HeroHelper.getLevel();
    unsafeWindow.shared!.Hero = { infos: { level: 17 } } as never;

    expect(HeroHelper.getLevel()).toBe(17);
    expect(localStorage.getItem(KEY)).toBe("1:36");
  });
});

describe("getHero", function() {
  const onMissingHero = jest.fn();

  beforeEach(function() {
    onMissingHero.mockClear();
    setOnMissingHero(onMissingHero);
  });

  afterEach(function() {
    setOnMissingHero(() => {});
  });

  it("returns the game's own object and leaves the loop alone", function() {
    const hero = { infos: { id: 1, level: 36 } } as never;
    unsafeWindow.shared!.Hero = hero;

    expect(getHero()).toBe(hero);
    expect(onMissingHero).not.toHaveBeenCalled();
  });

  it("reports a page without hero data and returns undefined", function() {
    unsafeWindow.shared!.Hero = undefined;

    expect(getHero()).toBeUndefined();
    expect(onMissingHero).toHaveBeenCalledTimes(1);
  });

  it("readLoadedHero gives the same object", function() {
    const hero = { infos: { id: 1, level: 36 } } as never;
    unsafeWindow.shared!.Hero = hero;

    expect(readLoadedHero()).toBe(hero);
  });

  it("readLoadedHero leaves the loop alone on a page without hero or shared", function() {
    const shared = unsafeWindow.shared;
    try {
      shared!.Hero = undefined;
      expect(readLoadedHero()).toBeUndefined();

      unsafeWindow.shared = undefined;
      expect(readLoadedHero()).toBeUndefined();
    } finally {
      unsafeWindow.shared = shared;
    }
    expect(onMissingHero).not.toHaveBeenCalled();
  });
});
