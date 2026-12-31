import { MockHelper } from "../testHelpers/MockHelpers";
import { readNavigation } from "../testHelpers/PipelineBlock";

const NOW = new Date("2025-06-15T12:00:00.000Z").getTime();
const MINUTE = 60_000;
const WORK_PAUSE = "HHAuto_Temp_workPause";
const AUTO_LOOP = "HHAuto_Temp_autoLoop";
const TEAM_URL = "/edit-team.html?battle_type=leagues";

const storePause = (values: Record<string, unknown> = {}) => sessionStorage.setItem(WORK_PAUSE, JSON.stringify({
    since: NOW - 5 * MINUTE, lastActivity: NOW - MINUTE, zone: "team", zoneUrl: TEAM_URL, returnToZone: false, ...values,
}));
const readPause = () => JSON.parse(sessionStorage.getItem(WORK_PAUSE) ?? "null") as Record<string, unknown> | null;
const readNotice = () => document.querySelector("#hhWorkPause .hhWorkPauseText")?.textContent ?? null;
/** The log is stored after a second. */
const readLog = () => {
    jest.advanceTimersByTime(1000);
    return Object.values({ ...sessionStorage }).join("\n");
};

/** Opens a page of the game and loads the script anew. */
function openPage(page: string, path: string) {
    MockHelper.mockDomain("www.hentaiheroes.com", path);
    MockHelper.mockPage(page);
    jest.resetModules();
    const { workPauseControl, workPauseHolds } = require("../../src/app/workPause") as typeof import("../../src/app/workPause");
    const hold = require("../../src/core/scheduler/autoLoopHold") as typeof import("../../src/core/scheduler/autoLoopHold");
    const { setAutoLoopKick } = require("../../src/core/scheduler/autoLoopKick") as typeof import("../../src/core/scheduler/autoLoopKick");
    const kick = jest.fn();
    setAutoLoopKick(kick);
    return { control: workPauseControl, holds: () => workPauseHolds(page), hold, kick };
}

describe("The pause while the player works", () => {
    const restoreLocation = MockHelper.snapshotLocation();
    const savedAddStyle = GM_addStyle;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        // The lower end of every random delay: 300 ms before a navigation.
        jest.spyOn(Math, "random").mockReturnValue(0);
        localStorage.clear();
        sessionStorage.clear();
        sessionStorage.setItem(AUTO_LOOP, "true");
        window.GM_addStyle = (() => undefined) as unknown as typeof GM_addStyle;
    });

    afterEach(() => {
        jest.clearAllTimers();
        jest.useRealTimers();
        jest.restoreAllMocks();
        window.GM_addStyle = savedAddStyle;
        document.body.innerHTML = "";
        restoreLocation();
    });

    describe("start", () => {
        it("notes the page of the zone it began on", () => {
            openPage("edit-team", TEAM_URL).control.start("team");
            expect(readPause()).toEqual({ since: NOW, lastActivity: NOW, zone: "team", zoneUrl: TEAM_URL, returnToZone: false });
            expect(readLog()).toContain("Work pause: started (team)");
        });

        it("goes on with a running pause of the same zone, away from its pages too", () => {
            storePause({ returnToZone: true });
            openPage("girl", "/girl/11").control.start("team");
            expect(readPause()).toEqual({
                since: NOW - 5 * MINUTE, lastActivity: NOW, zone: "team", zoneUrl: TEAM_URL, returnToZone: false,
            });
            expect(readLog()).not.toContain("Work pause: started");
        });

        it("replaces the pause of the other zone", () => {
            storePause();
            openPage("shop", "/shop.html").control.start("gear");
            expect(readPause()).toEqual({ since: NOW, lastActivity: NOW, zone: "gear", zoneUrl: "/shop.html", returnToZone: false });
        });

        it("knows no address when it begins away from the zone", () => {
            openPage("home", "/home.html").control.start("gear");
            expect(readPause()).toEqual({ since: NOW, lastActivity: NOW, zone: "gear", returnToZone: false });
        });
    });

    describe("touch", () => {
        it("counts the idle limit from now on and names the source after a quiet minute", () => {
            storePause();
            openPage("edit-team", TEAM_URL).control.touch("team gear");
            expect(readPause()).toMatchObject({ since: NOW - 5 * MINUTE, lastActivity: NOW });
            expect(readLog()).toContain("Work pause: activity after 60 s quiet -- team gear; back to 15 min.");
        });

        it("stores at most every two seconds", () => {
            storePause();
            const { control } = openPage("edit-team", TEAM_URL);
            control.touch("work");
            jest.setSystemTime(NOW + 1_999);
            control.touch("work");
            expect(readPause()).toMatchObject({ lastActivity: NOW });
            jest.setSystemTime(NOW + 2_000);
            control.touch("work");
            expect(readPause()).toMatchObject({ lastActivity: NOW + 2_000 });
        });

        it("starts no pause", () => {
            const { control } = openPage("edit-team", TEAM_URL);
            control.touch("work");
            control.returnToZone();
            expect(readPause()).toBeNull();
            expect(control.isActive()).toBe(false);
        });
    });

    describe("holding", () => {
        it.each([
            { zone: "team", page: "edit-team", path: TEAM_URL, name: "Team optimization" },
            { zone: "team", page: "teams", path: "/teams.html", name: "Team optimization" },
            { zone: "gear", page: "shop", path: "/shop.html", name: "HH Gear" },
        ])("holds for zone $zone on $page and says so", ({ zone, page, path, name }) => {
            storePause({ zone });
            expect(openPage(page, path).holds()).toBe(true);
            // One of the 15 minutes is over.
            expect(readNotice()).toBe(`${name}: automation paused (14 min left without activity)`);
            expect(readLog()).toContain("Work pause: holding the automation, 14 min left without work.");
        });

        it("counts the minutes down in the same notice", () => {
            storePause();
            const { holds } = openPage("edit-team", TEAM_URL);
            holds();
            jest.setSystemTime(NOW + 13 * MINUTE + 30_000);
            holds();
            expect(readNotice()).toBe("Team optimization: automation paused (1 min left without activity)");
            expect(document.querySelectorAll("#hhWorkPause")).toHaveLength(1);
        });

        it.each([
            { title: "no pause is stored", stored: null },
            { title: "the stored one has no time", stored: JSON.stringify({ zone: "team" }) },
            { title: "the stored text is no object", stored: "null" },
            { title: "the stored text is damaged", stored: "{" },
        ])("does not hold when $title, and takes a notice away", ({ stored }) => {
            const { holds } = openPage("edit-team", TEAM_URL);
            storePause();
            holds();
            expect(readNotice()).not.toBeNull();
            if (stored === null) sessionStorage.removeItem(WORK_PAUSE);
            else sessionStorage.setItem(WORK_PAUSE, stored);
            expect(holds()).toBe(false);
            expect(readNotice()).toBeNull();
        });

        it("ends when the player leaves the zone", () => {
            storePause();
            expect(openPage("home", "/home.html").holds()).toBe(false);
            expect(readPause()).toBeNull();
            expect(readLog()).toContain("Work pause: ended -- the team page was left and no run is going.");
        });

        it("ends after 15 minutes without work", () => {
            storePause({ lastActivity: NOW - 15 * MINUTE });
            expect(openPage("edit-team", TEAM_URL).holds()).toBe(false);
            expect(readPause()).toBeNull();
            expect(readLog()).toContain("Work pause: ended -- 15 minutes without work (team).");
        });

        it("takes a calculation that holds the loop as work", () => {
            storePause({ lastActivity: NOW - 20 * MINUTE });
            const { holds, hold } = openPage("edit-team", TEAM_URL);
            hold.holdAutoLoop("team selection");
            expect(holds()).toBe(true);
            expect(readPause()).toMatchObject({ lastActivity: NOW });
        });
    });

    describe("a run on other pages", () => {
        const UPGRADE = "/mythic-equipment-upgrade.html?id_member_item_equipped=5";
        const GIRL_UPGRADE = "/girl-equipment-upgrade.html?id_girl_armor_equipped=5";
        const QUEUE = [{ id: 5, name: "Item", slot: 1 }];

        it.each([
            { queue: "gearUpgradeQueue", page: "", path: UPGRADE, isHeld: true },
            { queue: "gearUpgradeQueue", page: "", path: GIRL_UPGRADE, isHeld: true },
            { queue: "gearUpgradeQueue", page: "shop", path: "/shop.html", isHeld: true },
            { queue: "gearUpgradeQueue", page: "girl", path: "/girl/11", isHeld: false },
            { queue: "girlGearUpgradeQueue", page: "", path: GIRL_UPGRADE, isHeld: true },
            { queue: "girlGearUpgradeQueue", page: "girl", path: "/girl/11", isHeld: true },
            { queue: "girlGearUpgradeQueue", page: "shop", path: "/shop.html", isHeld: false },
            { queue: "girlGearUpgradeQueue", page: "home", path: "/home.html", isHeld: false },
        ])("$queue on \"$page\" $path: held is $isHeld", ({ queue, page, path, isHeld }) => {
            storePause();
            localStorage.setItem(`HHAuto_Temp_${queue}`, JSON.stringify(QUEUE));
            expect(openPage(page, path).holds()).toBe(isHeld);
            // Each step counts as work.
            if (isHeld) expect(readPause()).toMatchObject({ lastActivity: NOW });
            else expect(readPause()).toBeNull();
        });

        it("does not hold on an upgrade page for an empty queue", () => {
            storePause();
            localStorage.setItem("HHAuto_Temp_gearUpgradeQueue", "[]");
            expect(openPage("", UPGRADE).holds()).toBe(false);
        });

        it.each([
            { mode: "team", page: "waifu", isHeld: true },
            { mode: "team", page: "harem", isHeld: true },
            { mode: "team", page: "girl", isHeld: true },
            { mode: "team", page: "quest", isHeld: true },
            { mode: "team", page: "home", isHeld: false },
            { mode: "list", page: "girl", isHeld: false },
        ])("a run in mode $mode on $page: held is $isHeld", ({ mode, page, isHeld }) => {
            storePause();
            sessionStorage.setItem("HHAuto_Temp_haremGirlMode", mode);
            expect(openPage(page, "/some-page.html").holds()).toBe(isHeld);
        });
    });

    describe("the way back after a run", () => {
        it("opens the team the player had open, with Nutaku's session left to gotoPage", () => {
            storePause({ zoneUrl: "/edit-team.html?battle_type=leagues&sess=abc&id_team=3" });
            const { control, holds } = openPage("girl", "/girl/11");
            control.returnToZone();
            expect(readPause()).toMatchObject({ lastActivity: NOW, returnToZone: true });
            expect(holds()).toBe(true);
            expect(readNavigation()).toBe("/edit-team.html?battle_type=leagues&id_team=3 in 300ms");
        });

        it("goes to the market for the gear zone, without a known address too", () => {
            storePause({ zone: "gear", zoneUrl: undefined, returnToZone: true });
            openPage("home", "/home.html").holds();
            expect(readNavigation()).toBe("/shop.html in 300ms");
        });

        it("asks again only after ten seconds", () => {
            storePause({ returnToZone: true });
            const { holds } = openPage("girl", "/girl/11");
            const countAsks = () => readLog().split("back to the team page").length - 1;
            holds();
            expect(countAsks()).toBe(1);
            jest.setSystemTime(NOW + 9_999);
            holds();
            expect(countAsks()).toBe(1);
            jest.setSystemTime(NOW + 12_000);
            holds();
            expect(countAsks()).toBe(2);
        });

        it("is over once the zone is reached", () => {
            storePause({ returnToZone: true });
            expect(openPage("edit-team", TEAM_URL).holds()).toBe(true);
            expect(readPause()).toMatchObject({ lastActivity: NOW, returnToZone: false });
            expect(readNavigation()).toBeNull();
        });

        // Version 8.17.0 knew only the team zone and used other names.
        it("understands a pause in the old format", () => {
            sessionStorage.setItem(WORK_PAUSE, JSON.stringify({
                since: NOW - MINUTE, lastActivity: NOW - MINUTE, teamUrl: TEAM_URL, returnToTeam: true,
            }));
            expect(openPage("girl", "/girl/11").holds()).toBe(true);
            expect(readNavigation()).toBe("/edit-team.html?battle_type=leagues in 300ms");
        });
    });

    describe("the button on the notice", () => {
        const resume = () => { $("#hhWorkPauseResume").trigger("click"); };

        it("ends the pause; the running loop goes on by itself", () => {
            storePause();
            const { holds, kick } = openPage("edit-team", TEAM_URL);
            holds();
            expect($("#hhWorkPauseResume").text()).toBe("Resume automation");
            resume();
            expect(readPause()).toBeNull();
            expect(readNotice()).toBeNull();
            expect(readLog()).toContain("Work pause: ended -- resumed by the player.");
            expect(kick).not.toHaveBeenCalled();
        });

        it("starts the loop when a run has switched it off", () => {
            storePause();
            const { holds, kick } = openPage("edit-team", TEAM_URL);
            holds();
            sessionStorage.setItem(AUTO_LOOP, "false");
            resume();
            jest.advanceTimersByTime(499);
            expect(kick).not.toHaveBeenCalled();
            jest.advanceTimersByTime(1);
            expect(kick).toHaveBeenCalledTimes(1);
        });
    });

    // jsdom marks no event as trusted, so the listeners are called directly.
    describe("the player's hand", () => {
        function listen(page: string, path: string) {
            const listeners = new Map<string, (event: unknown) => void>();
            jest.spyOn(document, "addEventListener").mockImplementation((type: string, listener: unknown) => {
                listeners.set(type, listener as (event: unknown) => void);
            });
            storePause();
            const { holds } = openPage(page, path);
            holds();
            listeners.delete("DOMContentLoaded");
            return (type: string, event: Record<string, unknown> = {}) =>
                listeners.get(type)?.({ type, isTrusted: true, target: document.body, ...event });
        }
        const readLastActivity = () => readPause()?.lastActivity;

        it.each(["mousedown", "keydown", "wheel", "touchstart"])("counts a %s as work", (type) => {
            const send = listen("edit-team", TEAM_URL);
            send(type, { isTrusted: false });
            expect(readLastActivity()).toBe(NOW - MINUTE);
            send(type);
            expect(readLastActivity()).toBe(NOW);
            expect(readLog()).toContain(`activity after 60 s quiet -- ${type} on body`);
        });

        it("counts a mouse move only when the pointer moved three pixels", () => {
            const send = listen("edit-team", TEAM_URL);
            send("mousemove", { screenX: 100, screenY: 100 });
            expect(readLastActivity()).toBe(NOW);
            jest.setSystemTime(NOW + 5_000);
            send("mousemove", { screenX: 102, screenY: 98 });
            expect(readLastActivity()).toBe(NOW);
            send("mousemove", { screenX: 100, screenY: 103 });
            expect(readLastActivity()).toBe(NOW + 5_000);
        });

        it("does not count on the pages of a run", () => {
            sessionStorage.setItem("HHAuto_Temp_haremGirlMode", "team");
            const send = listen("girl", "/girl/11");
            jest.setSystemTime(NOW + 5_000);
            send("mousedown");
            expect(readLastActivity()).toBe(NOW);
        });
    });
});
