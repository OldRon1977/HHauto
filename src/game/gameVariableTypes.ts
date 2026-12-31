// gameVariableTypes.ts
//
// The types of the game variables: what every game has a value for, and what
// only the entry of a known game holds. A file of its own, because
// HHEnvVariables.ts imports the variants and both need these types.
//
// Used by: HHEnvVariables.ts, ConfigHelper.ts, variants/, features/troll

/** The girls of one troll by reward tier; a tier without girls is [0]. */
export type GirlTiers = (string | number)[][];

/** The variables that hold the kinds of reward to choose from. */
export type RewardsListName = "possibleRewardsList" | "sultryMysteriesRewardsList";

/** The variables with a global value, which a variant may override. */
export interface GameVariables {
    [pageId: `pagesID${string}`]: string;
    [pageUrl: `pagesURL${string}`]: string;
    [flag: `isEnabled${string}`]: boolean;
    [level: `LEVEL_MIN_${string}`]: number;
    /** Null for a booster whose item id is not listed. */
    [boosterId: `boosterId_${string}`]: number | null;
    pagesKnownList: string[];
    girlToolTipData: string;
    dailyRewardNotifRequest: string;
    selectorFilterNotDisplayNone: string;
    selectorClaimAllRewards: string;
    HaremMaxSizeExpirationSecs: number;
    HaremMinSizeExpirationSecs: number;
    HaremSizeGate: number;
    HaremSizeGateExpirationSecs: number;
    LeagueListExpirationSecs: number;
    minSecsBeforeGoHomeAfterActions: number;
    dailyRewardMaxRemainingTime: number;
    maxCollectionDelay: number;
    STOCHASTIC_SIM_RUNS: number;
    PoVPoGTimestampAttributeName: string;
    CHAMP_TICKET_PRICE: number;
    possibleRewardsList: Record<string, string>;
    sultryMysteriesRewardsList: Record<string, string>;
    trollzList: string[];
    sideTrollzList: Record<number, string>;
    trollIdMapping: Record<number, number>;
    sideTrollIdMapping: Record<number, number>;
    sideAdventureWorlds: number[][];
    trollGirlsID: GirlTiers[];
    sideTrollGirlsID: Record<number, GirlTiers>;
    leaguesList: string[];
    spreadsheet: string;
}

/** The variables without a global value: null on a host that is no known game. */
export interface SiteVariables {
    gameID: string;
    HHGameName: string;
    baseImgPath: string;
}

/** What the script knows of a game by its host name. */
export interface KnownEnvironnement {
    name: string;
    id: string;
    baseImgPath?: string;
}
