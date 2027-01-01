/* Muscles ---------------------------------------------------------------- */

export type MuscleId =
  | 'chest' | 'front-delts' | 'side-delts' | 'rear-delts'
  | 'biceps' | 'triceps' | 'forearms'
  | 'upper-abs' | 'lower-abs' | 'obliques'
  | 'quads' | 'hamstrings' | 'glutes' | 'calves'
  | 'lats' | 'upper-back' | 'lower-back';

export interface Muscle {
  id: MuscleId;
  name: string;
  /** View that shows it best. */
  view: 'front' | 'side' | 'back';
  lower: boolean;
  /** What the muscle does, in one line. */
  job: string;
}

/* Exercises -------------------------------------------------------------- */

export type Equipment = 'bodyweight' | 'dumbbell' | 'machine' | 'cable' | 'barbell';
export type EquipmentFilter = 'bodyweight' | 'dumbbells' | 'machines' | 'full';
export type Tier = 1 | 2 | 3;

/** Seconds: lift, hold at the top, lower, pause at the stretch. */
export type Tempo = readonly [lift: number, top: number, lower: number, stretch: number];

export interface Exercise {
  id: string;
  name: string;
  muscle: MuscleId;
  /** Part of the muscle it favors. */
  region: string;
  equipment: Equipment;
  secondary: MuscleId[];
  motion: MotionId;
  tempo: Tempo;
  tier: Tier;
  /** Multi-joint lifts come first in generated plans. */
  compound: boolean;
  /** Default prescription. Seconds instead of reps when timed. */
  sets: number;
  reps: number;
  timed: boolean;
  cues: readonly [string, string, string];
  swap: { id: string; why: string };
}

export interface Drill {
  id: string;
  name: string;
  muscles: MuscleId[];
  dose: string;
  /** Length of one round, for the timer. */
  seconds: number;
  how: string;
}

/* Motion diagrams -------------------------------------------------------- */

export type MotionId =
  | 'push-up' | 'seated-press' | 'bench-press' | 'incline-press' | 'overhead-press' | 'pike-press' | 'dip' | 'fly'
  | 'pull-up' | 'pulldown' | 'row' | 'upright-row' | 'seated-row' | 'inverted-row' | 'pullover' | 'straight-arm'
  | 'face-pull' | 'rear-fly' | 'lateral-raise' | 'front-raise' | 'prone-raise' | 'shrug'
  | 'curl' | 'incline-curl' | 'pushdown' | 'overhead-extension' | 'skull-crusher' | 'wrist-curl' | 'hang' | 'carry'
  | 'squat' | 'lunge' | 'leg-press' | 'leg-extension' | 'leg-curl' | 'seated-leg-curl' | 'nordic' | 'hinge' | 'deadlift'
  | 'hip-thrust' | 'kickback' | 'abduction' | 'calf-raise' | 'seated-calf'
  | 'crunch' | 'cable-crunch' | 'leg-raise' | 'reverse-crunch' | 'plank' | 'rollout'
  | 'side-plank' | 'side-bend' | 'rotation' | 'back-extension' | 'superman' | 'bird-dog';

export type XY = readonly [x: number, y: number];

/** Give a target for inverse kinematics, or two angles in degrees (0 is up, 90 is forward). */
export type Limb = { to: XY } | { angles: readonly [upper: number, lower: number] };

export interface Pose {
  hip: XY;
  /** Direction from hip to shoulder. */
  torso: number;
  /** Head tilt relative to the torso. */
  head?: number;
  arm: Limb;
  leg: Limb;
  /** Second leg, for split stances. */
  leg2?: Limb;
  /** Far arm in front views, when it is not a mirror image. */
  arm2?: Limb;
  /** Upward shoulder travel, for shrugs. */
  lift?: number;
}

export type Joint = 'hand' | 'hip' | 'knee' | 'ankle' | 'shoulder' | 'elbow' | 'head';

export type Prop =
  | { kind: 'line'; points: readonly number[]; heavy?: boolean }
  | { kind: 'plate'; joint: Joint; r?: number }
  | { kind: 'dumbbell'; joint: Joint }
  | { kind: 'cable'; from: XY; joint: Joint };

export interface Motion {
  id: MotionId;
  plane: 'side' | 'front';
  /** Working muscle lengthened, and shortened. */
  long: Pose;
  short: Pose;
  trace: Joint;
  props: Prop[];
  verbs: readonly [lift: string, lower: string];
  /** Which way joints bend when solved from a target. */
  elbow?: 1 | -1;
  knee?: 1 | -1;
  isometric?: boolean;
}

/* Plan and log ----------------------------------------------------------- */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Day = (typeof DAYS)[number];

export interface PlannedExercise {
  uid: string;
  exerciseId: string;
  sets: number;
  reps: number;
}

export interface DayPlan {
  title: string;
  items: PlannedExercise[];
}
export type WeekPlan = Record<Day, DayPlan>;

/** Weights are always stored in kilograms. */
export interface LoggedSet {
  kg: number;
  reps: number;
  /** Logged for reference only. Left out of volume, estimated maxes and targets. */
  warmup?: true;
}
export interface LoggedExercise {
  exerciseId: string;
  sets: LoggedSet[];
}
export interface Session {
  id: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  title: string;
  seconds: number;
  entries: LoggedExercise[];
  demo?: boolean;
}

/* Nutrition -------------------------------------------------------------- */

export interface Macros {
  protein: number;
  carbs: number;
  fat: number;
}

export interface Food {
  id: string;
  name: string;
  /** Per 100 g, in the state named. */
  per100: Macros & { kcal: number };
}

export type FoodRole = 'protein' | 'carb' | 'fat' | 'veg' | 'flavor';

export interface MealIngredient {
  foodId: string;
  grams: number;
  role: FoodRole;
  /** Helps picture the amount, such as grams in one egg. */
  unit?: { grams: number; one: string; many: string };
}

export type MealTag = 'Indian' | 'Vegetarian' | 'Vegan' | 'Breakfast' | 'Quick';

export interface Meal {
  id: string;
  name: string;
  blurb: string;
  tags: MealTag[];
  minutes: number;
  ingredients: MealIngredient[];
  steps: string[];
}

/** Per 100 g or 100 ml. The last four are shown when the source has them. */
export interface Nutrition extends Macros {
  /** From the label or database. It can differ a little from 4, 4 and 9 per gram. */
  kcal: number;
  fiber?: number;
  sugar?: number;
  satFat?: number;
  salt?: number;
}
export interface Serving {
  label: string;
  grams: number;
}
export type FoodSource = 'basic' | 'usda' | 'brand' | 'mine';
export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  per100: Nutrition;
  servings: Serving[];
  unit: 'g' | 'ml';
  source: FoodSource;
  /** The weight is unknown, so only whole servings make sense. One serving is stored as 100 g. */
  noWeight?: boolean;
  /** Oil, ghee and butter in the recipe, in grams per 100 g. Only for estimated dishes. */
  addedFat?: number;
  /** A packet's number that you attached to your own food. */
  barcode?: string;
}

export type CookStyle = 'low' | 'standard' | 'rich';
/** How a dish was cooked, compared with the recipe behind the estimate. */
export interface Cooking {
  style: CookStyle;
  /** Extra teaspoons of oil or ghee. */
  tsp: number;
}

export interface FoodLogEntry extends Macros {
  id: string;
  date: string;
  name: string;
  detail: string;
  /** Calories from the label. Older entries, recipes and some quick adds have macros only. */
  kcal?: number;
  /** Set for searchable foods, so the amount can be changed later. */
  foodId?: string;
  grams?: number;
  cook?: Cooking;
}

/** Several foods logged together in one tap. */
export interface Combo {
  id: string;
  name: string;
  items: Omit<FoodLogEntry, 'id' | 'date'>[];
}

/* Body weight ------------------------------------------------------------ */

/** One weigh-in a day, in kilograms. */
export interface WeighIn {
  date: string;
  kg: number;
}
