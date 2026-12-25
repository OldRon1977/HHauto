import { PassHelper } from '../../src/Helper/PassHelper';
import { DOUBLE_PENETRATION_PASS } from '../../src/game/doublePenetrationPage';
import { PATH_OF_ATTRACTION_PASS } from '../../src/game/pathOfAttractionPage';
import { PENTA_DRILL_PASS } from '../../src/game/pentaDrillPage';
import { SEASONAL_PASS } from '../../src/game/seasonalPage';
import { ownsPass } from '../../src/mechanics/rewardTrack';

const win = unsafeWindow as unknown as Record<string, unknown>;
const GLOBALS = ['hero_has_mega_pass', 'season_has_pass', 'penta_drill_data', 'bonus_rewards_unlocked'];

describe("PassHelper.ownsPass", function () {
    afterEach(() => {
        document.body.innerHTML = '';
        GLOBALS.forEach(name => { delete win[name]; });
    });

    it("reads the game's global first, whatever the purchase element says", function () {
        document.body.innerHTML = '<button id="get_mega_pass_kobans_btn"></button>';
        win.hero_has_mega_pass = 1;
        expect(ownsPass(SEASONAL_PASS)).toBe(true);
        document.body.innerHTML = '';
        win.hero_has_mega_pass = 0;
        expect(ownsPass(SEASONAL_PASS)).toBe(false);
    });

    it("takes a boolean global as well as 0/1", function () {
        win.season_has_pass = true;
        expect(PassHelper.ownsPass('season')).toBe(true);
        win.season_has_pass = false;
        expect(PassHelper.ownsPass('season')).toBe(false);
    });

    it("reads a nested global", function () {
        win.penta_drill_data = { progression: { has_pass: 0 } };
        expect(ownsPass(PENTA_DRILL_PASS)).toBe(false);
        win.penta_drill_data = { progression: { has_pass: 1 } };
        expect(ownsPass(PENTA_DRILL_PASS)).toBe(true);
    });

    it("without the global, a shown purchase element means no pass", function () {
        document.body.innerHTML = '<div id="gsp_btn_holder"></div>';
        expect(PassHelper.ownsPass('season')).toBe(false);
    });

    it("without the global, a hidden or missing purchase element means the pass", function () {
        document.body.innerHTML = '<div id="gsp_btn_holder" style="display: none;"></div>';
        expect(PassHelper.ownsPass('season')).toBe(true);
        document.body.innerHTML = '';
        expect(PassHelper.ownsPass('season')).toBe(true);
    });

    it("finds the PoA and DP blocker by its class", function () {
        document.body.innerHTML = '<div class="scroll-area poa"><div class="nc-poa-tape-blocker poa-event"></div></div>';
        expect(ownsPass(PATH_OF_ATTRACTION_PASS)).toBe(false);
        document.body.innerHTML = '<div id="dp-content"><div class="nc-poa-tape-blocker"></div></div>';
        expect(ownsPass(DOUBLE_PENETRATION_PASS)).toBe(false);
        document.body.innerHTML = '<div id="dp-content"></div>';
        expect(ownsPass(DOUBLE_PENETRATION_PASS)).toBe(true);
    });
});