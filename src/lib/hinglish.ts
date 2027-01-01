/**
 * Words for the same food. Typing any of them finds foods listed under the others.
 * The first word is only a label. Order does not matter.
 */
const SAME: string[][] = [
  ['roti', 'chapati', 'chapathi', 'chappati', 'phulka', 'fulka', 'poli'], ['curd', 'dahi', 'yogurt', 'yoghurt', 'thayir', 'perugu', 'doi'], ['dal', 'daal', 'dhal', 'dahl', 'lentil', 'lentils', 'pappu', 'paruppu'],
  ['chilla', 'cheela', 'chila', 'puda', 'pudla'], ['paratha', 'parantha', 'parotha', 'prantha', 'parathas'], ['aloo', 'alu', 'aalu', 'potato', 'batata', 'urulai'], ['rice', 'chawal', 'bhaat', 'bhat', 'sadam', 'annam', 'chaval'],
  ['bhindi', 'okra', 'vendakkai', 'bhendi', 'ladyfinger'], ['rajma', 'rajmah'], ['chole', 'chhole', 'chana', 'channa', 'chickpea', 'chickpeas', 'garbanzo', 'kabuli'], ['besan', 'gramflour'],
  ['poha', 'aval', 'avalakki', 'chivda', 'pohe'], ['sattu', 'satto'], ['makhana', 'makhane', 'foxnut', 'foxnuts'], ['paneer', 'panner', 'panir'], ['idli', 'idly', 'iddli'], ['dosa', 'dosai', 'dose', 'dhosa', 'dosha'],
  ['sabzi', 'sabji', 'subzi', 'sabzee', 'bhaji', 'shaak', 'bhajji'], ['khichdi', 'khichri', 'khichuri', 'kichdi', 'kichadi'], ['gobi', 'gobhi', 'cauliflower', 'phoolgobi'], ['baingan', 'brinjal', 'eggplant', 'aubergine', 'begun', 'vankaya'],
  ['matar', 'mutter', 'peas', 'mattar', 'muttar'], ['palak', 'spinach', 'saag'], ['methi', 'fenugreek'], ['lauki', 'ghiya', 'dudhi', 'doodhi', 'sorakaya'], ['karela', 'pavakkai', 'kakarakaya'], ['kaddu', 'pumpkin', 'sitaphal'],
  ['shakarkandi', 'sweetpotato'], ['mooli', 'radish', 'mullangi'], ['gajar', 'carrot'], ['pyaz', 'onion', 'kanda'], ['tamatar', 'tomato', 'thakkali'], ['shimla', 'capsicum'], ['bhutta', 'corn', 'makai', 'makki'],
  ['anda', 'egg', 'eggs', 'ande', 'mutta', 'muttai', 'dim'], ['murgh', 'chicken', 'kozhi', 'murg'], ['mutton', 'gosht', 'goat'], ['machli', 'fish', 'meen', 'machhi', 'maach'], ['jhinga', 'prawn', 'prawns', 'shrimp', 'chingri'], ['keema', 'kheema', 'qeema', 'mince'],
  ['doodh', 'milk', 'dudh'], ['chaas', 'buttermilk', 'chhachh', 'mattha', 'moru', 'chhaas'], ['makhan', 'butter'], ['chai', 'tea', 'chaya'], ['kaapi', 'coffee'], ['cheeni', 'sugar', 'shakkar'], ['gur', 'jaggery', 'gud', 'bellam'],
  ['atta', 'aata'], ['maida', 'mida'], ['suji', 'sooji', 'rava', 'rawa', 'semolina'], ['ragi', 'nachni', 'mandua'], ['jowar', 'jwar', 'sorghum', 'jolada'], ['bajra', 'bajri', 'sajje'], ['toor', 'tur', 'arhar', 'tuvar', 'thuvaram'], ['moong', 'mung', 'mug'], ['masoor', 'masur'], ['urad', 'udad', 'urid'], ['lobia', 'chawli', 'raungi'],
  ['badam', 'almond', 'almonds'], ['kaju', 'cashew', 'cashews'], ['akhrot', 'walnut', 'walnuts'], ['moongfali', 'peanut', 'peanuts', 'groundnut', 'mungfali', 'shengdana'], ['kishmish', 'raisin', 'raisins'], ['khajur', 'khajoor', 'dates'], ['til', 'sesame'], ['nariyal', 'coconut', 'thengai'],
  ['kela', 'banana'], ['seb', 'apple'], ['aam', 'mango'], ['santra', 'orange'], ['papita', 'papaya'], ['amrood', 'guava', 'peru'], ['anar', 'pomegranate'], ['tarbooz', 'watermelon'], ['angoor', 'grapes'], ['chikoo', 'sapota', 'chiku'], ['nimbu', 'lemon', 'nimbooda'],
  ['puri', 'poori'], ['pakora', 'pakoda', 'bhajiya', 'bhajia', 'pakoras'], ['vada', 'wada', 'vadai', 'bada', 'vade'], ['ladoo', 'laddu', 'laddoo', 'ladu'], ['barfi', 'burfi', 'burfee'], ['halwa', 'halva', 'sheera'], ['kheer', 'payasam', 'payesh'], ['kebab', 'kabab', 'kabob'], ['biryani', 'biriyani', 'briyani', 'biriani'], ['pulao', 'pulav', 'pilaf', 'pulaav'], ['kadhi', 'kadi'], ['kadai', 'karahi', 'kadhai'], ['sambar', 'sambhar', 'saambar'], ['upma', 'uppittu', 'uppuma'],
  ['golgappa', 'puchka', 'panipuri'], ['omelette', 'omelet', 'omlette', 'omellete'], ['papad', 'papadum', 'appalam'], ['achar', 'achaar', 'pickle'], ['momo', 'momos', 'dumpling'], ['noodles', 'chowmein', 'noodle'],
];
const groups = new Map<string, string[]>();
for (const group of SAME) for (const word of group) groups.set(word, [...(groups.get(word) ?? []), ...group.filter((w) => w !== word)]);

/** Other words for the same food, or nothing. */
export const sameAs = (word: string): readonly string[] => groups.get(word) ?? [];

/** Names of two or more words, turned into the one word the lists use. */
const PHRASES: [RegExp, string][] = [
  [/\bkidney beans?\b/g, 'rajma'], [/\bgram flour\b/g, 'besan'], [/\b(flattened|beaten) rice\b/g, 'poha'], [/\blad(y|ies) ?fingers?\b/g, 'bhindi'], [/\bbottle gourd\b/g, 'lauki'], [/\bbitter gourd\b/g, 'karela'],
  [/\bfox ?nuts?\b/g, 'makhana'], [/\bchick peas?\b/g, 'chickpea'], [/\bfinger millet\b/g, 'ragi'], [/\bpearl millet\b/g, 'bajra'], [/\bblack eyed (peas?|beans?)\b/g, 'lobia'], [/\bbutter milk\b/g, 'chaas'], [/\bgol ?gapp[ae]\b|\bpani puri\b/g, 'pani puri'], [/\bsweet potato\b/g, 'shakarkandi'],
];
export const withPhrases = (query: string) => PHRASES.reduce((q, [from, to]) => q.replace(from, to), query);

/**
 * A rough sound of a Hindi word in English letters, so spellings nobody listed still meet: "cheelaa", "chila" and
 * "chilla" are one sound. Only used for Indian foods.
 */
export const sound = (word: string) =>
  word.replace(/aa+/g, 'a').replace(/ee+|ii+/g, 'i').replace(/oo+|ou/g, 'u').replace(/w/g, 'v').replace(/ph/g, 'f').replace(/q|ck/g, 'k').replace(/z/g, 'j').replace(/([bcdgkpt])h/g, '$1').replace(/(.)\1+/g, '$1').replace(/(?<=..)(y|ey|ie)$/, 'i').replace(/(?<=...)[ah]$/, 'a');
