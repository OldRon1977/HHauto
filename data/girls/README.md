# Girl catalogue

Every girl of a game as the game describes her, one per line, sorted by
`id_girl`.

| File | Game |
| --- | --- |
| `hh.json` | HentaiHeroes |
| `ph.json` | Pornstar Harem |
| `ch.json` | Comix Harem |
| `gpsh.json` | Gay Pornstar Harem |
| `tpsh.json` | Trans Pornstar Harem |

Source: the harem's `get_girls_list` call without an ownership filter, so a
list says nothing about any account. `total_pages` in its answer is the index
of the last page, not the number of pages.

Only the listed fields are allowed, `npm run check:player-data` refuses any
other: id, name, rarity, class, element, `nb_grades`, base stats `carac1..3`,
`carac1_750..carac3_750`, eye and hair colors, zodiac (English names),
`figure` (the pose), `id_role`. Whatever belongs to an account (owned, shards,
level, grade, gear, affection) and the weekly blessings stay out.

## The values at level 750

`caracN_750` is the girl at level 750 with every grade, without gear, skills
and blessing:

    caracN x 750 x (1 + 0.3 x nb_grades) / 10

Measured: 689 girls at level 750 without gear and Tier-2 points match the
formula (with their own grade) to 0.005, on HentaiHeroes (288), Pornstar Harem
(212) and Comix Harem (189), every rarity, with and without a blessing. No
girl at level 750 was available on the Gay and Trans Pornstar Harem; there the
formula was measured up to level 250. A blessing multiplies the value by
(1 + percent/100), one factor per blessing.

Used by tests through `spec/testHelpers/GirlCatalogue.ts`. The delivered
script does not contain these files.
