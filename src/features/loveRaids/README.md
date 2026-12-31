# Love raids

Raids on a troll, a champion or a season opponent, each with the shards of one
girl for a limited time. The script reads the raid page and stores the running
raids; it does not fight itself.

| File | Content |
| --- | --- |
| `read.ts` | the raids of the page with something left to win |
| `act.ts` | the visit: storing the raids, the timer to the next one |
| `feature.ts` | the manifest with the block and the panel row |

The raid list and the cards are found in `game/loveRaidsPage.ts`. The stored
raids, the settings and the choice of the raid to fight are in
`mechanics/loveRaids.ts`, because the troll and season fights, the boosters and
the menu depend on them too.

- `nextLoveRaidTime` runs to the next end or start of a raid, about an hour
  without one. The troll fight clears it when the raid girl is no longer at the
  troll, and `mechanics/fightShards.ts` when a fight has won her and the player
  wants skins.
- Raids whose rewards are all owned are left out, and so is a raid that cannot be
  read; the others stay.
- The raids are stored in the order of the page. The choice "first" takes the
  first one at a troll whose girl is still to be won, then the first with a skin
  to win.
- The skin is read from the card at the same place in the list; the raids left
  out have cards too.
- A running season raid with shards left ends the wait of the season block.
- On an open raid page the raids are read when a visit is due, even while raids
  are switched off; the script does not go there then.
- The page is read once per page load, because its times are those of the load.
  The next visit that is due loads it again.
- A chosen raid that is over stays chosen, and no raid is fought for the choice:
  it can be back after the next reading.
- The panel row shows while the raid switch (`Setting_plusLoveRaid`) is on, not for
  the wanted stars alone, although the block runs for both.
