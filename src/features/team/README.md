# Team

What the team selection knows about the girls: the blessings of the week and the
names of their traits. The team builder itself is in
`Service/TeamBuilderService.ts`, its popup in `Module/TeamSelectionPopup.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the kept blessings answer, `Temp_blessingsCache` |
| `blessingText.ts` | the current blessings out of the answer's display text |
| `blessings.ts` | blessing multiplier and blessings from the fields of the girls |
| `blessingForecast.ts` | the blessings of the coming week, matched to the girls |
| `traits.ts` | the line of traits under a proposed girl |
| `act.ts` | asking the game for the blessings |
| `feature.ts` | the manifest |

The request itself is in `game/girlBlessings.ts`.

- On the home page the game is asked when the kept answer is 12 hours old or
  there is none. A refused request is not kept.
- Nothing reads the content of the kept answer, only its age.
- `blessing_bonuses` of each girl is the authoritative source for which girl is
  blessed and by how much, not the text of the answer.
- The Role blessing applies in the Love Labyrinth only (`pvp_v4`), the league
  set (`pvp_v3`) does not contain it.
- A colour blessing counts colour 1 or colour 2.
