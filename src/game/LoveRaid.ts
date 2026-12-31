// LoveRaid.ts -- a love raid the way the script stores it: the girl, where she
// is fought for, the times, and what is left to win.

export interface LoveRaid {
    id_girl: number;
    /** Only for a raid at a troll. */
    trollId?: number;
    /** Only for a raid at a champion. */
    championId?: number;
    raid_module_type: string; //  "champion", "season", "troll"
    start_datetime: string;
    end_datetime: string;
    event_name: string;
    girl_shards: number;
    seconds_until_event_start: number;
    seconds_until_event_end: number;
    event_duration_seconds: number;
    girl_to_win: boolean;
    /** This and the next one only for a raid that offers a skin. */
    skin_to_win?: boolean;
    /** Owned. */
    girl_skin_shards?: number;
    shards_left: number;
    isMythic: boolean;
    /** Number of star slots of the girl, 6 only on mythics. */
    girlGrade: number;
    /** Awakenings completed by the girl, 0 when not owned. The raid page has no level. */
    girlAwakenings?: number;
}

export type TrollRaid = LoveRaid & { trollId: number };
