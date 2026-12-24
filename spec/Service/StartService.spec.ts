import { HHStoredVarPrefixKey } from '../../src/config/HHStoredVars';
import { SK, TK } from '../../src/config/StorageKeys';
import { haltScript, showUnknownGamePopup } from '../../src/Service/StartService';

describe("haltScript", function () {
    it("switches master and autoLoop off", function () {
        // SK.master is a setting (localStorage), TK.autoLoop a Temp value (sessionStorage).
        localStorage.setItem(HHStoredVarPrefixKey + SK.master, "true");
        sessionStorage.setItem(HHStoredVarPrefixKey + TK.autoLoop, "true");

        haltScript("test");

        expect(localStorage.getItem(HHStoredVarPrefixKey + SK.master)).toBe("false");
        expect(sessionStorage.getItem(HHStoredVarPrefixKey + TK.autoLoop)).toBe("false");
    });
});

describe("showUnknownGamePopup", function () {
    it("names the host and the game id and links to a prefilled issue", function () {
        document.body.id = 'hh_new';
        document.body.setAttribute('page', 'home');

        showUnknownGamePopup('www.newgame.example');

        expect(document.getElementById('HHAutoPopupGlobalTitle')!.innerHTML).toBe('Game URL unknown');
        expect(document.getElementById('HHAutoPopupGlobalPopup')!.className).toBe('unknownURL');
        const content = document.getElementById('HHAutoPopupGlobalContent')!;
        expect(content.textContent).toContain('Hostname : www.newgame.example');
        expect(content.textContent).toContain('gameID : hh_new');
        const link = new URL(content.querySelectorAll('a')[1].href);
        expect(link.pathname).toBe('/OldRon1977/HHauto/issues/new');
        expect(link.searchParams.get('title')).toBe('Support for www.newgame.example');
        expect(link.searchParams.get('body')).toBe(
            'Please add new URL with these infos : \n- hostname : www.newgame.example\n- gameID : hh_new\nThanks');
    });
});
