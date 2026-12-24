import { showUnknownGamePopup } from '../../src/Service/StartService';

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
