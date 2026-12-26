# Girl page

What the harem tools do on the page of a single girl. The run itself, the levels,
the affection and the menu are in `Module/harem/HaremGirl.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the setting for the buttons beside the skills |
| `tabs.ts` | opens a tab and waits for its data |
| `skills.ts` | buys skill levels: all of them, or those of one skill |
| `gear.ts` | the best piece for each gear slot |
| `ui.ts` | the button beside each skill |
| `feature.ts` | the manifest |

The selectors are in `game/girlPage.ts`, the comparison of two pieces is in
`mechanics/girlItemScore.ts`.

## Tabs

- The game loads the data of a tab by AJAX. A fixed pause is not enough: read too
  early, the max-out buttons are not enabled yet and the girl is skipped (#1915).
- The game asks for the data on every activation until the first answer is in and
  draws it once per answer. A click on the shown tab while it loads draws the
  star bar twice. So a shown tab is not clicked again.
- The AJAX tracker does not see the first request of the page itself. So the wait
  is for the drawn data, up to 15 seconds.

## Skills

- Order: the skills 2, 5, 4, 8, then the others as the page lists them. Ids above
  10 are the fifth tier, which in a team run only the main girl gets.
- The button of a skill stays enabled until the game has answered. The next click
  waits for the answer, or it buys a level the skill does not have left.

## Gear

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
