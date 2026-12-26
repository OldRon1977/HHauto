# Girl page

What the harem tools do on the page of a single girl. The run itself, the levels,
the affection, the skills and the menu are in `Module/harem/HaremGirl.ts`.

| File | Content |
| --- | --- |
| `gear.ts` | the best piece for each gear slot |
| `feature.ts` | the manifest |

The selectors are in `game/girlPage.ts`, the comparison of two pieces is in
`mechanics/girlItemScore.ts`.

- The gear slots exist only on the equipment tab (`/girl/<id>?resource=equipment`).
- A piece replaces the worn one only with more stats in all, or with as many and
  more matches with the girl (class, element, figure). Between two such pieces
  the higher main stats decide.
- The game renders the inventory while it is scrolled, so it is scrolled until
  three passes in a row bring nothing new, at most 20 times.
- The list can be drawn anew while a piece is scrolled to. The piece is then
  looked up again by `id_girl_armor`.
- Whether a piece went on is read from the slot, not from an answer of the game.
  After three attempts the next slot follows.
