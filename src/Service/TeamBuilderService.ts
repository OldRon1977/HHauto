// TeamBuilderService.ts -- Builds the candidate teams the team popup ranks.
//
// Public surface:
//   - buildTeamCandidates(allGirls): the candidate teams, leader in position 1
//
// Picker semantics:
//   1. Detect Bless 1 and Bless 2 (BlessingService.detectActiveBlessings).
//   2. For each pool -- girls with Bless 1, girls with Bless 2, the whole
//      eligible pool -- build one clustered candidate per usable trait
//      cluster and one flat candidate; add the theme candidates (the flat
//      pick with three or four girls of one element).
//   3. Score by the caracs_sum of all seven girls.
//   4. First in the list (selectBestCandidate): among the candidates within
//      LEADER_TIEBREAK_MARGIN of the best score, the highest Tier-5 leader
//      skill; then score, then candidate order. The others follow by score.
//   5. If the pool cannot fill 7 slots, emergency fallback (all of them by
//      caracs_sum).

import { BlessingService } from './BlessingService';
import {
    TeamScoringService,
    GirlData,
    ElementType,
    TraitCategory,
} from './TeamScoringService';

type ActiveBlessing = ReturnType<typeof BlessingService.detectActiveBlessings>[number];

const TEAM_SIZE = 7;
const POS_2_TO_7 = 6;
// Two candidate teams within this relative stat-sum margin are treated
// as a near-tie; the higher Tier-5 leader skill (Shield > Stun > Execute
// > Reflect) then decides. Keeps a Shield leader from being traded away
// for a marginal stat gain the sum-only metric cannot otherwise see.
const LEADER_TIEBREAK_MARGIN = 0.02;

// Element pairs that share a Tier-3 category.
const ELEMENT_PAIRS_BY_CATEGORY: Record<TraitCategory, ElementType[]> = {
    eyeColor:  ['darkness', 'fire'],
    hairColor: ['light', 'nature'],
    zodiac:    ['stone', 'psychic'],
    position:  ['water', 'sun'],
};

// Trait hierarchy used in cluster selection (Cluster-Wahl-Regel).
const TRAIT_HIERARCHY: TraitCategory[] = ['eyeColor', 'hairColor', 'zodiac', 'position'];

interface TeamCluster {
    category: TraitCategory;
    value: string;
    elements: ElementType[];
}

interface CandidateTeam {
    team: GirlData[];
    score: number; // caracs_sum across all 7 picks
}

// Element counts that turn on a team "theme". Measured against the live
// game: the per-girl element synergy is linear from the FIRST
// girl, but the theme -- and with it the league domination bonus -- needs
// three girls of one element. Four is the next step worth trying; beyond
// that the stat loss outgrows the synergy in every measured case.
const THEME_SIZES = [3, 4];

// A candidate this far below the best stat sum cannot be rescued by any
// synergy: the largest reachable swing is the fire crit-damage track at
// roughly +9% expected damage, and that already costs far more than 10%.
const CANDIDATE_SCORE_WINDOW = 0.10;

// Upper bound on how many candidates the caller may hand to the game-side
// evaluation -- each one costs an ajax round trip.
const MAX_RANKED_CANDIDATES = 8;

/** Strongest caracs_sum first; on a tie the higher element coefficient. */
function byScore(a: GirlData, b: GirlData): number {
    const delta = TeamScoringService.caracsSum(b) - TeamScoringService.caracsSum(a);
    if (delta !== 0) return delta;
    return TeamScoringService.getElementPowerCoeff(b.element)
         - TeamScoringService.getElementPowerCoeff(a.element);
}

export class TeamBuilderService {

    /**
     * Build the candidate teams, the stat-sum winner first, then by stat sum.
     *
     * TeamSelectionPopup scores each team by its calculated stats. The list
     * therefore carries the alternatives the stat sum alone cannot separate:
     * teams that trade a little caracs_sum for an element stack (see
     * THEME_SIZES), which measurably wins fights the stat-sum pick loses.
     *
     * Candidates further than CANDIDATE_SCORE_WINDOW below the best stat
     * sum are dropped: no synergy can make up that much.
     */
    static buildTeamCandidates(allGirls: GirlData[]): GirlData[][] {
        const eligible = TeamScoringService.filterEligible(allGirls);
        if (eligible.length === 0) return [];

        const candidates = eligible.length < TEAM_SIZE
            ? []
            : TeamBuilderService.collectCandidates(eligible, BlessingService.detectActiveBlessings(allGirls));
        if (candidates.length === 0) return [[...eligible].sort(byScore).slice(0, TEAM_SIZE)];

        const best = TeamBuilderService.selectBestCandidate(candidates);
        const ordered = [best, ...candidates.filter(c => c !== best).sort((a, b) => b.score - a.score)];

        // Same-roster candidates collapse into one -- the game calculates
        // identical stats for them.
        const seen = new Set<string>();
        const picked: GirlData[][] = [];
        for (const c of ordered) {
            if ((best.score - c.score) / (Math.abs(best.score) || 1) > CANDIDATE_SCORE_WINDOW) continue;
            const key = c.team.map(g => g.id_girl).sort((x, y) => x - y).join(',');
            if (seen.has(key)) continue;
            seen.add(key);
            picked.push(c.team);
            if (picked.length >= MAX_RANKED_CANDIDATES) break;
        }
        return picked;
    }

    /**
     * ---- Candidate matrix --------------------------------------
     *
     * For each pool (bless1, bless2, full eligible) we build a SET of
     * candidate teams: one clustered candidate per trait category that
     * forms a >= TEAM_SIZE element-pair group, plus one flat candidate
     * (no cluster constraint). Every candidate is a fully-formed 7-girl
     * team. Spreading the cluster axis into explicit candidates means the
     * builder never has to guess whether to cluster on the blessed axis --
     * it simply tries them all and compares.
     *
     * On top of that come the theme candidates: the flat pick with three
     * or four girls of one element, which no stat-sum-ranked candidate can
     * ever produce (constraining a pool can only lower its stat sum).
     */
    private static collectCandidates(eligible: GirlData[], blessings: ActiveBlessing[]): CandidateTeam[] {
        const pools = [
            ...blessings.slice(0, 2).map(b => eligible.filter(g => TeamBuilderService.matchesBlessing(g, b))),
            eligible,
        ];

        const teams: (GirlData[] | null)[] = [];
        for (const pool of pools) {
            if (pool.length < TEAM_SIZE) continue;
            for (const cluster of TeamBuilderService.enumerateClusters(pool)) {
                teams.push(TeamBuilderService.buildWithCluster(pool, eligible, cluster));
            }
            teams.push(TeamBuilderService.buildFlat(pool, eligible));
        }
        teams.push(...TeamBuilderService.buildThemeCandidates(eligible));

        return teams
            .filter((team): team is GirlData[] => team !== null)
            .map(team => ({ team, score: team.reduce((s, g) => s + TeamScoringService.caracsSum(g), 0) }));
    }

    // ---- Theme candidates ----------------------------------------------

    /**
     * One candidate per (element, size) pair: the flat leader, then `size`
     * girls of that element, then the strongest remaining girls. These are
     * the only candidates that can beat the flat pick in a real fight --
     * every stat-sum-constrained candidate is a subset of the flat pool and
     * therefore scores at most as high, whereas an element stack multiplies
     * the whole stat (hero base included).
     */
    private static buildThemeCandidates(eligible: GirlData[]): GirlData[][] {
        const out: GirlData[][] = [];
        const leader = TeamBuilderService.pickLeader(eligible, null);
        const ranked = eligible.filter(g => g.id_girl !== leader.id_girl).sort(byScore);
        const elements = new Set<ElementType>(eligible.map(g => g.element));

        for (const element of elements) {
            for (const size of THEME_SIZES) {
                const needed = size - (leader.element === element ? 1 : 0);
                const themeGirls = ranked.filter(g => g.element === element).slice(0, needed);
                if (themeGirls.length < needed) continue;

                const used = new Set<number>(themeGirls.map(g => g.id_girl));
                const others = ranked.filter(g => !used.has(g.id_girl)).slice(0, POS_2_TO_7 - needed);
                if (needed + others.length < POS_2_TO_7) continue;

                out.push([leader, ...themeGirls, ...others]);
            }
        }
        return out;
    }

    // ---- Bless classification ------------------------------------------

    /**
     * Does the girl satisfy a single blessing's condition?
     *
     * Match is by (kind, value): the girl's relevant field equals the
     * blessing's value AND her current effective multiplier is greater
     * than 1 (so she is actually blessed by something).
     */
    private static matchesBlessing(girl: GirlData, bless: ActiveBlessing): boolean {
        if (BlessingService.getEffectiveMultiplier(girl) <= 1) return false;
        // Field resolution is shared with BlessingService.detectActiveBlessings
        // via resolveTraitField (single source of truth).
        const value = BlessingService.resolveTraitField(girl, bless.kind);
        return String(value ?? '') === bless.value;
    }

    // ---- One pool + one cluster -> one team ----------------------------

    /**
     * Build a clustered candidate from a pool and a GIVEN cluster.
     *   A. Leader from the FULL eligible pool via Leaderauswahl-Regel
     *      against this cluster (a strong Mythic Shield from outside the
     *      bless pool can lead -- spec rule).
     *   B. Fill positions 2..7 from the pool, cluster-constrained.
     * Returns null if the pool cannot fill 7 slots for this cluster.
     */
    private static buildWithCluster(
        pool: GirlData[],
        eligibleAll: GirlData[],
        cluster: TeamCluster,
    ): GirlData[] | null {
        const leader = TeamBuilderService.pickLeader(eligibleAll, cluster);
        const positions = TeamBuilderService.fillPositions2to7(cluster, pool, leader.id_girl);
        return positions.length < POS_2_TO_7 ? null : [leader, ...positions];
    }

    // ---- Flat candidate (no cluster constraint) ------------------------

    /**
     * Build a flat candidate: a rule-leader plus the strongest remaining
     * TEAM_SIZE-1 girls from `pool`, with NO cluster constraint. This is
     * NOT guaranteed to be the absolute stat-sum maximum of the pool --
     * the leader is chosen by the Leaderauswahl-Regel (Tier-5 / blessed
     * before raw score), so a slightly lower-score leader can be fixed by
     * design. Its purpose is to keep a fully-blessed, no-cluster-constraint
     * team in the comparison so the blessing multiplier is never dropped
     * on filler slots by over-constraining on a cluster.
     *
     * The leader is picked from the FULL eligible pool (spec rule: a strong
     * Mythic Shield can lead even from outside the pool) without a cluster,
     * so blessed-vs-unblessed (key 5) breaks Shield-vs-Shield ties: the
     * strongest blessed Mythic Shield leads when one exists (-> fully
     * blessed team), and the strongest Mythic Shield overall otherwise.
     * Returns null if the pool cannot fill 7 slots.
     */
    private static buildFlat(pool: GirlData[], eligibleAll: GirlData[]): GirlData[] | null {
        const leader = TeamBuilderService.pickLeader(eligibleAll, null);
        const positions = pool
            .filter(g => g.id_girl !== leader.id_girl)
            .sort(byScore)
            .slice(0, POS_2_TO_7);
        return positions.length < POS_2_TO_7 ? null : [leader, ...positions];
    }

    // ---- Cluster enumeration + choice ----------------------------------

    /**
     * Enumerate candidate clusters for a pool: one per trait category whose
     * element-pair holds at least TEAM_SIZE girls, with the largest trait
     * sub-group as the cluster value. This replaces the single hierarchy
     * pick with an explicit set so the builder can try every meaningful
     * cluster axis and compare the resulting teams. Falls back to
     * chooseTeamCluster, so a pool with no >= 7 pair still yields one
     * cluster.
     */
    private static enumerateClusters(pool: GirlData[]): TeamCluster[] {
        const clusters: TeamCluster[] = [];
        for (const category of TRAIT_HIERARCHY) {
            const elements = ELEMENT_PAIRS_BY_CATEGORY[category];
            const subset = pool.filter(g => elements.includes(g.element));
            if (subset.length < TEAM_SIZE) continue;
            const top = TeamBuilderService.largestTraitGroup(subset);
            // The cluster value must itself be fillable: at least one full
            // sub-group is not required (Pos 2-7 falls back across the
            // element pair), but a sub-group below a useful size
            // would key Tier-3 on a near-empty trait. Keep clusters whose
            // dominant trait has more than one carrier; degenerate
            // single-carrier clusters are skipped (the flat candidate and
            // other axes still cover the pool).
            if (!top || top.count < 2) continue;
            clusters.push({ category, value: top.value, elements });
        }
        return clusters.length > 0 ? clusters : [TeamBuilderService.chooseTeamCluster(pool)];
    }

    /**
     * Fallback for a pool without a usable >= 7 pair: walk the trait
     * hierarchy eyes -> hair -> zodiac -> position, first element pair with
     * a trait value wins (largest sub-group = cluster value). When no girl
     * has a trait value, the most frequent element decides, then the higher
     * element coefficient.
     */
    private static chooseTeamCluster(pool: GirlData[]): TeamCluster {
        for (const category of TRAIT_HIERARCHY) {
            const elements = ELEMENT_PAIRS_BY_CATEGORY[category];
            const top = TeamBuilderService.largestTraitGroup(pool.filter(g => elements.includes(g.element)));
            if (top) return { category, value: top.value, elements };
        }

        const elementCounts = new Map<ElementType, number>();
        for (const g of pool) {
            elementCounts.set(g.element, (elementCounts.get(g.element) || 0) + 1);
        }
        const [winner] = [...elementCounts.entries()].sort((a, b) => b[1] - a[1]
            || TeamScoringService.getElementPowerCoeff(b[0]) - TeamScoringService.getElementPowerCoeff(a[0]))[0];
        const category = TeamScoringService.getTier3Category(winner);
        return { category, value: '', elements: ELEMENT_PAIRS_BY_CATEGORY[category] };
    }

    /** The most frequent trait value; on a tie the one that appears first. */
    private static largestTraitGroup(girls: GirlData[]): { value: string; count: number } | null {
        const counts = new Map<string, number>();
        for (const g of girls) {
            const value = TeamScoringService.getTraitValue(g);
            if (value) counts.set(value, (counts.get(value) || 0) + 1);
        }
        let top: { value: string; count: number } | null = null;
        for (const [value, count] of counts) {
            if (!top || count > top.count) top = { value, count };
        }
        return top;
    }

    /**
     * Pick the winning candidate with a TRANSITIVE, order-independent
     * rule (two passes):
     *   1. Find the global maximum stat-sum.
     *   2. Among all candidates within LEADER_TIEBREAK_MARGIN of that
     *      global max, take the one with the highest Tier-5 leader skill
     *      (Shield > Stun > Execute > Reflect); break further ties by
     *      higher score, then by append order (candidate priority).
     *
     * Anchoring the near-tie window on the GLOBAL max (not a drifting
     * running best) guarantees the winner is always within the margin of
     * the strongest team -- the pairwise running-best variant was
     * non-transitive and could drift several margins below the max.
     */
    private static selectBestCandidate(candidates: CandidateTeam[]): CandidateTeam {
        const tier5 = (c: CandidateTeam): number =>
            TeamScoringService.getTier5Skill(c.team[0].element).priority;

        const maxScore = candidates.reduce((m, c) => Math.max(m, c.score), -Infinity);
        const denom = Math.abs(maxScore) || 1;
        const contenders = candidates.filter(
            c => (maxScore - c.score) / denom <= LEADER_TIEBREAK_MARGIN,
        );
        return contenders.reduce((best, c) => {
            const delta = tier5(c) - tier5(best) || c.score - best.score;
            return delta > 0 ? c : best;
        });
    }

    // ---- Pos 2..7 fill -------------------------------------------------

    /**
     * The cluster's trait value first, then the other sub-groups of the
     * element pair by size and by their highest element coefficient; inside
     * a sub-group by score.
     */
    private static fillPositions2to7(cluster: TeamCluster, pool: GirlData[], leaderId: number): GirlData[] {
        const subGroups = new Map<string, GirlData[]>();
        for (const g of pool) {
            if (g.id_girl === leaderId || !cluster.elements.includes(g.element)) continue;
            const key = TeamScoringService.getTraitValue(g) ?? '__notrait__';
            const group = subGroups.get(key);
            if (group) group.push(g);
            else subGroups.set(key, [g]);
        }

        const topCoeff = (girls: GirlData[]): number =>
            Math.max(...girls.map(g => TeamScoringService.getElementPowerCoeff(g.element)));
        return [...subGroups.entries()]
            .sort(([keyA, a], [keyB, b]) => {
                if (keyA === cluster.value) return -1;
                if (keyB === cluster.value) return 1;
                return b.length - a.length || topCoeff(b) - topCoeff(a);
            })
            .flatMap(([, group]) => group.sort(byScore))
            .slice(0, POS_2_TO_7);
    }

    // ---- Leader pick ---------------------------------------------------

    /**
     * Leaderauswahl-Regel: 7 sort keys, top-down.
     *
     *   1. Mythic before Legendary
     *   2. Tier-5: Shield > Stun > Execute > Reflect
     *   3. Element-pair match to the team cluster
     *   4. Trait-value match to the team cluster
     *   5. Blessed before unblessed
     *   6. caracs_sum descending
     *   7. Element-Coeff higher first
     *
     * Keys 3 and 4 are skipped without a cluster. Player class plays no role
     * in the leader tiebreaker. `candidates` must not be empty.
     */
    private static pickLeader(candidates: GirlData[], cluster: TeamCluster | null): GirlData {
        const isMythic = (g: GirlData): number => Number(g.rarity === 'mythic');
        const tier5 = (g: GirlData): number => TeamScoringService.getTier5Skill(g.element).priority;
        const isInPair = (g: GirlData): number => Number(!!cluster?.elements.includes(g.element));
        const hasTrait = (g: GirlData): number => Number(!!cluster
            && TeamScoringService.getTier3Category(g.element) === cluster.category
            && TeamScoringService.getTraitValue(g) === cluster.value);
        const isBlessed = (g: GirlData): number => Number(BlessingService.getEffectiveMultiplier(g) > 1);

        return [...candidates].sort((a, b) =>
            isMythic(b) - isMythic(a)
            || tier5(b) - tier5(a)
            || isInPair(b) - isInPair(a)
            || hasTrait(b) - hasTrait(a)
            || isBlessed(b) - isBlessed(a)
            || byScore(a, b))[0];
    }
}
