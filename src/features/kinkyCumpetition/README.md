# Kinky Cumpetition

A periodic competitive event with girls to win. The script lists it with its end
and whether every girl is won. It collects nothing and has no settings and no
block.

| File | Content |
| --- | --- |
| `feature.ts` | the manifest: the name of the end timer |

The flow is `readGirlContestEntry` in `mechanics/girlContest.ts`, shared with
Cumback Contest. `visitEvent` (`mechanics/eventVisit.ts`) calls it through the
manifest and stores the entry.

- Without a countdown on the tab the timer runs until the next visit, and the
  event counts as ending in 15 to 17 minutes.
- Without event data the event counts as completed. Event data without
  a list of girls throws, and no entry is stored; an empty list counts as
  completed.
