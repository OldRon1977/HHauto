# Pantheon

Fights the temples of the pantheon while there is worship to spend.

| File | Content |
| --- | --- |
| `state.ts` | the four settings, and whether a run is on |
| `read.ts` | what the decision depends on |
| `decide.ts` | whether to fight now |
| `act.ts` | the way to the fight, the timer |
| `ui.ts` | status row |
| `feature.ts` | the manifest |

`nextPantheonTime` runs until the next point of worship.

- A fight takes three pages, one per run of the block: the pantheon, the
  temple's pre-battle page, and the battle. After it `handleGenericBattle` leads
  back to the pantheon, unless the switch is off and no daily goal is open.
- With a run threshold the script saves worship up to it and then fights down
  to the threshold.
- A daily goal is fought for while the switch is off, and without a booster. The
  timer and the thresholds hold for it as well.
- Worship that would overflow during the rest is spent whatever the timer, the
  thresholds and the booster say.
- Without a fight button on the pantheon or on the temple's page the script goes
  home, waits half an hour and lets the script rest. The setting stays on.
