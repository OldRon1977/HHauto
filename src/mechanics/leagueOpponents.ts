// leagueOpponents.ts
//
// The league opponents, kept for the edit-team page.
//
// The team selection against the open opponents runs on the edit-team page,
// and `opponents_list` exists only on the league page. Every visit to the
// league page therefore writes a snapshot: per opponent the four numbers the
// simulator reads, the team theme, synergies and skill tiers -- and how many
// of the three fights are still open. Nothing that names a player is kept.
//
// The snapshot ages with every fight fought after it; the popup shows its
// age, and a new league visit replaces it.
//
// Declares the stored snapshot.
// Used by: AutoLoopPageHandlers.ts (writes it), features/team/calculateRubric.ts
// (reads it), features/team/leagueScore.ts (weighs the opponents)
import { nowMs } from "../core/clock";
import { defineState } from "../core/state/defineState";
import { isRecord, jsonType, nullableType } from "../core/state/stateTypes";
import { HeroHelper } from "../game/HeroHelper";
import { getHHVars } from "../game/gameVars";

/** A league opponent can be fought this many times per league week. */
export const FIGHTS_PER_OPPONENT = 3;

/** Skill tiers as the game sends them, reduced to the points used. */
export type SkillTiers = Record<string, { skill_points_used?: number } | undefined>;

/** One side of a league fight in the shape createBattlePlayers reads. */
export interface FighterData {
    damage: number;
    defense: number;
    remaining_ego: number;
    chance: number;
    nickname?: string;
    team: {
        theme_elements: { type: string }[];
        synergies: { element: { type: string }; bonus_multiplier: number }[];
        girls: { skill_tiers_info: SkillTiers; girl: { element_data: { type: string } } }[];
    };
}

/** What the simulator needs from one opponent, nothing more. */
export interface SnapshotOpponent {
    openFights: number;
    player: FighterData;
}

export interface OpponentSnapshot {
    /** When the league page was read (ms). */
    timestamp: number;
    /** When the league the snapshot belongs to ends (ms), 0 when unknown. */
    leagueEndsAt: number;
    opponents: SnapshotOpponent[];
}

/** The parts of an opponents_list entry the snapshot reads. */
interface ListEntry {
    match_history?: Record<string, unknown[]>;
    player?: {
        id_fighter?: number | string;
        damage?: unknown; defense?: unknown; remaining_ego?: unknown; chance?: unknown;
        team?: {
            theme_elements?: { type?: unknown }[];
            synergies?: { element?: { type?: unknown }; bonus_multiplier?: unknown }[];
            girls?: { skill_tiers_info?: SkillTiers; element?: unknown; girl?: { element_data?: { type?: unknown } } }[];
        };
    };
}

// The simulator reads the synergy of these four elements only
// (readFightBonuses); the other four are already inside the stats.
const SIMULATED_SYNERGIES = ["fire", "stone", "sun", "water"];

// 4 = damage passive, 5 = leader skill; the simulator reads no other tier.
const SIMULATED_TIERS = ["4", "5"];

// A league runs one week; without a known end, a snapshot older than that
// describes another league.
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const opponentSnapshot = defineState({
    key: "Temp_leagueOpponentSnapshot",
    kind: "cache",
    // The opponents are not checked one by one.
    type: nullableType(jsonType((value): value is OpponentSnapshot =>
        isRecord(value) && Array.isArray(value.opponents) && typeof value.timestamp === "number")),
    default: null,
    // Written on the league page, read on the edit-team page -- two separate
    // visits, possibly in two tabs.
    storage: "localStorage",
});

/**
 * Open fights against one opponent: the `null` entries of the match_history
 * record. Not the number the fight loop uses: that one is 1 for every opponent
 * while autoLeaguesForceOneFight is on -- right for the loop, wrong for a count.
 */
export function countOpenFights(history: unknown[] | undefined): number {
    if (!Array.isArray(history)) return 0;
    const open = history.filter((fight) => fight === null || fight === undefined).length;
    return Math.min(FIGHTS_PER_OPPONENT, open);
}

function reduceSkillTiers(info: SkillTiers | undefined): SkillTiers {
    const reduced: SkillTiers = {};
    for (const tier of SIMULATED_TIERS) {
        const skill = info?.[tier];
        if (skill) reduced[tier] = { skill_points_used: Number(skill.skill_points_used) || 0 };
    }
    return reduced;
}

function reduceOpponent(entry: ListEntry | null): SnapshotOpponent | null {
    const player = entry?.player;
    if (!player?.team) return null;
    const team = player.team;
    return {
        openFights: countOpenFights(entry?.match_history?.[String(player.id_fighter)]),
        player: {
            damage: Number(player.damage) || 0,
            defense: Number(player.defense) || 0,
            remaining_ego: Number(player.remaining_ego) || 0,
            chance: Number(player.chance) || 0,
            team: {
                theme_elements: (team.theme_elements || []).map((element) => ({ type: String(element?.type ?? "") })),
                synergies: (team.synergies || [])
                    .filter((synergy) => SIMULATED_SYNERGIES.includes(String(synergy?.element?.type)))
                    .map((synergy) => ({
                        element: { type: String(synergy.element?.type) },
                        bonus_multiplier: Number(synergy.bonus_multiplier) || 0,
                    })),
                girls: (team.girls || []).map((girl) => ({
                    skill_tiers_info: reduceSkillTiers(girl?.skill_tiers_info),
                    girl: { element_data: { type: String(girl?.girl?.element_data?.type ?? girl?.element ?? "") } },
                })),
            },
        },
    };
}

/**
 * League page: stores the opponents of opponents_list. The time to the end of
 * the league comes from the caller, -1 when unknown. False when the list is
 * not on the page (yet); the stored snapshot then stays.
 */
export function captureOpponentSnapshot(leagueEndsInSec: number): boolean {
    const list: (ListEntry | null)[] | null = getHHVars("opponents_list", false);
    if (!Array.isArray(list)) return false;
    const heroId = Number(HeroHelper.getPlayerId());
    const opponents = list
        .filter((entry) => Number(entry?.player?.id_fighter) !== heroId)
        .map(reduceOpponent)
        .filter((opponent) => opponent !== null);
    if (opponents.length === 0) return false;
    const now = nowMs();
    opponentSnapshot.write({
        timestamp: now,
        leagueEndsAt: leagueEndsInSec > 0 ? now + leagueEndsInSec * 1000 : 0,
        opponents,
    });
    return true;
}

/** The stored snapshot, or null when there is none or it is from another league. */
export function readOpponentSnapshot(): OpponentSnapshot | null {
    const snapshot = opponentSnapshot.read();
    if (!snapshot) return null;
    const now = nowMs();
    if (snapshot.leagueEndsAt > 0 && now > snapshot.leagueEndsAt) return null;
    if (now - snapshot.timestamp > MAX_AGE_MS) return null;
    return snapshot;
}
