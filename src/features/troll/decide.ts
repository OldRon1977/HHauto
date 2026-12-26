// decide.ts -- whether to fight now. The rules are in README.md.

/** A girl the player wants, whatever the switch for troll battles says. */
export interface WantedGirl {
    mayUseKeptEnergy: boolean;
    canBuyFights: boolean;
    /** Whether missing energy for her is waited for. */
    isWaitedFor: boolean;
}

export interface FightConditions {
    energy: number;
    /** The energy to keep. */
    threshold: number;
    /** The energy at which a run begins, 0 for no runs. */
    runThreshold: number;
    isRunOngoing: boolean;
    /** The energy a fight was missing. */
    missingEnergy: number;
    isBattleOn: boolean;
    isQuestBattleWanted: boolean;
    /** Energy still to be spent before the script rests. */
    plannedSpending: number;
    girls: WantedGirl[];
}

export function isFightDue(conditions: FightConditions): boolean {
    const { energy } = conditions;
    const isEnergySpare = isAboveKeptEnergy(conditions);
    return isBattleDue(conditions, isEnergySpare)
        || conditions.girls.some((girl) => girl.canBuyFights || (girl.mayUseKeptEnergy ? energy > 0 : isEnergySpare));
}

/** Whether there would be a fight if there was energy. */
export function isOnlyEnergyMissing(conditions: FightConditions): boolean {
    return conditions.energy === 0
        && !isFightDue(conditions)
        && (conditions.isBattleOn || conditions.girls.some((girl) => girl.isWaitedFor));
}

/** A run begins at the run threshold itself, but goes on only above the threshold. */
function isAboveKeptEnergy({ energy, threshold, runThreshold, isRunOngoing }: FightConditions): boolean {
    return energy > threshold && (isRunOngoing || energy >= runThreshold);
}

function isBattleDue(conditions: FightConditions, isEnergySpare: boolean): boolean {
    const { energy } = conditions;
    if (!conditions.isBattleOn || energy <= 0) return false;
    if (conditions.plannedSpending > 0) return true;
    return energy >= conditions.missingEnergy && (isEnergySpare || conditions.isQuestBattleWanted);
}
