// whyNot.ts -- "Why not ...?" of the team popup: what a girl would change on
// each position of a proposed team.
//
// The change is one in effective power, split by cause; the league rubrics add
// the change in expected points, because the fight simulation does not split by
// cause.

import type { RubricResult } from "./calculateRubric";
import type { GirlData } from "./teamGirl";
import type { PowerBreakdown } from "./teamModel";

export interface WhyNotRow {
    /** The proposed girl whose place she would take. */
    replacedId: number;
    breakdown: PowerBreakdown;
    /** Change in expected league points; null without opponents. */
    points: number | null;
}

export type WhyNotAnswer =
    | { kind: "unknownName"; name: string }
    | { kind: "notWeighed" | "inTeam"; girl: GirlData }
    | { kind: "compared"; girl: GirlData; rows: WhyNotRow[]; canLead: boolean };

/** `onSimulating` is called before the league fights, which take a while. */
export async function answerWhyNot(result: RubricResult, name: string, onSimulating: () => void): Promise<WhyNotAnswer> {
    const girl = findGirlByName(result.girls, name);
    if (!girl) return { kind: "unknownName", name };
    if (!result.eligible.has(girl.id_girl)) return { kind: "notWeighed", girl };
    if (result.best.ids.includes(girl.id_girl)) return { kind: "inTeam", girl };

    if (result.opponents) onSimulating();
    const canLead = result.leaders.has(girl.id_girl);
    const rows = await compareOnPositions(result, girl.id_girl, canLead ? 0 : 1);
    return { kind: "compared", girl, rows, canLead };
}

/** The exact name first, then without regard to case and accents. */
function findGirlByName(girls: GirlData[], name: string): GirlData | undefined {
    const simplify = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const wanted = simplify(name);
    return girls.find((girl) => girl.name === name.trim()) ?? girls.find((girl) => simplify(girl.name) === wanted);
}

async function compareOnPositions(
    { best, opponents, scorer }: RubricResult, girlId: number, firstPosition: number,
): Promise<WhyNotRow[]> {
    const rows: WhyNotRow[] = [];
    for (let position = firstPosition; position < best.ids.length; position++) {
        const team = [...best.ids];
        team[position] = girlId;
        rows.push({
            replacedId: best.ids[position],
            breakdown: scorer.compareTeams(best.ids, team),
            points: opponents ? (await scorer.scoreTeam(team)).score - best.score : null,
        });
    }
    return rows;
}

/** The position she fits best: by points where there are any, the first of equals. */
export function findBestRow(rows: WhyNotRow[]): WhyNotRow {
    const rate = ({ points, breakdown }: WhyNotRow) => points ?? breakdown.total;
    return rows.reduce((best, row) => (rate(row) > rate(best) ? row : best), rows[0]);
}
