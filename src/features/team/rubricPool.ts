// rubricPool.ts -- the girls one rubric evaluates.
//
// Every girl is scored without the gear and the skills she holds today, as
// Unequip & Unskill would leave her (baseStats.ts, calculated -- nothing is
// reset), and then with what Stuff Team gives her (skillModel.ts). Read from
// the game's caracs instead, the team that holds the gear and the skills wins
// every calculation again -- measured, it returned the equipped team.

import { requestGirlBlessingsInTime } from "../../game/girlBlessings";
import { readGameTables } from "../../game/pageData";
import { readAvailableGirls } from "../../game/teamPage";
import { girlsNeedingDefinition, withoutGearAndSkills, type Definition } from "./baseStats";
import { projectGirl, upcomingLeagueConditions, type ForecastCondition, type RawGirl } from "./blessingForecast";
import { calculateBlessingMultiplier } from "./blessings";
import { loadDefinitions } from "./definitions";
import { filterEligible } from "./girlRating";
import { chooseHorizon, type OnRubricProgress, type Rubric } from "./rubric";
import { withTier2 } from "./skillModel";
import { toGirlData, type GirlData } from "./teamGirl";

const BLESSINGS_TIMEOUT_MS = 15_000;

/** The league blessings of the coming week. */
export interface Forecast {
    conditions: ForecastCondition[];
    /** Condition texts that match no trait. */
    unresolved: string[];
    /** 0 when the game does not say. */
    startsInSec: number;
}

export interface RubricPool {
    /** Without gear and skills, with the rubric's level, grades and blessings. */
    base: GirlData[];
    /** The same girls with the Tier-2 stats Stuff Team gives them. */
    evaluated: GirlData[];
    /** Only for a rubric of the coming week. */
    forecast: Forecast | null;
}

/** Read once per page load; definitions never change. */
let pageDefinitions: Map<number, Definition> | null = null;

export function readRawGirls(): RawGirl[] {
    return (readAvailableGirls() ?? []) as RawGirl[];
}

/** Null when the rubric needs the coming blessings and they cannot be read. */
export async function readRubricPool(rubric: Rubric, onProgress: OnRubricProgress): Promise<RubricPool | null> {
    const definitions = await readPageDefinitions(onProgress);
    const horizon = chooseHorizon(rubric);
    let raw = readRawGirls().map((girl) => withoutGearAndSkills(girl, definitions.get(Number(girl.id_girl)), horizon));
    let forecast: Forecast | null = null;
    if (rubric.week === "next") {
        forecast = await readForecast();
        if (!forecast) return null;
        const { conditions } = forecast;
        raw = raw.map((girl) => projectGirl(girl, conditions));
    }
    const base = raw.map(toGirlData);
    const evaluated = base.map((girl) => withTier2(girl, horizon, calculateBlessingMultiplier(girl, "league")));
    return { base, evaluated, forecast };
}

/** Only for the eligible girls, the others never enter a team. */
async function readPageDefinitions(onProgress: OnRubricProgress): Promise<Map<number, Definition>> {
    if (!pageDefinitions) {
        const raw = readRawGirls();
        const eligible = new Set(filterEligible(raw.map(toGirlData)).map((girl) => girl.id_girl));
        const needed = girlsNeedingDefinition(raw.filter((girl) => eligible.has(Number(girl.id_girl))));
        pageDefinitions = await loadDefinitions(needed, (page) => { onProgress({ step: "readingHarem", page }); });
    }
    return pageDefinitions;
}

async function readForecast(): Promise<Forecast | null> {
    const response = await requestGirlBlessingsInTime(BLESSINGS_TIMEOUT_MS);
    if (!response?.success) return null;
    return {
        ...upcomingLeagueConditions(response, readGameTables() ?? {}),
        startsInSec: Number(response.upcoming?.[0]?.starts_in) || 0,
    };
}
