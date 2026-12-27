import '../../src/app/stateSetup';
// These two load the features, and with them all lists "copy to all" writes.
import '../../src/app/eventKinds';
import '../../src/app/pipeline';
import { povCollectables } from '../../src/features/pathOfValor/state';
import { rewardsToFind } from '../../src/features/sultryMysteries/state';
import { genericCollectLists } from '../../src/mechanics/collectChoice';
import { showCollectChoice } from '../../src/ui/collectChoicePopup';

// The texts in the player's storage: the keys stand here as they are stored.
const POV = "HHAuto_Setting_autoPoVCollectablesList";
const SULTRY = "HHAuto_Setting_sultryMysteriesAutoOpenCollectablesList";
const OTHER_GENERIC_LISTS = [
    "HHAuto_Setting_autoDailyGoalsCollectablesList",
    "HHAuto_Setting_autoFreeBundlesCollectablesList",
    "HHAuto_Setting_autoLivelySceneEventCollectablesList",
    "HHAuto_Setting_autoPentaDrillCollectablesList",
    "HHAuto_Setting_autoPoACollectablesList",
    "HHAuto_Setting_autoPoGCollectablesList",
    "HHAuto_Setting_autoSeasonCollectablesList",
    "HHAuto_Setting_autoSeasonalEventCollectablesList",
    "HHAuto_Setting_autodpEventCollectablesList",
];

const popup = () => document.querySelector('#HHAutoPopupGlobalPopup.menuCollectable')!;
const box = (id: string) => popup().querySelector<HTMLInputElement>('input#' + id)!;
const click = (id: string) => document.getElementById(id)!.click();
const stored = (key: string): string[] => JSON.parse(localStorage.getItem(key)!);

describe("collect preferences popup", function() {
    beforeEach(() => {
        document.body.innerHTML = '';
        localStorage.clear();
        sessionStorage.clear();
    });

    it("shows checkboxes, no switches, and a clicked label stores its type", function() {
        showCollectChoice(povCollectables, 'menuCollectableText');
        expect(popup().querySelectorAll('.switch')).toHaveLength(0);
        popup().querySelector<HTMLElement>('label.HHCollectablesItem span')!.click();
        expect(stored(POV)).toEqual(['energy_kiss']);
    });

    it("ticks what is stored and shows the text of the list", function() {
        localStorage.setItem(POV, JSON.stringify(['gems', 'orbs']));
        showCollectChoice(povCollectables, 'menuCollectableText');
        const ticked = [...popup().querySelectorAll<HTMLInputElement>('input:checked')].map(input => input.id);
        expect(ticked).toEqual(['orbs', 'gems']);
        expect(popup().querySelector('p')!.textContent).not.toBe('');
    });

    it("\"All but XP\" ticks every box except XP", function() {
        showCollectChoice(povCollectables, 'menuCollectableText');
        click('collectAllButXp');
        expect(stored(POV)).not.toContain('xp');
        expect(stored(POV)).toContain('girl_shards');
        expect(stored(POV)).toHaveLength(popup().querySelectorAll('.menuCollectablesItem').length - 1);
    });

    it("\"Toggle All\" still inverts every box", function() {
        showCollectChoice(povCollectables, 'menuCollectableText');
        box('gems').click();
        click('toggleCollectables');
        expect(stored(POV)).not.toContain('gems');
        expect(stored(POV)).toContain('xp');
    });

    it("\"Copy to all\" copies the selection to the other generic lists, not to Sultry Mysteries", function() {
        localStorage.setItem(SULTRY, JSON.stringify(['item']));
        showCollectChoice(povCollectables, 'menuCollectableText');
        box('gems').click();
        box('orbs').click();
        click('collectApplyToAll');
        for (const key of OTHER_GENERIC_LISTS) expect([key, stored(key)]).toEqual([key, ['orbs', 'gems']]);
        expect(stored(SULTRY)).toEqual(['item']);
        expect(document.getElementById('collectApplyToAllDone')!.textContent).toContain('9');
    });

    it("knows the ten generic lists", function() {
        expect(genericCollectLists.map(list => list.key).sort()).toEqual([...OTHER_GENERIC_LISTS, POV].sort());
    });

    it("the Sultry Mysteries popup has neither of the two new buttons", function() {
        showCollectChoice(rewardsToFind, 'menuCollectableText', 'sultryMysteriesRewardsList');
        expect(document.getElementById('collectAllButXp')).toBeNull();
        expect(document.getElementById('collectApplyToAll')).toBeNull();
        expect(document.getElementById('toggleCollectables')).not.toBeNull();
    });
});
