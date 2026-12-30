# Market

Visits the market, stores what it shows, buys boosters for kobans, gifts and
books for money.

| File | Content |
| --- | --- |
| `state.ts` | the settings, the presets of the sell dialog, the owned affection and experience, the level at the last visit |
| `buyList.ts` | the syntax of "Boosters to buy", its check in the menu and its migration |
| `visit.ts` | when the script goes to the market and what it stores there |
| `decide.ts` | the choice of the next purchase |
| `act.ts` | the purchase and what is stored after it |
| `sellPresets.ts` | the amounts and locks of the sell dialog: reading, storing, the rules |
| `sellLocks.ts` | the locks on the inventory slots, Lock, Mask, the sellable slots |
| `sellTable.ts` | the table of the sell dialog and what a click in it does |
| `sellLoading.ts` | the loading of the inventory for the sell dialog |
| `sellDialog.ts` | the buttons Sell, Lock and Mask on the armor tab and the sell dialog |
| `sale.ts` | the sale, piece after piece |
| `setPieces.ts` | which legendary pieces the sale may take |
| `ui.ts` | the two rows of the status panel |
| `feature.ts` | the manifest |

The offer of the shop and the owned boosters are in
`mechanics/boosterInventory.ts`, the readers of the page in
`game/marketPage.ts`, the requests in `game/market.ts`.

## Rules

Visit:

- Three reasons to go: "Update market", a module that needs the booster status,
  or the buying of boosters with a buy list that names one.
- Due when the timer of the next offer has run out, or after a level-up since
  the last visit.
- In paranoia mode only during a burst.
- The next offer is 1 to 3 minutes past the countdown of the shop, without a
  countdown 2 to 4 minutes away.
- After reading, the script goes home if it had come by itself.
- A player on the market page has it read while the owned boosters are unknown.

Purchases:

- They run once per page load, on any page, from the offer the last visit
  stored. A bought item is taken out of the stored offer at once.
- Order: boosters, gifts, books. After a single purchase the run starts over 0.6
  to 1.2 s later; after buying a whole shelf it goes on with the next one.
- Boosters: in the order of the list, only legendary and mythic ones that cost
  kobans, up to the amount behind the code (0 is no limit). The koban reserve
  stays whole.
- An unreadable list, or one that names a booster twice, buys nothing. The list
  is therefore kept as text and not as a list value, which would drop the
  entries it cannot read.
- Gifts and books: everything that costs money when the money covers it,
  otherwise the last item of the shelf it covers. Each shelf keeps its own
  money reserve, for all items as for one.
- The level at the last visit set to 0 asks for a new visit: without a stored
  offer, after an error, and when a whole shelf was bought and is empty.
- When the game refuses a purchase or does not answer within 20 s, the stored
  offer is emptied, so nothing more is bought before the next visit. That visit
  is at most 30 to 35 minutes away, but not made at once: with a lasting refusal
  the script would go back and forth.

Loading for the sell dialog:

- The amount counts the loaded pieces, locked ones included, mythic ones not.
- The next page follows 0.8 to 1.6 s after an answer.
- After 8 s without an answer the loading ends with what is on the page.
- A page is asked for by scrolling the list to its end or, at the end already,
  by sending the scroll event, never both.
- The script sends its own request only when the game has no scroll handler.

Locks of the sell dialog:

- A rule per table cell (stat or mythics, slot type, rarity), so pieces loaded
  later are locked too. Mythic pieces follow the cell of the mythic row.
- The Lock button stores an exception per piece, which wins over the rule.
- A click on a cell, row or column header decides for all loaded pieces in it
  and drops their exceptions.

Sale:

- One step every 0.3 to 0.7 s: select a piece, sell it, select the next. The
  auto-loop rests meanwhile and goes on after the sale, however it ends.
- Locked and mythic pieces are never sold, legendary ones after all others.
- Of the sets EQ-LE-04, 05, 06 and the one of the hero's class the best piece
  per slot type stays: 04 by endurance, 05 by chance, the other two by the stat
  of the class. The set and the slot type are read at the top of `data-d`; a piece that carries
  its set inside `item` belongs to no set here and is sold.
- It ends at the amount, without sellable pieces, when the market has loaded
  more meanwhile, on another tab or when the dialog is closed.
