import type { ItemStats } from './types';

export function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
}

export function pct(part: number, whole: number, digits = 2): number | null {
  return whole > 0 ? round((part / whole) * 100, digits) : null;
}

/** สถิติรายข้อจากคะแนน 1–5 (ข้ามค่าว่าง ไม่นับเป็นตัวหาร), SD แบบ sample หารด้วย N-1 */
export function itemStats(values: (number | null | undefined)[]): ItemStats {
  const dist: ItemStats['dist'] = [0, 0, 0, 0, 0];
  let n = 0;
  let sum = 0;
  for (const v of values) {
    if (v === null || v === undefined) continue;
    dist[v - 1]++;
    n++;
    sum += v;
  }
  if (n === 0) return { n, mean: null, sd: null, dist, top2: null };
  const mean = sum / n;
  let ss = 0;
  dist.forEach((count, i) => {
    ss += count * (i + 1 - mean) ** 2;
  });
  return {
    n,
    mean,
    sd: n > 1 ? Math.sqrt(ss / (n - 1)) : null,
    dist,
    top2: ((dist[3] + dist[4]) / n) * 100,
  };
}

/** ค่าเฉลี่ยรายด้าน = เฉลี่ยของค่าเฉลี่ยรายข้อ (ข้อที่ไม่มีผู้ตอบไม่นำมาคิด) */
export function meanOfMeans(means: (number | null)[]): number | null {
  const xs = means.filter((m): m is number => m !== null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function fmt(n: number | null | undefined, digits = 2): string {
  return n === null || n === undefined ? '–' : n.toFixed(digits);
}

export function fmtDelta(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined) return '–';
  const r = round(n, digits);
  return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(digits);
}
