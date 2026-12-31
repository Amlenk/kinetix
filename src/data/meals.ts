import type { Food, FoodRole, Meal, MealIngredient } from './types';

const f = (id: string, name: string, protein: number, carbs: number, fat: number): Food => ({ id, name, per100: { protein, carbs, fat } });

/**
 * Typical values per 100 g, in the state named. Packaged foods vary by brand,
 * so check the label for whey, soya chunks and paneer in particular.
 */
export const FOODS: Food[] = [
  f('chicken', 'Chicken breast, cooked', 31, 0, 3.6),
  f('paneer', 'Paneer', 19, 3.4, 22),
  f('tofu', 'Firm tofu', 17.3, 2.8, 8.7),
  f('egg', 'Whole egg', 12.6, 0.7, 9.5),
  f('egg-white', 'Egg white', 10.9, 0.7, 0.2),
  f('whey', 'Whey protein powder', 78, 8, 6),
  f('greek-yogurt', 'Greek yogurt, nonfat', 10.2, 3.6, 0.4),
  f('curd', 'Curd (dahi), whole milk', 3.5, 4.7, 3.3),
  f('salmon', 'Salmon, cooked', 22.1, 0, 12.4),
  f('prawns', 'Prawns, cooked', 24, 0.2, 0.3),
  f('tuna', 'Tuna in water, drained', 25.5, 0, 0.8),
  f('soya', 'Soya chunks, dry', 52, 33, 0.5),
  f('lentils', 'Masoor dal, cooked', 9, 20.1, 0.4),
  f('rajma', 'Rajma (kidney beans), cooked', 8.7, 22.8, 0.5),
  f('chickpeas', 'Chickpeas, cooked', 8.9, 27.4, 2.6),
  f('moong', 'Split moong dal, dry', 23.9, 62.6, 1.2),
  f('rice', 'White rice, cooked', 2.7, 28.2, 0.3),
  f('quinoa', 'Quinoa, cooked', 4.4, 21.3, 1.9),
  f('roti', 'Whole-wheat roti, no oil', 9.2, 50, 1.7),
  f('bread', 'Whole-wheat bread', 12.5, 42.7, 3.5),
  f('oats', 'Rolled oats, dry', 13.2, 67.7, 6.5),
  f('sweet-potato', 'Sweet potato, baked', 2, 20.7, 0.2),
  f('potato', 'Potato, boiled', 1.9, 20.1, 0.1),
  f('milk', 'Milk, 2%', 3.4, 4.8, 2),
  f('coffee', 'Cold black coffee', 0.1, 0, 0),
  f('banana', 'Banana', 1.1, 22.8, 0.3),
  f('blueberries', 'Blueberries', 0.7, 14.5, 0.3),
  f('honey', 'Honey', 0.3, 82.4, 0),
  f('almonds', 'Almonds', 21.2, 21.6, 49.9),
  f('peanut-butter', 'Peanut butter', 22.2, 22.3, 51.4),
  f('avocado', 'Avocado', 2, 8.5, 14.7),
  f('oil', 'Olive or mustard oil', 0, 0, 100),
  f('ghee', 'Ghee', 0.3, 0, 99.5),
  f('onion', 'Onion', 1.1, 9.3, 0.1),
  f('tomato', 'Tomato', 0.9, 3.9, 0.2),
  f('pepper', 'Bell pepper', 1, 6, 0.3),
  f('spinach', 'Spinach', 2.9, 3.6, 0.4),
  f('broccoli', 'Broccoli, cooked', 2.4, 7.2, 0.4),
  f('cucumber', 'Cucumber', 0.7, 3.6, 0.1),
];
export const foodById = new Map(FOODS.map((x) => [x.id, x]));

const i = (foodId: string, grams: number, role: FoodRole, unit?: [grams: number, one: string, many: string]): MealIngredient => ({
  foodId, grams, role, ...(unit && { unit: { grams: unit[0], one: unit[1], many: unit[2] } }),
});
const EGG: [number, string, string] = [50, 'large egg', 'large eggs'];
const WHITE: [number, string, string] = [33, 'white', 'whites'];
const SCOOP: [number, string, string] = [30, 'scoop', 'scoops'];
const ROTI: [number, string, string] = [40, 'roti', 'rotis'];
const SLICE: [number, string, string] = [40, 'slice', 'slices'];
const TBSP_OIL: [number, string, string] = [13.6, 'tbsp', 'tbsp'];
const TBSP_PB: [number, string, string] = [16, 'tbsp', 'tbsp'];

export const MEALS: Meal[] = [
  {
    id: 'chicken-rice-bowl', name: 'Grilled Chicken Rice Bowl', blurb: 'The reliable one. Cooks well in batches and keeps three days in the fridge.', tags: ['Quick'], minutes: 25,
    ingredients: [i('chicken', 130, 'protein'), i('rice', 180, 'carb'), i('broccoli', 100, 'veg'), i('pepper', 60, 'veg'), i('oil', 8, 'fat', TBSP_OIL)],
    steps: ['Season the chicken with salt, paprika and lemon. Grill until the center reads 74°C (165°F), then rest 5 minutes and slice.', 'Steam the broccoli for 4 minutes. Char the pepper in the oil.', 'Pile everything over hot rice and finish with lemon.'],
  },
  {
    id: 'paneer-bhurji-wrap', name: 'Paneer Bhurji Wrap', blurb: 'Spiced, crumbled paneer in warm rotis. Ready in the time the rotis take.', tags: ['Indian', 'Vegetarian', 'Quick'], minutes: 15,
    ingredients: [i('paneer', 110, 'protein'), i('roti', 80, 'carb', ROTI), i('onion', 50, 'veg'), i('tomato', 70, 'veg'), i('pepper', 40, 'veg'), i('oil', 4, 'fat', TBSP_OIL)],
    steps: ['Soften the onion in the oil with cumin and green chili.', 'Add tomato, pepper, turmeric and salt. Cook until thick.', 'Crumble in the paneer for 2 minutes only, so it stays soft. Finish with coriander and roll up in the rotis.'],
  },
  {
    id: 'tofu-bhurji-wrap', name: 'Tofu Bhurji Wrap', blurb: 'The same wrap with less than half the fat, and fully plant-based.', tags: ['Indian', 'Vegetarian', 'Vegan', 'Quick'], minutes: 15,
    ingredients: [i('tofu', 170, 'protein'), i('roti', 80, 'carb', ROTI), i('onion', 50, 'veg'), i('tomato', 70, 'veg'), i('spinach', 40, 'veg'), i('oil', 5, 'fat', TBSP_OIL)],
    steps: ['Press the tofu for 5 minutes and crumble it.', 'Cook the onion, tomato and spices in the oil until jammy.', 'Add the tofu and spinach and cook on high until dry. A pinch of kala namak gives an eggy flavor.'],
  },
  {
    id: 'whey-coffee-oats', name: 'Whey Protein Iced Coffee & Oats', blurb: 'Breakfast and caffeine in one go, with no cooking.', tags: ['Vegetarian', 'Breakfast', 'Quick'], minutes: 5,
    ingredients: [i('whey', 30, 'protein', SCOOP), i('oats', 50, 'carb'), i('milk', 200, 'protein'), i('coffee', 200, 'flavor'), i('banana', 80, 'carb')],
    steps: ['Soak the oats in half the milk for 5 minutes, or overnight.', 'Shake the whey with the remaining milk first, then add cold coffee and ice. Hot coffee makes whey clump.', 'Top the oats with sliced banana and drink the coffee alongside.'],
  },
  {
    id: 'yogurt-power-bowl', name: 'Greek Yogurt Power Bowl', blurb: 'Cold, crunchy and high in protein. Good before bed too.', tags: ['Vegetarian', 'Breakfast', 'Quick'], minutes: 5,
    ingredients: [i('greek-yogurt', 250, 'protein'), i('blueberries', 80, 'carb'), i('oats', 30, 'carb'), i('almonds', 15, 'fat'), i('honey', 10, 'carb')],
    steps: ['Toast the oats and almonds in a dry pan for 3 minutes.', 'Spoon the yogurt into a bowl and top with the fruit.', 'Scatter the crunch on last and drizzle with honey.'],
  },
  {
    id: 'egg-scramble', name: 'Egg White & Whole Egg Scramble', blurb: 'Whole eggs for flavor, whites for protein.', tags: ['Vegetarian', 'Breakfast', 'Quick'], minutes: 10,
    ingredients: [i('egg', 100, 'protein', EGG), i('egg-white', 130, 'protein', WHITE), i('spinach', 50, 'veg'), i('tomato', 60, 'veg'), i('bread', 80, 'carb', SLICE), i('oil', 4, 'fat', TBSP_OIL)],
    steps: ['Wilt the spinach and tomato in the oil and set aside.', 'Whisk the eggs and whites with salt. Cook on low, folding slowly.', 'Take off the heat while still glossy, fold the vegetables back in and serve on toast.'],
  },
  {
    id: 'soya-masala', name: 'Soya Chunk Masala & Rice', blurb: 'The cheapest protein here per gram, and it takes on any spice.', tags: ['Indian', 'Vegetarian', 'Vegan'], minutes: 30,
    ingredients: [i('soya', 55, 'protein'), i('rice', 170, 'carb'), i('onion', 60, 'veg'), i('tomato', 100, 'veg'), i('oil', 8, 'fat', TBSP_OIL)],
    steps: ['Boil the chunks for 5 minutes, drain and squeeze out all the water.', 'Brown the onion with ginger and garlic, add tomato and garam masala, and cook until the oil separates.', 'Simmer the chunks in the sauce for 10 minutes and serve over rice.'],
  },
  {
    id: 'dal-chicken-plate', name: 'Dal, Chicken & Roti Plate', blurb: 'A home thali weighted toward protein.', tags: ['Indian'], minutes: 35,
    ingredients: [i('chicken', 100, 'protein'), i('lentils', 150, 'carb'), i('roti', 40, 'carb', ROTI), i('cucumber', 80, 'veg'), i('ghee', 5, 'fat')],
    steps: ['Pressure-cook the dal with turmeric and salt.', 'Bloom cumin and garlic in the ghee and pour it over.', 'Serve with tandoori-spiced chicken cooked to 74°C (165°F), a hot roti and cucumber.'],
  },
  {
    id: 'rajma-bowl', name: 'Rajma Rice & Yogurt Bowl', blurb: 'Beans and rice complete each other’s amino acids. The yogurt adds the rest.', tags: ['Indian', 'Vegetarian'], minutes: 40,
    ingredients: [i('rajma', 180, 'protein'), i('greek-yogurt', 150, 'protein'), i('rice', 130, 'carb'), i('onion', 40, 'veg'), i('tomato', 80, 'veg'), i('oil', 6, 'fat', TBSP_OIL)],
    steps: ['Soak dry beans overnight and boil hard for at least 10 minutes before simmering. Undercooked kidney beans are toxic. Tinned beans are ready to use.', 'Simmer the beans in an onion, tomato and cumin sauce for 20 minutes.', 'Serve over rice with cold salted yogurt.'],
  },
  {
    id: 'moong-chilla', name: 'Moong Chilla with Paneer', blurb: 'Crisp lentil crêpes with a soft filling.', tags: ['Indian', 'Vegetarian', 'Breakfast'], minutes: 25,
    ingredients: [i('moong', 60, 'protein'), i('paneer', 60, 'protein'), i('onion', 30, 'veg'), i('spinach', 30, 'veg'), i('oil', 5, 'fat', TBSP_OIL), i('curd', 60, 'flavor')],
    steps: ['Soak the dal for 3 hours, drain and blend with ginger, chili and a little water.', 'Spread thinly in a hot pan with a few drops of oil and cook both sides.', 'Fill with crumbled paneer, onion and spinach. Serve with curd.'],
  },
  {
    id: 'salmon-sweet-potato', name: 'Salmon & Sweet Potato', blurb: 'One tray, with plenty of omega-3.', tags: [], minutes: 35,
    ingredients: [i('salmon', 150, 'protein'), i('sweet-potato', 200, 'carb'), i('broccoli', 120, 'veg'), i('oil', 5, 'fat', TBSP_OIL)],
    steps: ['Roast sweet potato wedges at 220°C (425°F) for 15 minutes.', 'Add the oiled broccoli and the salmon. Roast 12 minutes more.', 'It is ready when the fish flakes, or reads 63°C (145°F).'],
  },
  {
    id: 'prawn-quinoa', name: 'Chili Prawn Quinoa', blurb: 'Very lean and very fast. A good way to end a cutting day.', tags: ['Quick'], minutes: 20,
    ingredients: [i('prawns', 150, 'protein'), i('quinoa', 180, 'carb'), i('pepper', 80, 'veg'), i('spinach', 50, 'veg'), i('oil', 8, 'fat', TBSP_OIL)],
    steps: ['Sear the prawns in half the oil until pink and opaque, about 90 seconds a side. Take them out.', 'Fry the pepper, garlic and chili in the rest of the oil and wilt the spinach.', 'Toss through the hot quinoa, return the prawns and add lime.'],
  },
  {
    id: 'tuna-avocado-toast', name: 'Tuna Avocado Toast', blurb: 'From cupboard to plate in five minutes.', tags: ['Quick'], minutes: 5,
    ingredients: [i('tuna', 120, 'protein'), i('bread', 80, 'carb', SLICE), i('avocado', 60, 'fat'), i('tomato', 60, 'veg'), i('cucumber', 50, 'veg')],
    steps: ['Mash the avocado with lemon, salt and pepper.', 'Fold in the drained tuna.', 'Pile on toast with tomato and cucumber.'],
  },
  {
    id: 'pb-banana-shake', name: 'Peanut Butter Banana Shake', blurb: 'Easy calories for a lean bulk when you are not hungry.', tags: ['Vegetarian', 'Breakfast', 'Quick'], minutes: 3,
    ingredients: [i('whey', 30, 'protein', SCOOP), i('milk', 300, 'protein'), i('banana', 120, 'carb'), i('peanut-butter', 20, 'fat', TBSP_PB), i('oats', 30, 'carb')],
    steps: ['Blend the oats to a powder first.', 'Add everything else with a handful of ice.', 'Blend for 40 seconds and drink cold.'],
  },
  {
    id: 'chana-chaat', name: 'Chana & Paneer Chaat', blurb: 'Cold, sharp and filling. Travels well in a lunchbox.', tags: ['Indian', 'Vegetarian', 'Quick'], minutes: 10,
    ingredients: [i('chickpeas', 150, 'protein'), i('paneer', 70, 'protein'), i('potato', 80, 'carb'), i('onion', 40, 'veg'), i('tomato', 70, 'veg'), i('cucumber', 60, 'veg')],
    steps: ['Cube the paneer, potato and vegetables to the size of a chickpea.', 'Toss with lemon, chaat masala, roasted cumin and salt.', 'Rest 5 minutes so the potato drinks up the lemon.'],
  },
];
export const mealById = new Map(MEALS.map((m) => [m.id, m]));
