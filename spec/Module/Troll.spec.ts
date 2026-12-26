import '../../src/features/troll/state';
import { Troll } from '../../src/Module/Troll';
import { MockHelper } from '../testHelpers/MockHelpers';

// Whether trolls are fought at all. Which one: spec/features/troll/target.spec.ts.
describe("Troll module", function () {
    const setWorld = (id_world: number) => {
        unsafeWindow.shared!.Hero!.infos.questing = { id_world, choices_adventure: 0 };
    };

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain('www.hentaiheroes.com');
        MockHelper.mockHeroLevel(500);
        setWorld(5);
    });

    it("is there once the player has a world", function () {
        expect(Troll.isEnabled()).toBeTruthy();
        setWorld(0);
        expect(Troll.isEnabled()).toBeFalsy();
    });

    it("has no reason to fight with every switch off", function () {
        expect(Troll.isTrollFightActivated()).toBeFalsy();
    });

    it.each(["autoTrollBattle", "plusEvent", "plusEventMythic"])("fights with %s on", function (setting) {
        MockHelper.mockSetting(setting, "true");
        expect(Troll.isTrollFightActivated()).toBeTruthy();
    });
});
