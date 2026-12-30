// girlLists.ts -- the girls the open page lists, by id.
//
// The lists differ in what they hold: on the waifu page the whole harem, on the
// home page only some fields of each girl, on the harem page every known girl
// (docs/reference/data-sources-inventory.md).

import { readForeignText } from "../core/storage/unregisteredKeys";
import { ConfigHelper } from "./ConfigHelper";
import { getHHVars } from "./gameVars";
import { getPage } from "./PageHelper";

/** The fields a caller may ask for. The home page leaves shards out. */
export interface ListedGirl {
    shards?: number;
}

/** By the girl's id as text. */
export type GirlsById = Map<string, ListedGirl>;

/** Where the script "OCD" keeps the harem, as [id, girl] pairs. */
const OCD_GIRLS_KEY = "HHS.HHPNMap";

const isOnPage = (pageId: string): boolean => getPage() === ConfigHelper.getHHScriptVars(pageId);

/** The girls OCD has stored, else those of the open page; null without either. */
export function readListedGirls(): GirlsById | null {
    const list = readOcdGirls()
        ?? (isOnPage("pagesIDEditTeam") ? getHHVars("availableGirls") : null)
        ?? (isOnPage("pagesIDWaifu") ? getHHVars("girls_data_list") : null)
        ?? getHHVars("girlsDataList");
    if (list === null || list === undefined) return null;
    return list instanceof Map ? list : toGirlsById(list);
}

/**
 * The waifu page's own list, null on any other page.
 *
 * OCD's list is only as fresh as OCD's last pass over the harem. The waifu page
 * lists the harem as the game has it now, and updateHaremSize counts the stored
 * size from this very list -- so it is the one list that can be held against
 * that size.
 */
export function readWaifuPageGirls(): GirlsById | null {
    if (!isOnPage("pagesIDWaifu")) return null;
    const list = getHHVars("girls_data_list", false);
    return list === null || list === undefined ? null : toGirlsById(list);
}

export function isWaifuPage(): boolean {
    return isOnPage("pagesIDWaifu");
}

/** The fields of a girl the export writes. */
export interface ExportableGirl {
    name: string;
    rarity: string;
    class: number | string;
    figure: number | string;
    level: number | string;
    graded: number | string;
    nb_grades: number | string;
    caracs: { carac1: number | string; carac2: number | string; carac3: number | string };
    position_img: string;
    eye_color1: string;
    hair_color1: string;
    zodiac: string;
    element: string;
}

/** The girls with their full data, as the team pages and the waifu page have them; null without a list. */
export function readExportableGirls(): Record<string, ExportableGirl> | null {
    return (getHHVars('girls_data_list') || getHHVars('availableGirls')) as Record<string, ExportableGirl> | null;
}

/** The filter of the girls: the team list, the team editor and the waifu page have it. */
export function findGirlFilter(): JQuery<HTMLElement> {
    return $("#filter_girls");
}

/** The game sends an array on some pages and an object keyed by id on others. */
function toGirlsById(list: object): GirlsById {
    const girls: GirlsById = new Map();
    for (const girl of Object.values(list)) {
        if (girl?.id_girl !== undefined) girls.set(String(girl.id_girl), girl);
    }
    return girls;
}

function readOcdGirls(): GirlsById | null {
    const text = readForeignText(OCD_GIRLS_KEY);
    if (text === null) return null;
    try {
        const pairs: [unknown, ListedGirl][] = JSON.parse(text);
        return new Map(pairs.map(([id, girl]) => [String(id), girl]));
    } catch {
        return null;
    }
}
