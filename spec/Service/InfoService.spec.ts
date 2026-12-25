import { updateData } from '../../src/Service/InfoService';
import { getTextForUI } from '../../src/Helper/LanguageHelper';
import { setTimer } from '../../src/core/timers/timers';
import { HHStoredVarPrefixKey } from '../../src/config/HHStoredVars';
import { SK } from '../../src/config/StorageKeys';
import { MockHelper } from '../testHelpers/MockHelpers';

const setting = (key: string, value: string) => localStorage.setItem(HHStoredVarPrefixKey + key, value);
const panel = () => { updateData(); return document.getElementById('pInfo')!.textContent || ''; };

describe("InfoService: event rows only while the event runs", function () {
    beforeEach(() => {
        MockHelper.mockDomain("www.hentaiheroes.com");
        localStorage.clear();
        sessionStorage.clear();
        document.body.innerHTML = '<div id="pInfo"></div>';
        setting(SK.showInfo, 'true');
        unsafeWindow.seasonal_event_active = false;
        unsafeWindow.seasonal_time_remaining = 0;
        unsafeWindow.mega_event_active = false;
        unsafeWindow.mega_event_time_remaining = 0;
    });

    it("shows the seasonal row only while the game reports a seasonal event", function () {
        setting('Setting_autoSeasonalEventCollectAll', 'true');
        setTimer('nextSeasonalEventCollectAllTime', 3600);
        const label = getTextForUI("pinfoSeasonalEvent", "elementText");

        expect(panel()).not.toContain(label);

        unsafeWindow.mega_event_active = true;
        expect(panel()).toContain(label);
    });

    it("hides the path of valor row once its end has passed, and keeps it while the end is unknown", function () {
        setting('Setting_autoPoVCollectAll', 'true');
        setTimer('nextPoVCollectAllTime', 3600);
        const label = getTextForUI("pinfoPoVCollect", "elementText");

        expect(panel()).toContain(label);

        setTimer('PoVRemainingTime', -10);
        expect(panel()).not.toContain(label);

        setTimer('PoVRemainingTime', 3600);
        expect(panel()).toContain(label);
    });
});
