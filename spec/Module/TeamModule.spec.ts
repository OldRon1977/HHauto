import { TeamModule } from "../../src/Module/TeamModule";
import { availableGirls } from "../testHelpers/TeamData";

describe("TeamModule.getSelectedGirls -- the team selected on the team list", () => {
    /** The team list with team `index` selected, holding the girls `ids`. */
    function teamListPage(index: number, ids: number[]) {
        document.body.innerHTML =
            "<div id=\"hh_hentai\" page=\"teams\">" +
            `<div class="team-slot-container selected-team" data-team-index="${index}"></div>` +
            "</div>";
        const girls = ids.map(id => ({ id_girl: id, girl: { name: "Girl_" + id } }));
        unsafeWindow.teams_data = { [index]: { girls, max_team_size: 7 } } as unknown as typeof unsafeWindow.teams_data;
    }
    const selectedIds = () => TeamModule.getSelectedGirls().map(girl => girl.id_girl);

    afterEach(() => {
        document.body.innerHTML = "";
        delete (unsafeWindow as any).teams_data;
        localStorage.clear();
        sessionStorage.clear();
    });

    it("returns [] (not undefined) when no team is selected", () => {
        // Consumers read `.length` right away, so it must be an array.
        document.body.innerHTML = "<div id=\"hh_hentai\" page=\"teams\"></div>";
        expect(TeamModule.getSelectedGirls()).toEqual([]);
    });

    // The game states capacity (max_team_size) separately from occupancy, so
    // "not seven" is not "unreadable"; it is a young account.
    it("returns the girls a team of fewer than seven actually holds", () => {
        teamListPage(0, [1, 4, 7]);
        expect(selectedIds()).toEqual([1, 4, 7]);
    });

    it("returns [] for a team with no girls in it", () => {
        teamListPage(1, []);
        expect(TeamModule.getSelectedGirls()).toEqual([]);
    });

    it("returns the seven girls of a full team", () => {
        teamListPage(2, [11, 22, 33, 44, 55, 66, 77]);
        expect(selectedIds()).toEqual([11, 22, 33, 44, 55, 66, 77]);
    });
});

describe('TeamModule.mapAvailableGirl -- raw availableGirls -> GirlData', () => {
    const src = availableGirls[0];

    it('maps an entry field for field', () => {
        const g = TeamModule.mapAvailableGirl(src);

        expect(g.id_girl).toBe(1);
        expect(g.name).toBe('Girl A');
        expect(g.carac1).toBe(900.5);
        expect(g.carac2).toBe(600);
        expect(g.carac3).toBe(300);
        expect(g.rarity).toBe('mythic');
        expect(g.nb_grades).toBe(6);
        expect(g.element).toBe('water');
        expect(g.hairColor).toBe('F00');
        expect(g.eyeColor).toBe('00F');
        expect(g.zodiac).toBe('♐︎ Sagittarius');
    });

    it('strips the .png the game appends to the position', () => {
        expect(src.position_img).toBe('4.png');
        expect(TeamModule.mapAvailableGirl(src).position).toBe('4');
    });

    it('carries the blessing flags across under their per-context names', () => {
        const g = TeamModule.mapAvailableGirl(src);
        expect(g.can_be_blessed_league).toBe(true);
        expect(g.can_be_blessed_labyrinth).toBe(false);
        expect(g.blessingBonuses).toEqual({ pvp_v3: { carac1: [40], carac2: [40], carac3: [40] } });
    });

    it('prefers element_data.type over element, falls back to fire', () => {
        // The game sends both; element_data wins because it is the one that
        // follows an element change.
        expect(TeamModule.mapAvailableGirl({ ...src, element: 'psychic' }).element)
            .toBe('water');
        expect(TeamModule.mapAvailableGirl({ id_girl: 1, element: 'light' }).element).toBe('light');
        expect(TeamModule.mapAvailableGirl({ id_girl: 1 }).element).toBe('fire');
    });

    it('defaults missing numerics and rarity safely', () => {
        const g = TeamModule.mapAvailableGirl({ id_girl: 7 });
        expect(g.carac1).toBe(0);
        expect(g.level).toBe(1);
        expect(g.graded).toBe(0);
        expect(g.rarity).toBe('common');
        expect(g.caracs).toBeUndefined();
        expect(g.class).toBeUndefined();
        expect(g.position).toBeUndefined();
    });

    it('omits can_be_blessed flags when not boolean', () => {
        const g = TeamModule.mapAvailableGirl({ id_girl: 9, can_be_blessed: 'yes' as any });
        expect('can_be_blessed_league' in g).toBe(false);
    });
});

describe('TeamModule -- edit-team workflow (unequip -> pick -> assign -> stuff)', () => {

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
        (unsafeWindow as any).availableGirls = ids.map(id => ({
            id_girl: id, name: 'Girl_' + id, rarity: 'mythic', nb_grades: 6,
            skill_tiers_info: { 5: { skill_points_used: 0 } },
        }));
    }

    afterEach(() => {
        document.body.innerHTML = '';
        delete (unsafeWindow as any).availableGirls;
        delete (unsafeWindow as any).battle_type;
        delete (unsafeWindow as any).teamId;
        if (unsafeWindow.shared?.general) delete (unsafeWindow.shared.general as any).hh_ajax;
        localStorage.clear();
        sessionStorage.clear();
    });

    it('reads the girl ids from the hexagons in position order', () => {
        editTeamPage([11, 22, 33, 44, 55, 66, 77]);
        expect(TeamModule.getEditTeamGirlIds()).toEqual([11, 22, 33, 44, 55, 66, 77]);
    });

    it('skips empty hexagon slots', () => {
        editTeamPage([11, null, 33, null, null, null, null]);
        expect(TeamModule.getEditTeamGirlIds()).toEqual([11, 33]);
    });

    it('builds team girls from availableGirls on the edit page', () => {
        const ids = [11, 22, 33, 44, 55, 66, 77];
        editTeamPage(ids);
        availableGirls(ids);
        const girls = TeamModule.getSelectedGirls();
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

        const girls = TeamModule.getSelectedGirls();

        expect(girls.map(g => g.id_girl)).toEqual([11, 22, 33]);
    });

    it('returns [] on the edit page when availableGirls is missing', () => {
        editTeamPage([11, 22, 33, 44, 55, 66, 77]);
        expect(TeamModule.getSelectedGirls()).toEqual([]);
    });

    it('returns [] on the edit page when a hexagon girl is unknown', () => {
        editTeamPage([11, 22, 33, 44, 55, 66, 999]);
        availableGirls([11, 22, 33, 44, 55, 66, 77]);
        expect(TeamModule.getSelectedGirls()).toEqual([]);
    });

    // No assertion on the full edit_team payload: it would compare the call
    // with a copy of itself. Whether the game accepts that shape is checked
    // in scripts/live-check. The branches below are our own conditions.

    it('omits id_team when the page has none', () => {
        const sent: any[] = [];
        if (!unsafeWindow.shared!.general) (unsafeWindow.shared as any).general = {};
        (unsafeWindow.shared!.general as any).hh_ajax = (params: any, cb: (d: any) => void) => {
            sent.push(params); cb({ success: true });
        };
        const outcomes: unknown[] = [];
        TeamModule.saveTeamIds([11, 22, 33, 44, 55, 66, 77], (...outcome) => outcomes.push(outcome));
        expect(sent[0].id_team).toBeUndefined();
        expect(sent[0].battle_type).toBe('leagues');
        expect(outcomes).toEqual([[true, '']]);
    });

    it('reports why the game refused a team', () => {
        if (!unsafeWindow.shared!.general) (unsafeWindow.shared as any).general = {};
        (unsafeWindow.shared!.general as any).hh_ajax = (_params: any, cb: (d: any) => void) => {
            cb({ success: false, error: 'not allowed' });
        };
        const outcomes: unknown[] = [];
        TeamModule.saveTeamIds([11, 22, 33, 44, 55, 66, 77], (...outcome) => outcomes.push(outcome));
        expect(outcomes).toEqual([[false, 'not allowed']]);
    });

    it('reports a failure when hh_ajax is unavailable', () => {
        const outcomes: unknown[] = [];
        TeamModule.saveTeamIds([11, 22, 33, 44, 55, 66, 77], (...outcome) => outcomes.push(outcome));
        expect(outcomes).toEqual([[false, 'hh_ajax unavailable']]);
    });
});
