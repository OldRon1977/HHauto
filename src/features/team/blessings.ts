// blessings.ts -- what the blessings of the week do to the girls, read from the
// blessing fields on each girl.
//
// Used by: blessingForecast.ts, teamCandidates.ts,
// baseStats.ts, rubricPool.ts
//

/**
 * Which battle mode a blessing lookup is for. The game maintains two
 * parallel blessing sets per girl (measured on the running game):
 *   - 'league'    -> blessing_bonuses.pvp_v3: the two weekly league
 *                    blessings only. Mirrored by the game flag
 *                    can_be_blessed (GirlData: can_be_blessed_league).
 *   - 'labyrinth' -> blessing_bonuses.pvp_v4: the league blessings PLUS
 *                    the weekly Role blessing, which applies only in the
 *                    Love Labyrinth. Mirrored by can_be_blessed_pvp4
 *                    (GirlData: can_be_blessed_labyrinth).
 * There is deliberately NO fallback from one set to the other: a girl
 * carrying only the Role blessing is unblessed for league purposes.
 */
export type BlessingContext = 'league' | 'labyrinth';

export type TraitKind = 'eyeColor' | 'hairColor' | 'zodiac' | 'position' | 'element' | 'rarity';

export interface ActiveBlessing {
    kind: TraitKind;
    value: string;
    percent: number;
    pool_size: number;
}

/** The blessing fields of a raw API girl or of GirlData. */
interface GirlWithBonuses {
    blessing_bonuses?: unknown;
    blessingBonuses?: unknown;
}

/** The fields a blessing can target and the game's blessed flags, in both spellings. */
export interface TraitGirl extends GirlWithBonuses {
    eye_color1?: string;
    eye_color2?: string;
    eyeColor?: string;
    eyeColor2?: string;
    hair_color1?: string;
    hair_color2?: string;
    hairColor?: string;
    hairColor2?: string;
    zodiac?: string;
    position_img?: string;
    position?: string;
    element?: string;
    rarity?: string;
    can_be_blessed?: unknown;
    can_be_blessed_pvp4?: unknown;
    can_be_blessed_league?: unknown;
    can_be_blessed_labyrinth?: unknown;
}

/**
 * Context-specific percent list (carac1) from the girl's
 * blessing_bonuses. 'league' reads pvp_v3, 'labyrinth' reads pvp_v4;
 * never falls back across contexts (see BlessingContext). Accepts
 * raw API girls (blessing_bonuses) and GirlData (blessingBonuses).
 */
function getContextPercentList(girl: GirlWithBonuses, context: BlessingContext): number[] {
    const bb = girl.blessing_bonuses ?? girl.blessingBonuses;
    if (!bb || typeof bb !== 'object' || Array.isArray(bb)) return [];
    const sets = bb as { pvp_v3?: { carac1?: unknown }; pvp_v4?: { carac1?: unknown } };
    const v = context === 'labyrinth' ? sets.pvp_v4 : sets.pvp_v3;
    if (!v || typeof v !== 'object') return [];
    const pcs = v.carac1;
    if (!Array.isArray(pcs)) return [];
    return pcs.map((p: unknown) => Number(p)).filter((n: number) => Number.isFinite(n) && n > 0);
}

/**
 * Authoritative per-girl blessing multiplier from the game's
 * blessing_bonuses field. This is the single source of truth for
 * 'is this girl currently blessed in this context and by how much'.
 *
 * Each set is shaped { caracN: number[] }; the list contains one
 * entry per active blessing affecting the girl, applied
 * multiplicatively. Examples (league):
 *   pvp_v3.carac1 = []         -> no blessing -> multiplier 1.0
 *   pvp_v3.carac1 = [25]       -> +25%        -> multiplier 1.25
 *   pvp_v3.carac1 = [40, 25]   -> +40% AND +25% -> multiplier 1.75
 *
 * The girl's caracs sub-object already contains the multiplied stat,
 * so the team builder does not need to multiply again. This helper
 * is for diagnostics: 'is girl X blessed?' and 'how much'.
 */
export function calculateBlessingMultiplier(girl: GirlWithBonuses, context: BlessingContext = 'league'): number {
    let mult = 1;
    for (const n of getContextPercentList(girl, context)) {
        mult *= 1 + n / 100;
    }
    return mult;
}

/**
 * A girl's values for a blessing trait kind, accepting both
 * raw API girls (snake_case: eye_color1, hair_color1, position_img)
 * and GirlData (camelCase: eyeColor, hairColor, position). Two for a
 * girl with two colours: a colour blessing counts either of them
 * (measured, see the header of blessingForecast.ts).
 * position is normalised (the '.png' suffix is stripped).
 */
function readTraitValues(g: TraitGirl, kind: TraitKind): string[] {
    const read = (): unknown[] => {
        switch (kind) {
            case 'eyeColor':  return [g.eye_color1 ?? g.eyeColor, g.eye_color2 ?? g.eyeColor2];
            case 'hairColor': return [g.hair_color1 ?? g.hairColor, g.hair_color2 ?? g.hairColor2];
            case 'zodiac':    return [g.zodiac];
            case 'position':  return [String(g.position_img ?? g.position ?? '').replace(/\.png$/i, '')];
            case 'element':   return [g.element];
            case 'rarity':    return [g.rarity];
        }
    };
    return [...new Set(read().map(value => String(value ?? '')))].filter(value => value !== '');
}

/**
 * Does the girl have what the blessing asks for? Shared by
 * detectActiveBlessings and the team builder's blessing matcher.
 */
export function hasBlessedTrait(girl: TraitGirl, { kind, value }: Pick<ActiveBlessing, 'kind' | 'value'>): boolean {
    return readTraitValues(girl, kind).includes(value);
}

/**
 * Detect active blessings DIRECTLY from the girls in the pool, without
 * relying on String-Parsing of the API description (which is locale-
 * dependent: 'eye color' / 'couleur des yeux' / 'augenfarbe' ...).
 *
 * The game's blessing_bonuses field on each girl is the authoritative
 * source. The `context` picks the blessing set (league -> pvp_v3,
 * labyrinth -> pvp_v4 incl. the weekly Role blessing; see
 * BlessingContext). By cross-referencing the blessed girls with their
 * fields (element, rarity, eye and hair colours, zodiac,
 * position_img), we identify what each blessing targets WITHOUT
 * reading any localized description.
 *
 * Returns an array of detected blessings sorted by priority:
 *   1. blessings with the highest bonus percent (e.g. 40% > 25%)
 *   2. blessings with the largest blessed pool
 *
 * The percent comes from the context's carac1 list on a representative
 * blessed girl. When two blessings stack on the same girl, that girl's
 * carac1 list has multiple entries; we extract individual percents per
 * field (element/rarity/trait) by finding the field whose value is
 * uniformly shared by girls carrying a particular percent.
 */
export function detectActiveBlessings(girls: Array<TraitGirl>, context: BlessingContext = 'league'): ActiveBlessing[] {
    // Read fields tolerantly: callers pass either raw API girls
    // (snake_case: eye_color1, hair_color1, position_img,
    // blessing_bonuses, can_be_blessed) or GirlData objects (camelCase:
    // eyeColor, hairColor, position, blessingBonuses). For 'blessed'
    // status: prefer the context's explicit game flag (league:
    // can_be_blessed, labyrinth: can_be_blessed_pvp4 -- mapped to
    // can_be_blessed_league / can_be_blessed_labyrinth in GirlData).
    // The flag is authoritative in both directions: a girl carrying
    // only the labyrinth Role blessing has can_be_blessed === false
    // and must NOT count as league-blessed. Only when the flag is
    // absent is blessed-ness derived from the context's percent list.
    const flagOf = (g: TraitGirl): boolean | undefined => {
        const flag = context === 'labyrinth'
            ? (g.can_be_blessed_labyrinth ?? g.can_be_blessed_pvp4)
            : (g.can_be_blessed_league ?? g.can_be_blessed);
        return typeof flag === 'boolean' ? flag : undefined;
    };
    const isBlessed = (g: TraitGirl): boolean => {
        const flag = flagOf(g);
        if (flag !== undefined) return flag;
        return getContextPercentList(g, context).length > 0;
    };

    const blessed = girls.filter(g => isBlessed(g)
        && getContextPercentList(g, context).length > 0);
    if (blessed.length === 0) return [];

    // Collect distinct percents seen across the blessed pool.
    const percents = new Set<number>();
    for (const g of blessed) {
        for (const n of getContextPercentList(g, context)) {
            percents.add(n);
        }
    }

    const candidates: ActiveBlessing[] = [];

    const kinds: TraitKind[] = ['eyeColor', 'hairColor', 'zodiac', 'position', 'element', 'rarity'];

    // For every (percent, kind), find the field+value that uniquely
    // identifies girls receiving that blessing percent. We need both:
    //   1. high dominance INSIDE the blessed pool (>= 80%)
    //   2. specificity: girls outside the blessed pool with that same
    //      value must not also receive the blessing -- otherwise we
    //      pick up correlations (e.g. "all 40%-blessed girls happen
    //      to be legendary" doesn't mean rarity=legendary IS the
    //      blessing condition).
    // One (kind, value) per percent that explains the girls in `carrying`.
    const findIn = (carrying: typeof blessed, percent: number): ActiveBlessing[] => {
        const found: ActiveBlessing[] = [];
        for (const kind of kinds) {
            const valueCounts = new Map<string, number>();
            for (const g of carrying) {
                for (const value of readTraitValues(g, kind)) {
                    valueCounts.set(value, (valueCounts.get(value) || 0) + 1);
                }
            }
            if (valueCounts.size === 0) continue;
            const sorted = [...valueCounts.entries()].sort((a, b) => b[1] - a[1]);
            const [topVal, topCount] = sorted[0];
            const second = sorted.length > 1 ? sorted[1][1] : 0;
            const ratio = topCount / carrying.length;
            const lead = second === 0 ? Infinity : topCount / second;
            // Dominance check.
            if (ratio < 0.8 && lead < 3) continue;

            // Specificity check.
            const samevalAll = girls.filter(g => hasBlessedTrait(g, { kind, value: topVal }));
            const samevalBlessed = samevalAll.filter(g => isBlessed(g));
            const specificity = samevalAll.length === 0 ? 0 : samevalBlessed.length / samevalAll.length;
            if (specificity < 0.8) continue;

            found.push({ kind, value: topVal, percent, pool_size: samevalAll.length });
        }
        return found;
    };

    for (const percent of percents) {
        const carrying = blessed.filter(g =>
            getContextPercentList(g, context).includes(percent));
        if (carrying.length === 0) continue;
        const found = findIn(carrying, percent);
        candidates.push(...found);

        // Both league blessings can carry the same percent (measured: Blond
        // +25 % and Scorpio +25 % in one week). The girls of both then sit
        // in one `carrying` group, and only the larger blessing passes the
        // dominance check. The girls the found blessings do not explain --
        // the percent appears more often in her list than found blessings
        // match her -- form the rest, and the rest is searched again.
        if (found.length === 0) continue;
        const rest = carrying.filter(g => {
            const times = getContextPercentList(g, context).filter(n => n === percent).length;
            const explained = found.filter(c => hasBlessedTrait(g, c)).length;
            return times > explained;
        });
        if (rest.length === 0) continue;
        const known = new Set(found.map(c => c.kind + '=' + c.value));
        candidates.push(...findIn(rest, percent).filter(c => !known.has(c.kind + '=' + c.value)));
    }

    // De-duplicate: a single (kind, value) might appear with two different
    // percents from stacked blessings; keep the highest percent.
    const dedup = new Map<string, ActiveBlessing>();
    for (const c of candidates) {
        const key = c.kind + '=' + c.value;
        const cur = dedup.get(key);
        if (!cur || c.percent > cur.percent) dedup.set(key, c);
    }

    // Sort by priority:
    //   1. higher bonus percent first
    //   2. larger pool size
    //   3. trait-kind tiebreaker (eyes > hair > zodiac > position).
    //      Element/rarity rank below the trait kinds.
    const kindPriority: Record<TraitKind, number> = {
        eyeColor: 5,
        hairColor: 4,
        zodiac: 3,
        position: 2,
        element: 1,
        rarity: 0,
    };
    return [...dedup.values()].sort((a, b) => {
        if (b.percent !== a.percent) return b.percent - a.percent;
        if (b.pool_size !== a.pool_size) return b.pool_size - a.pool_size;
        const pa = kindPriority[a.kind] ?? 0;
        const pb = kindPriority[b.kind] ?? 0;
        return pb - pa;
    });
}
