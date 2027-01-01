import type { FoodItem } from '../data/types';
import { searchBrands } from './brands';
import { loadPack, packByCode } from './foods';

const checkDigit = (digits: string) => (10 - ([...digits].reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 1 : 3), 0) % 10)) % 10;

/** EAN-8, UPC-A, EAN-13 and GTIN-14 all end in a digit worked out from the others, which catches most typing slips. */
export const isRealCode = (code: string) => /^(\d{8}|\d{12,14})$/.test(code) && checkDigit(code.slice(0, -1)) === Number(code.at(-1));

/** The short UPC on small packets is a squeezed 12-digit one. Open Food Facts files it under the long number. */
export function expandUpcE(code: string): string {
  const [n, a, b, c, d, e, last, check] = code;
  const body = Number(last) <= 2 ? `${a}${b}${last}0000${c}${d}${e}` : last === '3' ? `${a}${b}${c}00000${d}${e}` : last === '4' ? `${a}${b}${c}${d}00000${e}` : `${a}${b}${c}${d}${e}0000${last}`;
  return `${n}${body}${check}`;
}

/** One spelling per packet: digits only, and a 12-digit UPC written as the 13-digit EAN it also is. */
export function cleanCode(raw: string, format?: string): string {
  const digits = raw.replace(/\D/g, '');
  const long = format === 'upc_e' && digits.length === 8 ? expandUpcE(digits) : digits;
  return long.length === 12 ? `0${long}` : long.length === 14 && long.startsWith('0') ? long.slice(1) : long;
}

/** The barcode a food answers to: one you attached, or the one in an Open Food Facts id. */
export const codeOf = (food: FoodItem) => food.barcode ?? (/^o:\d+$/.test(food.id) ? cleanCode(food.id.slice(2)) : undefined);

export type Lookup =
  | { found: true; from: 'pantry' | 'pack' | 'online'; food: FoodItem }
  /** `missing` means nobody has it yet. The other two mean we could not ask. */
  | { found: false; reason: 'missing' | 'offline' | 'busy' };

/**
 * Your own foods, then the brands stored on the device, then the internet. The first two need no connection.
 * Foods you typed in yourself win over saved brands, so a label you corrected stays corrected.
 */
export async function lookupBarcode(raw: string, mine: FoodItem[], online = searchBrands): Promise<Lookup> {
  const code = cleanCode(raw);
  const kept = mine.filter((f) => codeOf(f) === code);
  const own = kept.find((f) => f.source === 'mine') ?? kept[0];
  if (own) return { found: true, from: 'pantry', food: own };
  await loadPack();
  const packed = packByCode(code);
  if (packed) return { found: true, from: 'pack', food: packed };
  const answer = await online(code);
  if (!answer.ok) return { found: false, reason: answer.reason };
  const live = answer.foods.find((f) => codeOf(f) === code);
  return live ? { found: true, from: 'online', food: live } : { found: false, reason: 'missing' };
}
