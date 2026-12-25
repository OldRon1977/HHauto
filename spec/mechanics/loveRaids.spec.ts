import { HHStoredVarPrefixKey as PREFIX } from "../../src/config/HHStoredVars";
import { HHMenu } from "../../src/Helper/HHMenuHelper";
import { RewardHelper } from "../../src/Helper/RewardHelper";
import { Troll } from "../../src/Module/Troll";
import { wouldFightWithPower } from "../../src/Service/AutoLoopActions";
import { MockHelper } from "../testHelpers/MockHelpers";

// The stored love raids and the choice between them, through their callers: the
// troll fight, the raid selector in the menu, the reward popup after a fight.

const RAIDS = PREFIX + "Temp_loveRaids";
const CHOICE = PREFIX + "Setting_autoLoveRaidSelectedIndex";

const makeRaid = (id_girl: number, changes: object = {}) => ({
    id_girl, girl_shards: 40, girl_to_win: true, girlGrade: 3, raid_module_type: "troll",
    event_name: `Girl ${id_girl} 3★`, seconds_until_event_end: 1000, ...changes,
});
const SEASON_RAID = makeRaid(33, { raid_module_type: "season", girlGrade: 5 });
const CHAMPION_RAID = makeRaid(44, { raid_module_type: "champion", championId: 1, girlGrade: 5 });
const AT_TROLL_2 = makeRaid(11, { trollId: 2 });
const AT_TROLL_3 = makeRaid(22, { trollId: 3, girlGrade: 5 });
const RUNNING = [SEASON_RAID, CHAMPION_RAID, AT_TROLL_2, AT_TROLL_3];

const won = (raid: object, changes: object = {}) => ({ ...raid, girl_shards: 100, girl_to_win: false, ...changes });
const storeRaids = (raids: object[]) => sessionStorage.setItem(RAIDS, JSON.stringify(raids));
const storedRaids = () => JSON.parse(sessionStorage.getItem(RAIDS) ?? "null");

describe("Stored love raids", () => {
    const restoreLocation = MockHelper.snapshotLocation();

    beforeEach(() => {
        jest.useFakeTimers();
        localStorage.clear();
        sessionStorage.clear();
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
        MockHelper.mockPage("home");
        MockHelper.mockHeroLevel(500);
        // World 5: the trolls 1 to 4 are open.
        unsafeWindow.shared!.Hero!.infos.questing = { id_world: 5, choices_adventure: 0 };
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("the troll to fight for the raid the player chose", () => {
        const OPEN_SKIN = { skin_to_win: true };
        interface Case { title: string, choice?: string, settings?: Record<string, string>, raids?: object[], troll: number, choiceAfter?: string }
        it.each<Case>([
            { title: "none without a choice", troll: 0 },
            { title: "none for 'Choose a girl'", choice: "0", troll: 0 },
            { title: "none while love raids are off", choice: "first", settings: { plusLoveRaid: "false" }, troll: 0 },
            { title: "that of the chosen girl", choice: "3_22", troll: 3 },
            { title: "the first one in the list for 'first', without season and champion raids", choice: "first", troll: 2 },
            { title: "the next one for 'first' once a girl is won", choice: "first", raids: [won(AT_TROLL_2), AT_TROLL_3], troll: 3 },
            { title: "none for 'first' when only a skin is left", choice: "first", raids: [won(AT_TROLL_3, OPEN_SKIN)], troll: 0 },
            { title: "the one with a skin for 'first' when skins are wanted", choice: "first", settings: { plusGirlSkins: "true" },
                raids: [won(AT_TROLL_2), won(AT_TROLL_3, OPEN_SKIN)], troll: 3 },
            { title: "none, and the choice stays, when the text is malformed", choice: "3", troll: 0 },
            { title: "none, and the choice stays, when the raid is over", choice: "3_99", troll: 0 },
            { title: "none, and the choice stays, when the girl is at another troll", choice: "2_22", troll: 0 },
            { title: "none, and the choice goes, when the girl is won", choice: "3_22", raids: [AT_TROLL_2, won(AT_TROLL_3, OPEN_SKIN)],
                troll: 0, choiceAfter: "0" },
            { title: "that of the won girl while her skin is wanted", choice: "3_22", settings: { plusGirlSkins: "true" },
                raids: [AT_TROLL_2, won(AT_TROLL_3, OPEN_SKIN)], troll: 3 },
            { title: "none, and the choice goes, when the skin is won as well", choice: "3_22", settings: { plusGirlSkins: "true" },
                raids: [AT_TROLL_2, won(AT_TROLL_3, { skin_to_win: false })], troll: 0, choiceAfter: "0" },
            { title: "none, and the choice goes, when the troll is locked", choice: "9_55", raids: [makeRaid(55, { trollId: 9 })],
                troll: 0, choiceAfter: "0" },
        ])("is $title", ({ choice, settings = {}, raids = RUNNING, troll, choiceAfter = choice }) => {
            MockHelper.mockGameGlobals({ settings: { plusLoveRaid: "true", ...settings } });
            if (choice !== undefined) localStorage.setItem(CHOICE, choice);
            storeRaids(raids);

            expect(Troll.getTrollIdToFight(false)).toBe(troll);
            expect(localStorage.getItem(CHOICE) ?? undefined).toBe(choiceAfter);
        });

        it("is none without stored raids", () => {
            MockHelper.mockGameGlobals({ settings: { plusLoveRaid: "true", autoLoveRaidSelectedIndex: "first" } });
            expect(Troll.getTrollIdToFight(false)).toBe(0);
        });
    });

    describe("the troll to fight for a girl with the wanted stars", () => {
        const ONE_STAR = makeRaid(66, { trollId: 1, girlGrade: 1 });
        const SIX_STARS = makeRaid(77, { trollId: 4, girlGrade: 6 });
        it.each<{ title: string, stars: string, settings?: Record<string, string>, raids?: object[], troll: number }>([
            { title: "none when off", stars: "off", troll: 0 },
            { title: "that of the girl with exactly 3", stars: "exact3", raids: [SIX_STARS, AT_TROLL_3, AT_TROLL_2], troll: 2 },
            { title: "that of the first girl with 3 or more", stars: "min3", raids: [ONE_STAR, SIX_STARS, AT_TROLL_2], troll: 4 },
            { title: "that of the girl with exactly 5", stars: "exact5", raids: [ONE_STAR, SIX_STARS, AT_TROLL_3], troll: 3 },
            { title: "none when no girl has them", stars: "exact5", raids: [AT_TROLL_2], troll: 0 },
            { title: "none when she is won", stars: "exact5", raids: [won(AT_TROLL_3, { skin_to_win: true })], troll: 0 },
            { title: "hers while her skin is wanted", stars: "exact5", settings: { plusGirlSkins: "true" },
                raids: [won(AT_TROLL_3, { skin_to_win: true })], troll: 3 },
            { title: "hers, before the raid the player chose", stars: "exact5",
                settings: { plusLoveRaid: "true", autoLoveRaidSelectedIndex: "2_11" }, troll: 3 },
        ])("is $title", ({ stars, settings = {}, raids = RUNNING, troll }) => {
            // The key is older than the choice of stars.
            MockHelper.mockGameGlobals({ settings: { autoLoveRaidMythicOnly: stars, ...settings } });
            storeRaids(raids);

            expect(Troll.getTrollIdToFight(false)).toBe(troll);
        });
    });

    it.each([
        { title: "the chosen raid", enabled: "true", isChosen: true, expected: true },
        { title: "a girl with the wanted stars", enabled: "true", isChosen: false, expected: true },
        { title: "neither while love raids are off", enabled: "false", isChosen: true, expected: false },
    ])("waits for energy to fight for $title", ({ enabled, isChosen, expected }) => {
        MockHelper.mockSetting("plusLoveRaid", enabled);
        const noGirl = {} as Parameters<typeof wouldFightWithPower>[0];
        const raid = AT_TROLL_3 as unknown as Parameters<typeof wouldFightWithPower>[2];

        expect(wouldFightWithPower(noGirl, noGirl, isChosen ? undefined : raid, isChosen ? raid : undefined)).toBe(expected);
    });

    it("offers the raids at open trolls in the menu", () => {
        document.body.innerHTML = '<select id="loveRaidSelector"></select>';
        storeRaids([...RUNNING, makeRaid(55, { trollId: 9 })]);

        new HHMenu().fillLoveRaidSelectMenu();

        const options = Array.from(document.querySelectorAll<HTMLOptionElement>("#loveRaidSelector option"));
        expect(options.map((option) => option.value)).toEqual(["0", "first", "2_11", "3_22"]);
        expect(options[3].text).toBe("Girl 22 3★");
    });

    it("adds the shards won in a troll fight to the raid of the girl", () => {
        sessionStorage.setItem(PREFIX + "Temp_eventsGirlz", JSON.stringify([
            { girl_id: 1, event_id: "event_1", name: "Girl 1", shards: 5, is_mythic: false, troll_id: 4 },
        ]));
        storeRaids(RUNNING);
        MockHelper.mockDomain("www.hentaiheroes.com", "troll-battle.html", "id_opponent=3");
        MockHelper.mockPage("troll-battle", `<div id="contains_all">
            <div class="new-battle-buttons-container"><button id="new-battle-skip-btn" class="blue_text_button"></button></div>
            <div id="rewards_popup" style="display: block"><div id="reward_holder"><div class="shards_wrapper">
                <div class="slot_girl_shards"><img src="https://host/pictures/girls/22/ico.png">
                    <div class="shards" shards="40">+3</div></div>
            </div></div></div>
        </div>`);

        RewardHelper.ObserveAndGetGirlRewards();

        // 40 + 3
        expect(storedRaids()).toEqual([SEASON_RAID, CHAMPION_RAID, AT_TROLL_2, { ...AT_TROLL_3, girl_shards: 43 }]);
    });
});
