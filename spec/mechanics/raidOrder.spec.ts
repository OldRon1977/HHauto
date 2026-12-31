import type { LoveRaid } from "../../src/game/LoveRaid";
import { sortRaids } from "../../src/mechanics/loveRaids";

// The order of the "ordered" raid choice and of the raid list: the first raid
// of the sorted list is the one fought first.

function raid(overrides: Partial<LoveRaid>): LoveRaid {
    return {
        id_girl: 1,
        raid_module_type: "troll",
        start_datetime: "2025-06-14 12:00:00",
        end_datetime: "2025-06-16 12:00:00",
        event_name: "Girl 3★",
        girl_shards: 40,
        seconds_until_event_start: -500,
        seconds_until_event_end: 1000,
        event_duration_seconds: 1500,
        girl_to_win: true,
        shards_left: 60,
        isMythic: false,
        girlGrade: 3,
        girlAwakenings: 0,
        ...overrides,
    };
}

describe("sortRaids", () => {
    const ids = (raids: LoveRaid[]) => raids.map((candidate) => candidate.id_girl);

    it("puts the raid that ends soonest first", () => {
        const raids = [raid({ id_girl: 1, seconds_until_event_end: 900 }), raid({ id_girl: 2, seconds_until_event_end: 100 })];
        expect(ids(sortRaids(raids, "endsSoonest"))).toEqual([2, 1]);
    });

    it("puts the girl with the fewest shards left first", () => {
        const raids = [raid({ id_girl: 1, girl_shards: 20 }), raid({ id_girl: 2, girl_shards: 90 })];
        expect(ids(sortRaids(raids, "fewestShards"))).toEqual([2, 1]);
    });

    it("puts the girl with the most stars first", () => {
        const raids = [raid({ id_girl: 1, girlGrade: 3 }), raid({ id_girl: 2, girlGrade: 5 }), raid({ id_girl: 3, girlGrade: 1 })];
        expect(ids(sortRaids(raids, "mostStars"))).toEqual([2, 1, 3]);
    });

    it("puts the girl with the most awakenings first, and counts a missing one as none", () => {
        const raids = [raid({ id_girl: 1, girlAwakenings: 2 }), raid({ id_girl: 2, girlAwakenings: undefined }), raid({ id_girl: 3, girlAwakenings: 4 })];
        expect(ids(sortRaids(raids, "mostAwakenings"))).toEqual([3, 1, 2]);
    });

    it("returns a copy and keeps the page order of the stored list", () => {
        const raids = [raid({ id_girl: 1, seconds_until_event_end: 900 }), raid({ id_girl: 2, seconds_until_event_end: 100 })];
        sortRaids(raids, "endsSoonest");
        expect(ids(raids)).toEqual([1, 2]);
    });
});
