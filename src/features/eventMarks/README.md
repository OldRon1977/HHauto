# Event marks

What the script draws for all events alike, on the event page and on the home
page. Collecting and fighting belong to the features of the single events.

| File | Content |
| --- | --- |
| `state.ts` | the switch that hides owned girls |
| `ui.ts` | the marks and the hiding |
| `feature.ts` | the manifest |

The tiles of the event page are found in `game/eventPage.ts`, the widgets of
the home page in `game/homePage.ts`. The girls to fight for are stored by
`mechanics/eventGirls.ts`, the completed events by `mechanics/eventRegistry.ts`.

| Mark on a girl | Meaning |
| --- | --- |
| number | her place in the order of the troll fights |
| `C` and a number | the champion she is at |
| `DM` | to be won with the daily missions |

- Marked girls stand first: trolls, then champions, then daily missions. The
  number counts every stored girl, also one of another event without a tile
  here.
- The girls at trolls are clicked from the last to the first, so the page shows
  the details of the one fought for first.
- The girls are marked once: a mark on the page stops the next run. Hiding runs
  on every tick, because a girl can be won while the page is open.
- Owned girls are hidden from 11 owned tiles on, when the page has more than 30
  girls.
- Both need the regular or the mythic event switched on; the caller
  (`app/pageHandlers.ts`) checks that, before it reads the event and draws the
  marks.
- Completed events are marked once per page load, half a second after the first
  tick on the home page.
