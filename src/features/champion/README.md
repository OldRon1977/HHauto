# Champions

Fights the champions while there are tickets, and buys tickets with quest
energy.

| File | Content |
| --- | --- |
| `state.ts` | which champions, starting one, buying tickets |
| `read.ts` | the champions on the map, with the event girls |
| `decide.ts` | whom to fight, when to look again |
| `act.ts` | the way to the fight, the timer, buying a ticket |
| `feature.ts` | the manifest with its two blocks |

The elements of the map are in `game/championMapPage.ts`, those of the battle
page in `game/championPage.ts`. The switch and the timer `nextChampionTime` are
in `mechanics/championTimers.ts`, because the club champion depends on them;
building the team is in `mechanics/championTeam.ts`.

- A fight takes one page per run of the block: the map, the champion, and back
  to the map. The first champion on the map who can be fought is taken.
- Without the forced start only a champion somebody has started is fought, or one
  whose first locked stage gives an event girl.
- When that stage gives other girls than the stored event names, the event is out
  of date: the script reads the event page again before it looks at the
  champions further down the map.
- A champion counts as ready for an event girl only while she can be won.
  Otherwise the timer would say "now" and the block refuse, on every tick
  (#1771).
- The timer waits for the longest rest below half an hour, else for the longest
  one, so that one visit serves several champions. The page handler sets it
  once per page load; after that the block does not set it on that page.
- The team is built before the first fight of a stage only. When the game refuses
  a swap while the girls are put in order, or does not answer within 20 s, the
  rest is left as it is and the page reloads.
- Buying a ticket keeps the quest energy the player wants to keep; that
  condition is in `app/pipeline.ts`, with the quest setting. It does
  not depend on the switch of the champions.
