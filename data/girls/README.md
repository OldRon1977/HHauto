# Girl catalogue

Every girl of the game as the game describes her, one per line, sorted by
`id_girl`. `hh.json` is HentaiHeroes. Source: the harem's `get_girls_list`
call without an ownership filter, so the list says nothing about any account.

Only these fields are allowed, `npm run check:player-data` refuses any other:
id, name, rarity, class, element, `nb_grades`, base stats `carac1..3`, eye and
hair colors, zodiac, `figure` (the pose), `id_role`.

The base stats do not depend on a level: girls at level 350 and at level 1
show the same sums per rarity. Whatever belongs to an account (owned, shards,
level, grade, gear, affection) and the weekly blessings stay out. A test that
needs them sets them itself.

Used by tests through `spec/testHelpers/GirlCatalogue.ts`. The delivered
script does not contain this file.
