# Ads

Clicks the reward ads of the home page, closes the tabs they open and confirms
the reward (#1746). Closes the ad of the home page and moves the ads that would
cover the game's buttons.

| File | Content |
| --- | --- |
| `state.ts` | the two switches |
| `act.ts` | one reward ad from the click to the confirmation; closing the home page's ad |
| `ui.ts` | the styles that move the ads |
| `feature.ts` | the manifest |

The selectors are in `game/ads.ts`, getting hold of the opened tab is in
`mechanics/captureOpenedWindow.ts`.

- The block is ready only while there is something to click. It stands early in
  the order, because an ad is one click for a few kobans and is offered about
  once a day, while a long block such as the labyrinth holds the slot across
  page changes. Without the check it would interrupt the others on every tick
  on the home page.
- One ad per run. The game shows the next one only after a reload, so a
  confirmed reward ends with one.
- A visible ad can always be clicked: the game takes used ones away itself.
  There is no list of clicked ads.
- The game opens the tab after a request of its own, and it can open it in a
  way the script does not see. Without a tab the run waits for the reward all
  the same.
- The confirm button can come long after the tab is closed. A run waits a
  minute for it, a later run confirms it until ten minutes after the click,
  on the same page load only. After that the button belongs to another dialog and is not touched.
- Every way out of a run sets `nextAdsTime`: 5 to 10 seconds, because the ads
  come in bursts, and 20 to 30 minutes when neither a tab nor a reward showed
  up. Then a popup blocker is the likely cause, and trying again does not help.
