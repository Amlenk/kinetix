# KINETIX

A muscle atlas, training planner, workout logger, calorie calculator and meal scaler. Static site, no backend, no accounts, no locked features. Everything you enter stays in your browser.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
npm run dev      # local server
npm test         # unit and data checks
npm run build    # type-check, then write dist/
npm run preview  # serve dist/
```

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository with `main` as the default branch.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`, or run the workflow by hand from the **Actions** tab.

`vite.config.ts` sets `base: './'`, so the build works at `user.github.io/any-repo-name/` with no edits. Navigation uses the part of the address after `#`, so a refresh never gives a 404.

## Where things are

```
src/
  data/        exercises, warm-ups and stretches, splits, foods and meals,
               figure shapes, movement diagrams, demo sessions
  lib/         calculations and storage, no React
  state/       saved data, interface state, rest timer
  components/  figure, form guide, charts, dialogs
  views/       Atlas, My Week, Workout, Progress, Calories, Meals
  tests/       unit and data checks
```

To add an exercise, edit `src/data/exercises.ts`. To add a food or a meal, edit `src/data/meals.ts`. The tests check that each entry points to muscles, movements, swaps and foods that exist.

## On a phone

- **Offline:** after the first visit the whole app is saved on the device. A new version downloads in the background and shows the next time you open it.
- **Install:** use Install in Settings, or your browser's Add to Home Screen. On an iPhone the icon keeps its own data, separate from Safari, so move yours across with a backup.
- **Keep screen on:** holds the screen awake while a workout is open, so the rest chime plays on time. You can turn it off in the workout or in Settings. Some phones refuse it in battery saver.

The offline list is written at build time by the small plugin in `vite.config.ts`. It needs `npm run build` and HTTPS (or localhost), so it is off in `npm run dev`.

## Swap in a 3D model

`src/components/anatomy/AnatomyViewport.tsx` is the only file that knows how the body is drawn. To use a Three.js `.glb`:

1. Keep the `AnatomyViewportProps` and the `anchor()` handle.
2. Map each mesh name to a `MuscleId`.
3. Call `onSelect` from a raycast.
4. In `anchor()`, project the selected mesh's center to client coordinates. The leader line follows it.

## How the numbers work

| Number | Method |
| --- | --- |
| Weekly sets | A set counts 1 for the target muscle and 0.5 for each helper |
| Heatmap | Gray 0, amber up to 9, green 10 to 18, crimson 19 and up |
| Estimated one-rep max | Epley: weight × (1 + reps / 30). A single counts as its own weight. Less reliable above about 10 reps |
| Resting calories | Mifflin-St Jeor |
| Maintenance | Resting calories × an activity factor |
| Calories in food | Protein 4, carbs 4, fat 9 kcal per gram |

Food values are typical figures per 100 g. Brands differ, paneer most of all, so use the packet when you have one. Calorie targets are estimates for healthy adults, and the form cues are general guidance, not medical advice.

## Your data

Saved in `localStorage` in one browser. Clearing site data erases it. **Settings > Export JSON** makes a backup, and Import checks the whole file before it replaces anything.
