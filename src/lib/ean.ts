import { isRealCode } from './barcode';

/**
 * Reads EAN-13, UPC-A and EAN-8 from camera pixels, for browsers without BarcodeDetector (Firefox, Safari).
 *
 * Measuring bar widths fails as soon as the picture is soft, because thin bars melt together. So each digit is
 * compared with what its pattern looks like after blurring, and the closest one wins.
 */

/** The seven light (0) and dark (1) stripes of each digit on the left side. */
const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
/** EAN-13 hides its first digit in which of the six left digits are mirrored (1). */
const FIRST = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];
/** Samples taken across each stripe. */
const PER = 3;
const SIZE = 7 * PER;
/** Blur of the patterns, in stripes. Works for sharper and softer pictures alike. */
const BLUR = 0.5;

/** A stripe pattern after blurring, scaled so that two patterns can be compared by multiplying them. */
function blurred(pattern: string, before: string, after: string): Float32Array {
  const all = before + pattern + after;
  const out = new Float32Array(SIZE);
  for (let k = 0; k < SIZE; k++) {
    const x = before.length + (k + 0.5) / PER;
    let sum = 0;
    let weight = 0;
    for (let t = -1.5; t <= 1.5; t += 0.05) {
      const w = Math.exp((-t * t) / (2 * BLUR * BLUR));
      sum += w * (all[Math.floor(x + t)] === '1' ? 1 : 0);
      weight += w;
    }
    out[k] = sum / weight;
  }
  return normal(out);
}
/** Takes away the average and the contrast, so lighting does not matter. */
function normal(v: Float32Array): Float32Array {
  let mean = 0;
  for (const x of v) mean += x;
  mean /= v.length;
  let size = 0;
  for (let i = 0; i < v.length; i++) {
    v[i] = v[i]! - mean;
    size += v[i]! ** 2;
  }
  size = Math.sqrt(size) || 1;
  for (let i = 0; i < v.length; i++) v[i] = v[i]! / size;
  return v;
}
const flip = (s: string) => [...s].map((c) => (c === '1' ? '0' : '1')).join('');
const mirror = (s: string) => [...s].reverse().join('');
// Every left digit sits between a dark and a light stripe, and every right digit the other way round.
const PLAIN = LEFT.map((p) => blurred(p, '01', '01'));
const MIRRORED = LEFT.map((p) => blurred(mirror(flip(p)), '01', '01'));
const RIGHT = LEFT.map((p) => blurred(flip(p), '10', '10'));

/** How closely a digit must match (1 is perfect), and by how much it must beat the next best. */
const MIN_MATCH = 0.8;
const MIN_LEAD = 0.015;

interface Reading {
  code: string;
  /** Average match over all digits. */
  match: number;
}

/** Reads the digits between two outer edges. `half` is 6 digits a side for EAN-13 and UPC-A, 4 for EAN-8. */
function readBetween(line: Float32Array, start: number, end: number, half: 6 | 4): Reading | null {
  const stripe = (end - start) / (half * 14 + 11);
  const window = new Float32Array(SIZE);
  let code = '';
  let hidden = '';
  let match = 0;
  for (let d = 0; d < half * 2; d++) {
    const left = d < half;
    const from = start + (3 + d * 7 + (left ? 0 : 5)) * stripe;
    for (let k = 0; k < SIZE; k++) {
      const x = from + ((k + 0.5) / PER) * stripe - 0.5;
      const i = Math.max(0, Math.min(line.length - 2, Math.floor(x)));
      const f = Math.min(1, Math.max(0, x - i));
      // Negative, because dark stripes are ones.
      window[k] = -(line[i]! * (1 - f) + line[i + 1]! * f);
    }
    normal(window);
    let best = -1;
    let second = -1;
    let value = 0;
    let mirrored = false;
    for (const [set, isMirror] of left ? (half === 6 ? [[PLAIN, false], [MIRRORED, true]] as const : [[PLAIN, false]] as const) : [[RIGHT, false]] as const)
      for (let n = 0; n < 10; n++) {
        const pattern = set[n]!;
        let sum = 0;
        for (let k = 0; k < SIZE; k++) sum += pattern[k]! * window[k]!;
        if (sum > best) {
          second = best;
          best = sum;
          value = n;
          mirrored = isMirror;
        } else if (sum > second) second = sum;
      }
    if (best < MIN_MATCH || best - second < MIN_LEAD) return null;
    match += best / (half * 2);
    code += value;
    if (left) hidden += mirrored ? '1' : '0';
  }
  if (half === 6) {
    const first = FIRST.indexOf(hidden);
    if (first < 0) return null;
    code = first + code;
  }
  return isRealCode(code) ? { code, match } : null;
}

/** Where the line turns dark after a light stretch, and light after a dark one. */
interface Edges {
  /** Start of each dark run, and the width of the light before it. */
  starts: [at: number, clear: number][];
  /** End of each dark run, and the width of the light after it. */
  ends: [at: number, clear: number][];
}
function findEdges(line: Float32Array): Edges | null {
  const n = line.length;
  let low = Infinity;
  let high = -Infinity;
  for (const v of line) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  if (high - low < 24) return null;
  const reach = Math.max(10, Math.round(n / 12));
  const sums = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i]! + line[i]!;
  const edges: Edges = { starts: [], ends: [] };
  let dark = false;
  let last = 0;
  let before = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - reach);
    const b = Math.min(n, i + reach + 1);
    // Leaning on the overall middle stops grain in blank areas from looking like bars.
    const level = ((sums[b]! - sums[a]!) / (b - a)) * 0.6 + ((low + high) / 2) * 0.4;
    const gap = line[i]! - level;
    if (gap < 0 !== dark) {
      const cross = i === 0 ? 0 : i - 1 + before / (before - gap || 1) + 0.5;
      if (gap < 0) {
        edges.starts.push([cross, cross - last]);
        if (edges.ends.length) edges.ends.at(-1)![1] = cross - last;
      } else edges.ends.push([cross, Infinity]);
      last = cross;
      dark = gap < 0;
    }
    before = gap;
  }
  if (!dark && edges.ends.length) edges.ends.at(-1)![1] = n - last;
  return edges;
}

/** Outer edges move a little in a soft picture, so a few places around each are tried, in stripes. */
const NUDGES = [0, -0.3, 0.3, -0.6, 0.6];

function readLine(line: Float32Array): string | null {
  const edges = findEdges(line);
  if (!edges || edges.starts.length < 8) return null;
  let best: Reading | null = null;
  for (const [start, clearBefore] of edges.starts)
    for (const [end, clearAfter] of edges.ends) {
      const width = end - start;
      if (width < 67 * 1.2) continue;
      for (const half of [6, 4] as const) {
        const stripe = width / (half * 14 + 11);
        // Real barcodes have clear space on both sides.
        if (stripe < 1.2 || clearBefore < stripe * 4 || clearAfter < stripe * 4) continue;
        for (const a of NUDGES)
          for (const b of NUDGES) {
            const r = readBetween(line, start + a * stripe, end + b * stripe, half);
            if (r && (!best || r.match > best.match)) best = r;
          }
      }
    }
  return best?.code ?? null;
}

interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
/** Tries lines across the picture, then down it, so a packet can be held either way. Returns the first code three lines agree on. */
export function readEan({ data, width, height }: Pixels, lines = 15): string | null {
  const light = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return data[i]! * 0.3 + data[i + 1]! * 0.59 + data[i + 2]! * 0.11;
  };
  for (const down of [false, true]) {
    const [long, short] = down ? [height, width] : [width, height];
    const seen = new Map<string, number>();
    for (let k = 0; k < lines; k++) {
      // From the middle outwards.
      const offset = (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      const middle = Math.round(short / 2 + (offset * short * 0.9) / lines);
      const line = new Float32Array(long);
      for (let i = 0; i < long; i++) {
        let sum = 0;
        for (let d = -2; d <= 2; d++) {
          const s = Math.min(short - 1, Math.max(0, middle + d));
          sum += down ? light(s, i) : light(i, s);
        }
        line[i] = sum / 5;
      }
      const code = readLine(line) ?? readLine(line.reverse());
      if (!code) continue;
      const times = (seen.get(code) ?? 0) + 1;
      if (times === 3) return code;
      seen.set(code, times);
    }
  }
  return null;
}
