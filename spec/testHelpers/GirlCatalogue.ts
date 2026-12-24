// Read access to the girl catalogue in data/girls: real master data of the
// game, no account data. Level, grade, gear and blessings are not in it -- a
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
    eye_color1: string;
    eye_color2: string;
    hair_color1: string;
    hair_color2: string;
    zodiac: string;
    figure: number;
    id_role: number | null;
}

let girls: CatalogueGirl[] | null = null;

export function catalogueGirls(): CatalogueGirl[] {
    girls ??= JSON.parse(readFileSync(join(__dirname, '../../data/girls/hh.json'), 'utf-8')) as CatalogueGirl[];
    return girls;
}

/** The girl with this id; throws when the catalogue does not know her. */
export function catalogueGirl(id: number): CatalogueGirl {
    const girl = catalogueGirls().find(g => g.id_girl === id);
    if (!girl) throw new Error(`girl ${id} is not in the catalogue`);
    return girl;
}
