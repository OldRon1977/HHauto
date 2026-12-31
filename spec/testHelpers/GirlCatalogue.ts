// Read access to the girl catalogue in data/girls: real master data of the
// games, no account data. Level, grade, gear and blessings are not in it -- a
// test that needs them sets them itself.

import { readFileSync } from 'fs';
import { join } from 'path';

export interface CatalogueGirl {
    id_girl: number;
    name: string;
    rarity: string;
    class: number;
    element: string;
    nb_grades: number;
    carac1: number;
    carac2: number;
    carac3: number;
    /** At level 750 with every grade; no gear, skills or blessing. */
    carac1_750: number;
    carac2_750: number;
    carac3_750: number;
    eye_color1: string;
    eye_color2: string;
    hair_color1: string;
    hair_color2: string;
    zodiac: string;
    figure: number;
    id_role: number | null;
}

export type CatalogueGame = 'hh' | 'ph' | 'ch' | 'gpsh' | 'tpsh';

const loaded = new Map<CatalogueGame, CatalogueGirl[]>();

export function catalogueGirls(game: CatalogueGame = 'hh'): CatalogueGirl[] {
    let girls = loaded.get(game);
    if (!girls) {
        girls = JSON.parse(readFileSync(join(__dirname, `../../data/girls/${game}.json`), 'utf-8')) as CatalogueGirl[];
        loaded.set(game, girls);
    }
    return girls;
}

/** The girl with this id; throws when the catalogue does not know her. */
export function catalogueGirl(id: number, game: CatalogueGame = 'hh'): CatalogueGirl {
    const girl = catalogueGirls(game).find(g => g.id_girl === id);
    if (!girl) throw new Error(`girl ${id} is not in the catalogue of ${game}`);
    return girl;
}
