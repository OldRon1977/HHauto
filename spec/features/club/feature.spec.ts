import { MockHelper } from "../../testHelpers/MockHelpers";
import { pageGlobals } from "../../testHelpers/PageGlobals";

// Switching the flag off changes module state, so each test loads the feature anew.
function loadPage() {
    jest.resetModules();
    const { club } = require("../../../src/features/club/feature") as typeof import("../../../src/features/club/feature");
    const { ConfigHelper } = require("../../../src/game/ConfigHelper") as typeof import("../../../src/game/ConfigHelper");
    return {
        start: () => club.onStart(),
        onPage: () => club.onPage(),
        isClubChampEnabled: () => ConfigHelper.getHHScriptVars("isEnabledClubChamp", false),
    };
}

const setChatVars = (chatVars: unknown) => { pageGlobals.Chat_vars = chatVars; };

const TEAM_SKIP = `<button class="orange_button_L btn_skip_team_cooldown"></button>`;
const CHAMPION_SKIP = `<button class="orange_button_L btn_skip_champion_cooldown"></button>`;
const CONTAINER = `<div class="challenge_container" style="display: none;"></div>`;

const tab = (isOpen = true) =>
    `<div class="club-champion-members-challenges"${isOpen ? "" : ` style="display: none;"`}></div>`;

function showClub(body: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", "clubs.html");
    MockHelper.mockPage("clubs", body);
}

const display = (selector: string) => document.querySelector<HTMLElement>(selector)!.style.display;

describe("club", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedRects = HTMLElement.prototype.getClientRects;

    beforeEach(() => {
        // jsdom lays nothing out; jQuery's :visible needs a client rect.
        HTMLElement.prototype.getClientRects = function (this: HTMLElement) {
            return (this.closest(`[style*="display: none"]`) ? [] : [{}]) as unknown as DOMRectList;
        };
        MockHelper.mockDomain("www.hentaiheroes.com", "home.html");
    });

    afterEach(() => {
        HTMLElement.prototype.getClientRects = savedRects;
        delete pageGlobals.Chat_vars;
        restoreLocation();
    });

    describe("at the start", () => {
        it("keeps club champions for a member of a club", () => {
            setChatVars({ CLUB_INFO: { id_club: 1 } });
            const { start, isClubChampEnabled } = loadPage();
            start();
            expect(isClubChampEnabled()).toBe(true);
        });

        it("counts the club id 0 as a club", () => {
            setChatVars({ CLUB_INFO: { id_club: 0 } });
            const { start, isClubChampEnabled } = loadPage();
            start();
            expect(isClubChampEnabled()).toBe(true);
        });

        it.each([
            ["no chat data", undefined],
            ["club data that cannot be read", { CLUB_INFO: null }],
            ["the club id false", { CLUB_INFO: { id_club: false } }],
            ["the club id null", { CLUB_INFO: { id_club: null } }],
        ])("switches club champions off with %s", (_case, chatVars) => {
            setChatVars(chatVars);
            const { start, isClubChampEnabled } = loadPage();
            expect(isClubChampEnabled()).toBe(true);
            start();
            expect(isClubChampEnabled()).toBe(false);
        });

        it("switches them off for the game of the page only", () => {
            const { start, isClubChampEnabled } = loadPage();
            start();
            MockHelper.mockDomain("www.comixharem.com", "home.html");
            expect(isClubChampEnabled()).toBe(true);
        });
    });

    describe("on the club page", () => {
        it("hides the team skip button and shows the challenge", () => {
            showClub(tab() + TEAM_SKIP + CONTAINER);
            loadPage().onPage();
            expect(display(".btn_skip_team_cooldown")).toBe("none");
            expect(display(".challenge_container")).toBe("block");
        });

        it("leaves the challenge hidden while the champion can be skipped", () => {
            showClub(tab() + TEAM_SKIP + CHAMPION_SKIP + CONTAINER);
            loadPage().onPage();
            expect(display(".btn_skip_team_cooldown")).toBe("none");
            expect(display(".btn_skip_champion_cooldown")).toBe("");
            expect(display(".challenge_container")).toBe("none");
        });

        it.each([
            ["the champion tab is closed", tab(false)],
            ["there is no champion tab", ""],
            ["two champion tabs are visible", tab() + tab()],
        ])("changes nothing while %s", (_case, tabs) => {
            showClub(tabs + TEAM_SKIP + CONTAINER);
            loadPage().onPage();
            expect(display(".btn_skip_team_cooldown")).toBe("");
            expect(display(".challenge_container")).toBe("none");
        });
    });
});
