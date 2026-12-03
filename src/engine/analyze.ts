import { classifySuggestion, matchDepts, matchIssues, matchRedFlags, matchThemes } from './classify';
import { normalizeThaiText } from './normalize';
import type { FormProfile, ProfileItem, ProfileSection } from './profiles';
import { DEPT_RULES, IMPRESSION_THEMES, ISSUE_RULES, LOW_RESPONSE_RATE_PCT, RED_FLAG_RULES } from './rules';
import { itemStats, meanOfMeans, pct } from './stats';
import type { Cohort, ItemStats, ResponseRow, Status } from './types';

export interface ItemAnalysis {
  item: ProfileItem;
  all: ItemStats;
  student: ItemStats;
  staff: ItemStats;
  /** ค่าเฉลี่ยคณะทำงาน − นักศึกษา */
  gap: number | null;
}

export interface SectionAnalysis {
  section: ProfileSection;
  items: ItemAnalysis[];
  grandMean: number | null;
  studentMean: number | null;
  staffMean: number | null;
}

export interface GroupRate {
  status: Exclude<Status, 'unknown'>;
  label: string;
  responded: number;
  population: number;
  /** สัดส่วนในกลุ่มผู้ตอบ */
  share: number | null;
  /** อัตราการตอบกลับจริงเทียบยอดรายชื่อ */
  rate: number | null;
  missing: number | null;
  lowRate: boolean;
}

export interface FeedbackEntry {
  row: number;
  status: Status;
  text: string;
  norm: string;
  depts: string[];
  issues: string[];
}

export interface CountItem {
  id: string;
  label: string;
  count: number;
  pct: number | null;
}

export interface RedFlagHit {
  id: string;
  title: string;
  hint: string;
  hits: { row: number; status: Status; text: string }[];
}

export interface RankedItem {
  sectionTitle: string;
  label: string;
  mean: number;
}

export interface CohortAnalysis {
  cohortId: string;
  name: string;
  dateRange: string;
  /** จำนวนแถวในไฟล์ ก่อนตัดตามวิธีจัดการสถานะผิด */
  rawTotal: number;
  /** จำนวนแถวที่ใช้คำนวณจริง */
  total: number;
  counts: Record<Status, number>;
  populationTotal: number;
  overallRate: number | null;
  groups: GroupRate[];
  /** แถวที่เลือกสถานะผู้สังเกตการณ์ในรุ่นที่ไม่มีกลุ่มนี้ (ตามสถานะในไฟล์) */
  anomalies: ResponseRow[];
  sections: SectionAnalysis[];
  strengths: RankedItem[];
  weaknesses: RankedItem[];
  impressions: { written: number; themes: CountItem[] };
  suggestions: {
    blank: number;
    trivial: number;
    constructive: number;
    uncategorized: number;
    entries: FeedbackEntry[];
    depts: CountItem[];
    issues: CountItem[];
  };
  redFlags: RedFlagHit[];
}

export const STATUS_LABEL: Record<Status, string> = {
  student: 'นักศึกษาสอบภาคสนาม',
  staff: 'คณะทำงาน',
  observer: 'ผู้เข้าร่วมงาน/สังเกตการณ์',
  unknown: 'ไม่ระบุสถานะ',
};

/** ใช้วิธีจัดการสถานะผิดกับแถวข้อมูล คืนแถวที่ใช้คำนวณจริง */
export function effectiveRows(cohort: Cohort): { rows: ResponseRow[]; anomalies: ResponseRow[] } {
  const { population, anomalyMode } = cohort.settings;
  // ถือว่าผิดปกติเมื่อกรอกยอดรายชื่อแล้วและตั้งกลุ่มผู้สังเกตการณ์เป็น 0 เท่านั้น
  // รุ่นที่ยังไม่ได้กรอกยอดรายชื่อเลยยังตัดสินไม่ได้
  const configured = population.student + population.staff > 0;
  const anomalies = configured && population.observer === 0 ? cohort.rows.filter((r) => r.status === 'observer') : [];
  if (anomalies.length === 0 || anomalyMode === 'keep_overall') return { rows: cohort.rows, anomalies };
  const rows: ResponseRow[] = [];
  for (const r of cohort.rows) {
    if (r.status !== 'observer') rows.push(r);
    else if (anomalyMode === 'remap_staff') rows.push({ ...r, status: 'staff' });
    else if (anomalyMode === 'remap_student') rows.push({ ...r, status: 'student' });
    // exclude_all: ตัดออก
  }
  return { rows, anomalies };
}

export function analyzeCohort(cohort: Cohort, profile: FormProfile): CohortAnalysis {
  const { rows, anomalies } = effectiveRows(cohort);
  const total = rows.length;
  const counts: Record<Status, number> = { student: 0, staff: 0, observer: 0, unknown: 0 };
  for (const r of rows) counts[r.status]++;

  const pop = cohort.settings.population;
  const groups: GroupRate[] = (['student', 'staff', 'observer'] as const).map((status) => {
    const responded = counts[status];
    const population = pop[status];
    const rate = pct(responded, population);
    return {
      status,
      label: STATUS_LABEL[status],
      responded,
      population,
      share: pct(responded, total),
      rate,
      missing: population > 0 ? Math.max(population - responded, 0) : null,
      lowRate: rate !== null && rate < LOW_RESPONSE_RATE_PCT,
    };
  });
  const populationTotal = pop.student + pop.staff + pop.observer;

  const students = rows.filter((r) => r.status === 'student');
  const staff = rows.filter((r) => r.status === 'staff');

  const sections: SectionAnalysis[] = profile.sections.map((section) => {
    // หมวดที่ถามเฉพาะนักศึกษา คิดจากแถวนักศึกษาเท่านั้น
    const base = section.audience === 'student' ? students : rows;
    const items: ItemAnalysis[] = section.items.map((item) => {
      const all = itemStats(base.map((r) => r.scores[item.idx]));
      const st = itemStats(students.map((r) => r.scores[item.idx]));
      const sf = itemStats(staff.map((r) => r.scores[item.idx]));
      return {
        item,
        all,
        student: st,
        staff: sf,
        gap: st.mean !== null && sf.mean !== null ? sf.mean - st.mean : null,
      };
    });
    return {
      section,
      items,
      grandMean: meanOfMeans(items.map((i) => i.all.mean)),
      studentMean: meanOfMeans(items.map((i) => i.student.mean)),
      staffMean: meanOfMeans(items.map((i) => i.staff.mean)),
    };
  });

  const ranked: RankedItem[] = sections
    .flatMap((s) => s.items.map((i) => ({ sectionTitle: s.section.shortTitle, label: i.item.label, mean: i.all.mean })))
    .filter((x): x is RankedItem => x.mean !== null)
    .sort((a, b) => b.mean - a.mean);

  // ความประทับใจ
  const themeCount = new Map<string, number>();
  let written = 0;
  for (const r of rows) {
    if (classifySuggestion(r.impression) === 'blank') continue;
    written++;
    for (const id of matchThemes(normalizeThaiText(r.impression))) themeCount.set(id, (themeCount.get(id) ?? 0) + 1);
  }

  // ข้อเสนอแนะ
  let blank = 0;
  let trivial = 0;
  const entries: FeedbackEntry[] = [];
  const deptCount = new Map<string, number>();
  const issueCount = new Map<string, number>();
  const flagHits = new Map<string, RedFlagHit['hits']>();

  for (const r of rows) {
    const kind = classifySuggestion(r.suggestion);
    if (kind === 'blank') blank++;
    else if (kind === 'trivial') trivial++;
    else {
      const norm = normalizeThaiText(r.suggestion);
      const depts = matchDepts(norm);
      const issues = matchIssues(norm);
      for (const d of depts) deptCount.set(d, (deptCount.get(d) ?? 0) + 1);
      for (const i of issues) issueCount.set(i, (issueCount.get(i) ?? 0) + 1);
      entries.push({ row: r.row, status: r.status, text: r.suggestion, norm, depts, issues });
    }
    // ธงแดงตรวจจากทุกช่องข้อความ
    const texts = [r.suggestion, r.impression, ...r.comments].filter(Boolean);
    const seen = new Set<string>();
    for (const t of texts) {
      for (const id of matchRedFlags(normalizeThaiText(t))) {
        if (seen.has(id)) continue;
        seen.add(id);
        const list = flagHits.get(id) ?? [];
        list.push({ row: r.row, status: r.status, text: t });
        flagHits.set(id, list);
      }
    }
  }

  const constructive = entries.length;

  return {
    cohortId: cohort.id,
    name: cohort.name,
    dateRange: cohort.dateRange,
    rawTotal: cohort.rows.length,
    total,
    counts,
    populationTotal,
    overallRate: pct(total, populationTotal),
    groups,
    anomalies,
    sections,
    strengths: ranked.slice(0, 3),
    weaknesses: ranked.slice(-3).reverse(),
    impressions: {
      written,
      themes: IMPRESSION_THEMES.map((t) => {
        const count = themeCount.get(t.id) ?? 0;
        return { id: t.id, label: t.label, count, pct: pct(count, written, 1) };
      }).sort((a, b) => b.count - a.count),
    },
    suggestions: {
      blank,
      trivial,
      constructive,
      uncategorized: entries.filter((e) => e.depts.length === 0).length,
      entries,
      depts: DEPT_RULES.map((d) => {
        const count = deptCount.get(d.id) ?? 0;
        return { id: d.id, label: d.name, count, pct: pct(count, constructive, 1) };
      }),
      // ร้อยละของประเด็นคิดเทียบผู้ตอบทั้งหมด เพื่อเทียบข้ามรุ่นได้
      issues: ISSUE_RULES.map((i) => {
        const count = issueCount.get(i.id) ?? 0;
        return { id: i.id, label: i.title, count, pct: pct(count, total, 1) };
      }),
    },
    redFlags: RED_FLAG_RULES.filter((r) => flagHits.has(r.id)).map((r) => ({
      id: r.id,
      title: r.title,
      hint: r.hint,
      hits: flagHits.get(r.id)!,
    })),
  };
}
