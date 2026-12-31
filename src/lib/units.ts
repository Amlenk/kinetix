export type WeightUnit = 'kg' | 'lbs';
export const LB_PER_KG = 2.2046226218;

export const toUnit = (kg: number, unit: WeightUnit) => (unit === 'kg' ? kg : kg * LB_PER_KG);
export const fromUnit = (value: number, unit: WeightUnit) => (unit === 'kg' ? value : value / LB_PER_KG);
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const round = (n: number, digits = 0) => Number(n.toFixed(digits));

/** Plate-friendly display: whole or one decimal, two only for 1.25 kg jumps. */
export function weightText(kg: number, unit: WeightUnit): string {
  const value = toUnit(kg, unit);
  return String(unit === 'kg' ? round(value, 2) : round(value, 1));
}
export const formatWeight = (kg: number, unit: WeightUnit) => `${weightText(kg, unit)} ${unit}`;
export const formatWhole = (kg: number, unit: WeightUnit) => `${Math.round(toUnit(kg, unit)).toLocaleString('en-US')} ${unit}`;

/** Smallest useful jump on a bar or dumbbell rack. */
export const weightStep = (unit: WeightUnit) => (unit === 'kg' ? 2.5 : 5);

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export function cmToFeet(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / 2.54);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}
export const feetToCm = (feet: number, inches: number) => (feet * 12 + inches) * 2.54;
