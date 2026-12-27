// Model for a player in the BDSM (battle simulation) system.
// Holds combat stats (HP, attack, defense, crit, shields, stun, reflect, etc.)
// used by the battle simulator to predict fight outcomes.

//@ts-check

/** The four synergy multipliers the fight uses. */
export interface FightBonuses {
    critDamage: number;
    critChance: number;
    defReduce: number;
    healOnHit: number;
}

/** Damage and defense bonus per turn. */
export interface Tier4Skill {
    dmg: number;
    def: number;
}

/** The leader skill: which one and how strong. */
export interface Tier5Skill {
    id: number;
    value: number;
}

export class BDSMPlayer {
    hp: number;
    atk: number;
    adv_def: number;
    critchance: number;
    bonuses: FightBonuses;
    tier4: Tier4Skill;
    tier5: Tier5Skill;
    playerShield: number;
    opponentShield: number;
    stunned: number;
    reflect: number;
    critMultiplier: number;
    name:string = '';

    constructor(hp: number, atk: number, adv_def: number, critchance: number, bonuses: FightBonuses, tier4: Tier4Skill, tier5: Tier5Skill, name=''){
        this.hp = hp;
        this.atk = atk;
        this.adv_def = adv_def;
        this.critchance = critchance;
        this.bonuses = bonuses;
        this.tier4 = tier4;
        this.tier5 = tier5;
        this.name = name;
    }
}
