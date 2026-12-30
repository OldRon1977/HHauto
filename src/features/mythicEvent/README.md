# Mythic event

Hands out one girl on a troll, in waves of shards. The script reads the event
page: the end of the event, the next wave, whether something is left to win. It
names the girl for the troll fights; it does not fight itself.

| File | Content |
| --- | --- |
| `read.ts` | the entry in the event list, the two timers, the girls to fight for |
| `feature.ts` | the manifest |

The shard panel is read in `game/mythicEventPage.ts`. The switch and the wish
for skins are in `mechanics/eventGirls.ts`, because the troll fights and the
boosters depend on them too. `visitEvent` (`mechanics/eventVisit.ts`) calls the
manifest and stores the entry and the girls.

- An expired `eventMythicNextWave` sends the script to the event page. Every
  visit ends that timer, whatever the page shows, or the page would be loaded
  again on every tick.
- A countdown below a minute counts as a minute: the page can show 0 before it
  shows the new wave.
- Between two waves the girl is not listed, but the event stays open. It is
  completed when the last wave is empty, or when nothing is left to win.
- A girl you own counts as long as she owes a released skin and the player wants
  skins.
- Without the shard panel or without event data the event counts as completed.
  Event data without a list of girls throws, and no entry is stored; an empty
  list counts as completed.
- `eventMythicGoing` runs to the end of the event; the troll fights ask for it. On
  a page without a countdown it runs until the next visit.
