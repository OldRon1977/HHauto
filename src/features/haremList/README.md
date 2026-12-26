# Harem list

The tools for the list of girls: on the harem page the runs over the filtered
girls, the link to a girl's page and the images of missing girls; on the team
and waifu pages the CSV export.

| File | Content |
| --- | --- |
| `state.ts` | the switch for the images, the choices of a run |
| `act.ts` | starting a list run, opening a girl's page |
| `ui.ts` | the link, the run menu, the commands of the userscript manager |
| `girlImages.ts` | the images of a missing girl |
| `girlExport.ts` | the export button and the CSV file |
| `feature.ts` | the manifest |

The selectors and readers of the harem page are in `game/haremPage.ts`, those of
the export in `game/girlLists.ts`. The switch for the harem tools is in
`mechanics/haremToolRun.ts`, because the girl page reads it too. A list run goes
on on the girl page, in `Module/harem/HaremGirl.ts`.

- A run takes the girls with at least 100 shards from the first of these lists:
  `girlsMap` of the salary manager (also when it is empty), `girlsDataList` of
  the page, `girlsListSec` of the salary manager.
- Without a girl the run is stored all the same, but the script stays on the
  page and the loop stays on.
- The link to the girl's page is hidden for a girl the player does not own.
- The two fill commands of the userscript manager are there also while the
  harem tools are off.
- The export ends at the first girl with missing data: the file keeps what was
  built up to the missing field.
