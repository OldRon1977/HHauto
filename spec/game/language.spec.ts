import { getLanguageCode } from '../../src/game/language';

describe("getLanguageCode", function () {
    afterEach(() => { document.documentElement.lang = ''; });

    // Left: what the game writes into <html lang>. Right: the script's code.
    it.each([
        ['en', 'en'], ['fr', 'fr'], ['es_ES', 'es'], ['de_DE', 'de'], ['it_IT', 'it'], ['ja_JP', 'ja'],
        ['', 'en'], ['pt_BR', 'en'],
    ])("reads <html lang=%p> as %p", function (lang, code) {
        document.documentElement.lang = lang;
        expect(getLanguageCode()).toBe(code);
    });
});
