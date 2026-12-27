// language.ts
//
// The language the game page is shown in, read from <html lang>. Imports
// nothing: HHEnvVariables calls it while the script is still loading.
//
// Used by: HHEnvVariables.ts (troll and league names), getTextForUI.ts, translationPopup.ts

export function getLanguageCode()
{
    let HHAuto_Lang = 'en';
    try
    {
        if ($('html')[0].lang === 'en') {
            HHAuto_Lang = 'en';
        }
        else if ($('html')[0].lang === 'fr') {
            HHAuto_Lang = 'fr';
        }
        else if ($('html')[0].lang === 'es_ES') {
            HHAuto_Lang = 'es';
        }
        else if ($('html')[0].lang === 'de_DE') {
            HHAuto_Lang = 'de';
        }
        else if ($('html')[0].lang === 'it_IT') {
            HHAuto_Lang = 'it';
        }
        else if ($('html')[0].lang === 'ja_JP') {
            HHAuto_Lang = 'ja';
        }
        else if ($('html')[0].lang === 'ru_RU') {
            HHAuto_Lang = 'ru';
        }
    }
    catch
    {
    }
    return HHAuto_Lang;
}
