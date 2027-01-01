# KINETIX

A muscle atlas, training planner, workout logger, calorie calculator, food log and weight trend. Static site, no backend, no accounts, no locked features. Everything you log stays in your browser. The packaged-brand search sends only the words or barcode number you enter to Open Food Facts.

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

### Food data

| Source | What it holds | Tag in the app | Works offline |
| --- | --- | --- | --- |
| `scripts/foods/lists.mjs` and `india.mjs` | About 410 dishes, mostly Indian, worked out from a recipe and its cooked weight | Estimate | Yes |
| The same files | About 165 everyday foods and Indian staples with household servings, from USDA | Sourced | Yes |
| USDA FoodData Central, SR Legacy (public domain) | About 5,700 more generic foods | Sourced | Yes |
| India pack from [Open Food Facts](https://world.openfoodfacts.org) (ODbL) | About 5,500 packaged products sold in India, with barcodes | Sourced | Yes |
| Open Food Facts, live | Everything else with a packet, by name or barcode. India first, then the world | Sourced | Only products you have logged |
| Your own foods | Anything you add from a label, with its barcode if you scanned it | User | Yes |

Edit `lists.mjs` or `india.mjs`, then run `npm run foods`. The USDA values are read from the `tempo-food-db` package: food nutrition data from TempoLife (tempolife.app), CC-BY-4.0. Only its USDA rows are used.

To refresh the India pack, download the CSV export from <https://world.openfoodfacts.org/data> (about 0.9 GB) and run:

```bash
npm run foods:packaged -- --extract en.openfoodfacts.org.products.csv.gz india.tsv
npm run foods:packaged -- --build india.tsv
```

Please use that download and not their search pages, which they ask bots to leave alone. `src/data/foods-packaged.json` stays under the ODbL: see the licence note beside it.

The Indian Nutrient Databank is not used. It has no licence, and most of its values come from tables that need written permission from India's National Institute of Nutrition.

**Search order:** My Pantry, Indian and everyday foods, packaged in India, then the long USDA list. `src/lib/hinglish.ts` holds the words that mean the same food, such as dahi and curd. Add a line there to teach it another.

**Barcodes:** the scanner looks in My Pantry, then the India pack, then asks Open Food Facts. If nobody has the packet, you add it from the label and it is found at once next time. It uses the browser's `BarcodeDetector` where there is one, and the small reader in `src/lib/ean.ts` everywhere else. Pictures never leave the device.

Live search runs when you ask for it, not while you type, because Open Food Facts limits how often it can be called. It sends the words or number and nothing else.

To add an exercise, edit `src/data/exercises.ts`. To add a recipe, edit `src/data/meals.ts`. The tests check that each entry points to muscles, movements, swaps and foods that exist.

## On a phone

- **Offline:** after the first visit the whole app is saved on the device. A new version downloads in the background and shows the next time you open it.
- **Install:** use Install in Settings, or your browser's Add to Home Screen. On an iPhone the icon keeps its own data, separate from Safari, so move yours across with a backup.
- **Keep screen on:** holds the screen awake while a workout is open, so the rest chime plays on time. You can turn it off in the workout or in Settings. Some phones refuse it in battery saver.

The offline list is written at build time by the small plugin in `vite.config.ts`. It needs `npm run build` and HTTPS (or localhost), so it is off in `npm run dev`.

## Android app

`android/` wraps the built site in a small native app. It carries every file with it and keeps data in its own private storage. It has two permissions. Internet is used only by the packaged-brand search: `MainActivity` refuses every address except Open Food Facts. The camera is used only by the barcode scanner, and Android asks the first time you open it. It needs Android 8 or newer and an up-to-date Android System WebView. It does not update itself: share a new APK for each version.

```bash
npm run build
cd android && ./gradlew assembleRelease   # needs JDK 17+ and the Android SDK
```

This writes an unsigned APK. Before you build a new version, raise `versionCode` in `android/app/build.gradle`. Then sign it with the same key as last time, or phones will refuse the update:

```bash
apksigner sign --ks kinetix-release.jks --out KINETIX.apk app/build/outputs/apk/release/app-release-unsigned.apk
```

Never commit the key. The `Android app` workflow builds each push to the `android` branch and runs it on Android 10, 14 and 16 emulators.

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
| Warm-ups | Logged, but left out of volume, one-rep max and last-time values |
| Heatmap | Planned sets in My Week. Gray 0, amber up to 9, green 10 to 18, crimson 19 and up |
| Estimated one-rep max | Epley: weight × (1 + reps / 30). A single counts as its own weight. Less reliable above about 10 reps |
| Resting calories | Mifflin-St Jeor |
| Maintenance | Resting calories × an activity factor, or your observed TDEE once you choose it |
| Weight trend | `trend = 0.25 × weight + 0.75 × yesterday's trend`. Missed days are filled with a straight line |
| Observed TDEE | Average intake − trend change a day × 7,700 kcal, corrected for the trend's start-up lag. Needs 14 days with both a weigh-in and a full food log, and looks back up to 28 |
| Cooking style | Low oil −5 g, Rich +12 g of oil for a 150 g serving, less for smaller pieces. Estimated dishes only |
| Calories in food | The food's own figure from USDA or the label, in recipes and search alike. Entries with macros only use 4, 4 and 9 kcal per gram |

Food values are typical figures per 100 g. Brands differ, paneer most of all, so use the packet when you have one. Calorie targets are estimates for healthy adults, and the form cues are general guidance, not medical advice.

## Security

`index.html` carries a strict content policy: scripts, styles and fonts only from this site, and network calls only to this site and the two Open Food Facts hosts. The dev server leaves it out, because hot reload needs inline scripts.

## Your data

Saved in `localStorage` in one browser. Clearing site data erases it. **Settings > Export JSON** makes a backup: phones open the share sheet where the browser allows it, and everything else downloads the file. Version 2 reads backups from version 1. Import checks the whole file before it replaces anything.
