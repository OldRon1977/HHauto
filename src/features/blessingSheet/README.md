# Blessing sheet

Adds a link to the community's spreadsheet of the blessings to the game's
blessings popup on the home page.

It has no settings, no timer and no block in the pipeline.

| File | Content |
| --- | --- |
| `ui.ts` | the link and its styles |
| `feature.ts` | `onPage`, called by `app/pageHandlers.ts` on every tick on the home page |

The popup and the request that fills it are in `game/blessingsPopup.ts`.

- The popup is empty until the game has loaded the blessings
  (`get_girls_blessings`), so the link is added 200 ms after each such answer.
- The script BDSMPP adds the same link. If its link is there on the first tick
  of a page load, the feature stays out until the next one; if it comes later,
  the check before adding the link sees it.
- The sheet has the girls of Hentai Heroes only, so `spreadsheet` is set for its
  sites (Nutaku's too) and empty for the other games, which get no link.
  `isEnabledSpreadsheets` switches the feature off.
