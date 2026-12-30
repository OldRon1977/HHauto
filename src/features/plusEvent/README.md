# Regular event

Hands out girls on trolls and champions. The script reads the event page: the
end of the event and the girls still worth fighting for. It names them for the
troll and champion fights; it does not fight itself. Once every girl is won it
collects the event chest.

| File | Content |
| --- | --- |
| `read.ts` | the entry in the event list, its timer, the girls to fight for |
| `act.ts` | collects the chest |
| `state.ts` | the chest switch |
| `feature.ts` | the manifest |

The chest button is found in `game/plusEventPage.ts`. The event switch and the
wish for skins are in `mechanics/eventGirls.ts`, because the troll fights and
the boosters depend on them too. The chest switch concerns only this feature and
is in `state.ts`. `visitEvent` (`mechanics/eventVisit.ts`) calls the manifest,
stores the entry and the girls, and puts the trolls into the player's order.

- `eventGoing` runs to the end of the event; the troll fights ask for it. On a
  page without a countdown it runs until the next visit.
- The event is completed when no girl is left to win. A girl who is neither at a
  troll nor at a champion counts too, though she is not listed.
- A girl you own counts as long as she owes a released skin and the player wants
  skins.
- The chest is collected only when the event is completed, the chest switch is
  on and the button is enabled.
- Without event data the event counts as completed. Event data without
  a list of girls throws, and no entry is stored; an empty list counts as
  completed.
