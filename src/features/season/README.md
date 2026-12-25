# Season

Collects the tier rewards of the season. The fight is in
`Module/Events/Season.ts`.

| File | Content |
| --- | --- |
| `state.ts` | the three collect settings |
| `read.ts` | the pass |
| `act.ts` | the end of the season, the claims |
| `ui.ts` | hidden claimed tiers, reward recap, time left on the home tile |
| `feature.ts` | the manifest |

The selectors are in `game/seasonPage.ts`.

- The claim loop is its own: a click on a reward only selects it, the preview
  then shows it, and the button of the preview claims it. A reward is claimed
  when the preview shows its kind and tier and the kind is on the collect list;
  otherwise the loop goes on with the next one.
- Without the pass only the free rewards are claimed.
- In the final window "Collect all" claims everything, without waiting for a
  contest. A page without that button goes on with the list.
- The end of the season is set anew on every read, whenever the page states a
  remaining time.
- Claimed tiers are hidden while hiding is switched on, once per page load.
