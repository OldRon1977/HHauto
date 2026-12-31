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
| `teamScrolls.ts` | the first steps of "Stuff Team": getting scrolls back |
| `feature.ts` | the manifest |

The selectors and readers of the harem page are in `game/haremPage.ts`, those of
the export in `game/girlLists.ts`, the spent scrolls and the reset of a girl's
skills in `game/girlSkills.ts`. The switch for the harem tools is in
`mechanics/haremToolRun.ts`, because the girl page reads it too. A list run goes
on on the girl page, in `features/girlPage/listRun.ts`.

- A run takes the girls with at least 100 shards from the first of these lists:
  `girlsMap` of the salary manager (also when it is empty), `girlsDataList` of
  the page, `girlsListSec` of the salary manager.
- Without a girl no run starts: nothing is stored and the loop stays on.
- The link to the girl's page is hidden for a girl the player does not own.
- A missing girl without images keeps her silhouette.
- The two fill commands of the userscript manager are there also while the
  harem tools are off.
- "Stuff Team" first notes on the waifu page the scrolls spent on each girl, then
  resets girls on the harem page until the team has the scrolls it needs, from
  mythic to common and only in the rarities the player chose. Girls of the team
  keep their skills. A reset that would go below the money to keep is left out,
  a cheaper girl may still follow. The money to keep may be written with spaces;
  an empty field sets no limit, any other text that is no number resets nobody.
- A reset the game refuses or does not answer within 20 s ends the resets, not
  the run: it goes on to the first girl of the team.
- The export ends at the first girl without stats or zodiac: the file keeps what
  was built up to that field. Any other missing field is written as `undefined`.
- In the export a text with a comma, a quote or a line break stands in quotes.
