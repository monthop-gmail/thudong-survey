import type { CohortAnalysis } from './analyze';
import { ITEM_ORDER, SECTION_ORDER } from './profiles';
import { CHRONIC_MIN_STREAK, CHRONIC_THRESHOLD_PCT, ISSUE_RULES } from './rules';

/** คีย์เรียงลำดับรุ่นจากชื่อ เช่น "66/2" → 66.2, "65" → 65 */
export function cohortSortKey(name: string): number {
  const m = name.match(/(\d{2,4})(?:\D+(\d{1,2}))?/);
  if (!m) return Number.MAX_SAFE_INTEGER;
  let year = Number(m[1]);
  if (year > 2400) year -= 2500;
  return year + (m[2] ? Number(m[2]) / 100 : 0);
}

export function sortAnalyses(list: CohortAnalysis[]): CohortAnalysis[] {
  return [...list].sort((a, b) => cohortSortKey(a.name) - cohortSortKey(b.name) || a.name.localeCompare(b.name, 'th'));
}

export interface TrendRow {
  key: string;
  sectionId: string;
  sectionTitle: string;
  label: string;
  /** ค่าเฉลี่ยของแต่ละรุ่น เรียงตามลำดับรุ่น, null = รุ่นนั้นไม่มีข้อนี้ */
  values: (number | null)[];
  /** เทียบรุ่นล่าสุดกับรุ่นก่อนหน้าที่มีข้อมูล */
  deltaPrev: number | null;
  /** เทียบรุ่นล่าสุดกับรุ่นแรกที่มีข้อมูล */
  deltaFirst: number | null;
}

export interface ChronicIssue {
  id: string;
  title: string;
  perCohort: { count: number; pct: number | null }[];
  /** จำนวนรุ่นติดต่อกันล่าสุดที่เกินเกณฑ์ */
  streak: number;
  chronic: boolean;
}

export interface Trend {
  cohorts: { id: string; name: string; total: number }[];
  sections: TrendRow[];
  items: TrendRow[];
  issues: ChronicIssue[];
}

function deltas(values: (number | null)[]): Pick<TrendRow, 'deltaPrev' | 'deltaFirst'> {
  const last = values[values.length - 1];
  if (last === null || last === undefined) return { deltaPrev: null, deltaFirst: null };
  const earlier = values.slice(0, -1).filter((v): v is number => v !== null);
  if (earlier.length === 0) return { deltaPrev: null, deltaFirst: null };
  return { deltaPrev: last - earlier[earlier.length - 1], deltaFirst: last - earlier[0] };
}

export function computeTrend(analyses: CohortAnalysis[]): Trend {
  const sorted = sortAnalyses(analyses);

  const sectionMeta = new Map<string, { title: string }>();
  const itemMeta = new Map<string, { sectionId: string; sectionTitle: string; label: string }>();
  for (const a of sorted) {
    for (const s of a.sections) {
      if (!sectionMeta.has(s.section.id)) sectionMeta.set(s.section.id, { title: s.section.title });
      for (const i of s.items) {
        if (!itemMeta.has(i.item.key)) {
          itemMeta.set(i.item.key, { sectionId: s.section.id, sectionTitle: s.section.shortTitle, label: i.item.label });
        }
      }
    }
  }

  // เรียงตามฟอร์มมาตรฐาน ไม่ขึ้นกับว่ารุ่นแรกใช้ฟอร์มใด
  const rank = (order: string[], k: string) => (order.indexOf(k) === -1 ? order.length : order.indexOf(k));
  const sectionEntries = [...sectionMeta].sort((a, b) => rank(SECTION_ORDER, a[0]) - rank(SECTION_ORDER, b[0]));
  const itemEntries = [...itemMeta].sort((a, b) => rank(ITEM_ORDER, a[0]) - rank(ITEM_ORDER, b[0]));

  const sections: TrendRow[] = sectionEntries.map(([id, meta]) => {
    const values = sorted.map((a) => a.sections.find((s) => s.section.id === id)?.grandMean ?? null);
    return { key: id, sectionId: id, sectionTitle: meta.title, label: meta.title, values, ...deltas(values) };
  });

  const items: TrendRow[] = itemEntries.map(([key, meta]) => {
    const values = sorted.map((a) => {
      for (const s of a.sections) {
        const hit = s.items.find((i) => i.item.key === key);
        if (hit) return hit.all.mean;
      }
      return null;
    });
    return { key, ...meta, values, ...deltas(values) };
  });

  const issues: ChronicIssue[] = ISSUE_RULES.map((rule) => {
    const perCohort = sorted.map((a) => {
      const hit = a.suggestions.issues.find((i) => i.id === rule.id);
      return { count: hit?.count ?? 0, pct: hit?.pct ?? null };
    });
    let streak = 0;
    for (let i = perCohort.length - 1; i >= 0; i--) {
      if ((perCohort[i].pct ?? 0) > CHRONIC_THRESHOLD_PCT) streak++;
      else break;
    }
    return { id: rule.id, title: rule.title, perCohort, streak, chronic: streak >= CHRONIC_MIN_STREAK };
  });

  return {
    cohorts: sorted.map((a) => ({ id: a.cohortId, name: a.name, total: a.total })),
    sections,
    items,
    issues,
  };
}
