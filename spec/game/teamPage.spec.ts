import {
    readEditTeamGirlIds, readFirstTeamGirlId, readSavedTeamIds, readSelectedGirls, saveTeam,
} from "../../src/game/teamPage";
import { pageGlobals } from "../testHelpers/PageGlobals";

describe("readSelectedGirls -- the team selected on the team list", () => {
    /** The team list with team `index` selected, holding the girls `ids`. */
    function teamListPage(index: number, ids: number[]) {
        document.body.innerHTML =
            "<div id=\"hh_hentai\" page=\"teams\">" +
            `<div class="team-slot-container selected-team" data-team-index="${index}"></div>` +
            "</div>";
        const girls = ids.map(id => ({ id_girl: id, girl: { name: "Girl_" + id } }));
        unsafeWindow.teams_data = { [index]: { girls, max_team_size: 7 } } as unknown as typeof unsafeWindow.teams_data;
    }
    const selectedIds = () => readSelectedGirls().map(girl => girl.id_girl);

    afterEach(() => {
        document.body.innerHTML = "";
        delete pageGlobals.teams_data;
        localStorage.clear();
        sessionStorage.clear();
    });

    it("returns [] (not undefined) when no team is selected", () => {
        // Consumers read `.length` right away, so it must be an array.
        document.body.innerHTML = "<div id=\"hh_hentai\" page=\"teams\"></div>";
        expect(readSelectedGirls()).toEqual([]);
    });

    // The game states capacity (max_team_size) separately from occupancy, so
    // "not seven" is not "unreadable"; it is a young account.
    it("returns the girls a team of fewer than seven actually holds", () => {
        teamListPage(0, [1, 4, 7]);
        expect(selectedIds()).toEqual([1, 4, 7]);
    });

    it("returns [] for a team with no girls in it", () => {
        teamListPage(1, []);
        expect(readSelectedGirls()).toEqual([]);
    });

    it("returns the seven girls of a full team", () => {
        teamListPage(2, [11, 22, 33, 44, 55, 66, 77]);
        expect(selectedIds()).toEqual([11, 22, 33, 44, 55, 66, 77]);
    });
});

describe('the edit-team page (unequip -> pick -> assign -> stuff)', () => {

    function editTeamPage(positions: Array<number | null>) {
        const hexes = positions.map((id, i) => id === null
            ? `<div class="team-member-container" data-team-member-position="${i}"></div>`
            : `<div class="team-member-container" data-team-member-position="${i}" data-girl-id="${id}"></div>`).join('');
        document.body.innerHTML =
            '<div id="hh_hentai" page="edit-team">'
            + '<div class="team-hexagon">' + hexes + '</div>'
            + '</div>';
    }

    function availableGirls(ids: number[]) {
        pageGlobals.availableGirls = ids.map(id => ({
            id_girl: id, name: 'Girl_' + id, rarity: 'mythic', nb_grades: 6,
            skill_tiers_info: { 5: { skill_points_used: 0 } },
        }));
    }

    /** hh_ajax answering every request with `answer`; returns what was sent. */
    function mockAjax(answer: unknown) {
        const sent: Record<string, unknown>[] = [];
        if (!unsafeWindow.shared!.general) unsafeWindow.shared!.general = {};
        unsafeWindow.shared!.general!.hh_ajax = ((params: Record<string, unknown>, cb: (d: unknown) => void) => {
            sent.push(params); cb(answer);
        }) as (...args: unknown[]) => unknown;
        return sent;
    }

    afterEach(() => {
        document.body.innerHTML = '';
        delete pageGlobals.availableGirls;
        delete pageGlobals.battle_type;
        delete pageGlobals.teamId;
        delete pageGlobals.teamGirls;
        if (unsafeWindow.shared?.general) delete unsafeWindow.shared.general.hh_ajax;
        localStorage.clear();
        sessionStorage.clear();
    });

    it('reads the girl ids from the hexagons in position order', () => {
        editTeamPage([11, 22, 33, 44, 55, 66, 77]);
        expect(readEditTeamGirlIds()).toEqual([11, 22, 33, 44, 55, 66, 77]);
    });

    it('skips empty hexagon slots', () => {
        editTeamPage([11, null, 33, null, null, null, null]);
        expect(readEditTeamGirlIds()).toEqual([11, 33]);
    });

    it('reads -1 as the first girl of a page without that slot', () => {
        editTeamPage([]);
        expect(readFirstTeamGirlId()).toBe(-1);
    });

    it('builds team girls from availableGirls on the edit page', () => {
        const ids = [11, 22, 33, 44, 55, 66, 77];
        editTeamPage(ids);
        availableGirls(ids);
        const girls = readSelectedGirls();
        expect(girls).toHaveLength(7);
        expect(girls[0].id_girl).toBe(11);
        expect(girls[0].girl.name).toBe('Girl_11');
        expect(girls[0].girl.rarity).toBe('mythic');
        expect(girls[0].skill_tiers_info).toBeDefined();
    });

    it('builds the girls a partial hexagon team holds', () => {
        // Three of seven hexagons filled -- the state of any account that has
        // not filled its team. Under the old fixed seven this answered [].
        editTeamPage([11, 22, 33, null, null, null, null]);
        availableGirls([11, 22, 33, 44]);

        const girls = readSelectedGirls();

        expect(girls.map(g => g.id_girl)).toEqual([11, 22, 33]);
    });

    it('returns [] on the edit page when availableGirls is missing', () => {
        editTeamPage([11, 22, 33, 44, 55, 66, 77]);
        expect(readSelectedGirls()).toEqual([]);
    });

    it('returns [] on the edit page when a hexagon girl is unknown', () => {
        editTeamPage([11, 22, 33, 44, 55, 66, 999]);
        availableGirls([11, 22, 33, 44, 55, 66, 77]);
        expect(readSelectedGirls()).toEqual([]);
    });

    it('reads no saved team on a page without teamGirls', () => {
        expect(readSavedTeamIds()).toEqual([]);
    });

    it('reads the ids of the saved team as numbers', () => {
        pageGlobals.teamGirls = [{ id_girl: '11' }, { id_girl: 22 }];
        expect(readSavedTeamIds()).toEqual([11, 22]);
    });

    // No assertion on the full edit_team payload: it would compare the call
    // with a copy of itself. Whether the game accepts that shape is checked
    // in scripts/live-check. The branches below are our own conditions.

    it('omits id_team when the page has none', () => {
        const sent = mockAjax({ success: true });
        const outcomes: unknown[] = [];
        saveTeam([11, 22, 33, 44, 55, 66, 77], (...outcome) => outcomes.push(outcome));
        expect(sent[0].id_team).toBeUndefined();
        expect(sent[0].battle_type).toBe('leagues');
        expect(outcomes).toEqual([[true, '']]);
    });

    it('sends the team slot and the battle type of the page', () => {
        pageGlobals.teamId = '42';
        pageGlobals.battle_type = 'seasons';
        const sent = mockAjax({ success: true });
        saveTeam([11, 22, 33, 44, 55, 66, 77], () => {});
        expect(sent[0].id_team).toBe(42);
        expect(sent[0].battle_type).toBe('seasons');
    });

    it('reports why the game refused a team', () => {
        mockAjax({ success: false, error: 'not allowed' });
        const outcomes: unknown[] = [];
        saveTeam([11, 22, 33, 44, 55, 66, 77], (...outcome) => outcomes.push(outcome));
        expect(outcomes).toEqual([[false, 'not allowed']]);
    });

    it('reports a failure when hh_ajax is unavailable', () => {
        const outcomes: unknown[] = [];
        saveTeam([11, 22, 33, 44, 55, 66, 77], (...outcome) => outcomes.push(outcome));
        expect(outcomes).toEqual([[false, 'hh_ajax unavailable']]);
    });
});
