# Market

Buys boosters for kobans, gifts and books for money.

| File | Content |
| --- | --- |
| `state.ts` | the settings, the owned affection and experience, the level at the last visit |
| `buyList.ts` | the syntax of "Boosters to buy", its check in the menu and its migration |
| `decide.ts` | the choice of the next purchase |
| `act.ts` | the purchase and what is stored after it |
| `ui.ts` | the two rows of the status panel |
| `feature.ts` | the manifest |

The offer of the shop and the owned boosters are in
`mechanics/boosterInventory.ts`, the requests in `game/market.ts`. The visit of
the market page, which reads all of them, and the sell tools are still in
`Module/Shop.ts`.

## Rules

- Purchases run once per page load, on any page, from the offer the last visit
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
  otherwise the last item of the shelf it covers. Buying all gifts keeps the
  money reserve of the books, buying one gift that of the gifts.
- The level at the last visit set to 0 asks for a new visit: without a stored
  offer, after an error, and when buying a whole shelf leaves it empty.
