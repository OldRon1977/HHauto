# Salary

Collects the salary of all girls with the button on the home page and keeps the
time at which to look again.

| File | Content |
| --- | --- |
| `state.ts` | the switch and the minimum salary |
| `act.ts` | checking the button and clicking it |
| `feature.ts` | the manifest |

The button and the salary are read in `game/homePage.ts`.

- The block runs on the home page only; the script does not go there for it.
- The salary is summed over the girls whose salary is due at that moment.
  `salary_collect` does not grow while the page stays open, so it counts only
  when the game has no list of girls. A missing value counts as 0.
- The salary is collected when it is above the minimum, or when the game names
  one that is not a number.
- No click on a disabled or hidden button, or on one without a blue class.
- Every run sets the next look 60 to 180 seconds ahead, after a click once the
  pause behind it is over.
- The block is never busy.
