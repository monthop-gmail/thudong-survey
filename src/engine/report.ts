import type { CohortAnalysis } from './analyze';
import { DEPT_RULES, ISSUE_RULES } from './rules';
import { fmt, fmtDelta } from './stats';
import type { Trend } from './trend';
import type { AgendaMeta, PlanRowEdit } from './types';

export interface PlanRow {
  id: string;
  phase: 'urgent' | 'mid';
  dept: string;
  issue: string;
  count: number;
  pct: number | null;
  action: string;
  kpi: string;
  owner: string;
  chronic: boolean;
}

const deptName = (id: string) => DEPT_RULES.find((d) => d.id === id)?.name ?? id;

/**
 * แผนปฏิบัติการจากประเด็นที่พบในรุ่นนี้
 * - ระยะกลาง: ประเด็นที่เป็นปัญหาเรื้อรังข้ามรุ่น (ควรลงทุนแก้ถาวร)
 * - ระยะเร่งด่วน: ประเด็นอื่นที่มีผู้สะท้อน เรียงตามจำนวน
 */
export function buildActionPlan(
  analysis: CohortAnalysis,
  trend: Trend | null,
  edits: Record<string, PlanRowEdit> = {},
): PlanRow[] {
  const chronicIds = new Set((trend?.issues ?? []).filter((i) => i.chronic).map((i) => i.id));
  const rows: PlanRow[] = [];
  for (const rule of ISSUE_RULES) {
    const hit = analysis.suggestions.issues.find((i) => i.id === rule.id);
    if (!hit || hit.count === 0) continue;
    const chronic = chronicIds.has(rule.id);
    const edit = edits[rule.id] ?? {};
    rows.push({
      id: rule.id,
      phase: chronic ? 'mid' : 'urgent',
      dept: deptName(rule.dept),
      issue: rule.title,
      count: hit.count,
      pct: hit.pct,
      action: edit.action ?? rule.action,
      kpi: edit.kpi ?? rule.kpi,
      owner: edit.owner ?? '',
      chronic,
    });
  }
  return rows.sort((a, b) => (a.phase === b.phase ? b.count - a.count : a.phase === 'urgent' ? -1 : 1));
}

export const EMPTY_AGENDA_META: AgendaMeta = { date: '', time: '', place: '', chair: '', deadline: '' };

const blank = (s: string, placeholder: string) => (s.trim() ? s.trim() : `[${placeholder}]`);

export function buildAgendaText(analysis: CohortAnalysis, plan: PlanRow[], meta: AgendaMeta): string {
  const a = analysis;
  const L: string[] = [];
  L.push(`การประชุมสรุปผลและถอดบทเรียนการจัดสอบภาคสนามธุดงค์ รุ่น ${a.name}`);
  L.push(`วันและเวลา: ${blank(meta.date, 'วันที่')} เวลา ${blank(meta.time, 'เวลา')} น.`);
  L.push(`สถานที่ประชุม: ${blank(meta.place, 'สถานที่')}`);
  L.push(`ประธานที่ประชุม: ${blank(meta.chair, 'ชื่อประธานการประชุม')}`);
  L.push('');
  L.push('วาระที่ 1: เรื่องที่ประธานแจ้งให้ทราบ');
  const rateText = a.overallRate !== null ? ` จากยอดรายชื่อ ${a.populationTotal} คน (อัตราการตอบกลับ ${fmt(a.overallRate)}%)` : '';
  L.push(`- ผู้ตอบแบบประเมิน ${a.total} คน${rateText}${a.dateRange ? ` เก็บข้อมูลช่วง ${a.dateRange}` : ''}`);
  for (const g of a.groups) {
    if (g.responded === 0 && g.population === 0) continue;
    const rate = g.rate !== null ? ` จากรายชื่อ ${g.population} คน (ตอบกลับ ${fmt(g.rate)}%)` : '';
    L.push(`  - ${g.label}: ${g.responded} คน${rate}${g.lowRate ? ' — อัตราตอบกลับต่ำ ควรติดตามเพิ่มในรุ่นถัดไป' : ''}`);
  }
  if (a.anomalies.length > 0) {
    L.push(`  - พบ ${a.anomalies.length} รายการเลือกสถานะผู้สังเกตการณ์ในรุ่นที่ไม่มีกลุ่มนี้ ควรปรับตัวเลือกในแบบฟอร์มรุ่นถัดไป`);
  }
  if (a.impressions.written > 0) {
    const top = a.impressions.themes.filter((t) => t.count > 0).slice(0, 3);
    L.push(`- ความประทับใจสูงสุด (จากผู้เขียน ${a.impressions.written} คน): ${top.map((t) => `${t.label} (${fmt(t.pct, 1)}%)`).join(', ')}`);
  }
  L.push('');
  L.push('วาระที่ 2: รับรองสรุปผลคะแนนประเมินรายด้าน (เต็ม 5.00)');
  for (const s of a.sections) {
    const withMean = s.items.filter((i) => i.all.mean !== null);
    if (withMean.length === 0) continue;
    const best = withMean.reduce((x, y) => (y.all.mean! > x.all.mean! ? y : x));
    const worst = withMean.reduce((x, y) => (y.all.mean! < x.all.mean! ? y : x));
    L.push(`- ${s.section.title}: เฉลี่ย ${fmt(s.grandMean)} | สูงสุด ${best.item.label} (${fmt(best.all.mean)}) | ควรพัฒนา ${worst.item.label} (${fmt(worst.all.mean)})`);
  }
  L.push('');
  L.push(`วาระที่ 3: พิจารณาแนวทางแก้ไขรายฝ่ายงาน (จากข้อเสนอแนะเชิงพัฒนา ${a.suggestions.constructive} รายการ)`);
  if (a.redFlags.length > 0) {
    L.push(`- ประเด็นความปลอดภัยที่ต้องพิจารณาก่อน: ${a.redFlags.map((f) => `${f.title} (${f.hits.length} รายการ)`).join(', ')}`);
  }
  plan.forEach((p, i) => {
    L.push(`- 3.${i + 1} ${p.issue} — ${p.dept} (${p.count} รายการ${p.chronic ? ', ปัญหาเรื้อรังข้ามรุ่น' : ''})`);
    L.push(`  แนวทาง: ${p.action}`);
  });
  if (plan.length === 0) L.push('- ไม่พบประเด็นที่เข้าเกณฑ์จากคำสำคัญ ให้พิจารณาจากข้อความจริงในแท็บข้อเสนอแนะ');
  L.push('');
  L.push('วาระที่ 4: มอบหมายผู้รับผิดชอบและกรอบเวลา');
  plan.forEach((p) => L.push(`- ${p.issue}: ผู้รับผิดชอบ ${blank(p.owner, 'ผู้รับผิดชอบ')}`));
  L.push(`- กำหนดส่งแผนปฏิบัติการรายฝ่ายภายใน ${blank(meta.deadline, 'วันที่กำหนดส่ง')}`);
  return L.join('\n');
}

export interface Slide {
  no: number;
  title: string;
  content: string;
}

export function buildSlides(analysis: CohortAnalysis, plan: PlanRow[], trend: Trend | null): Slide[] {
  const a = analysis;
  const purpose = a.sections.flatMap((s) => s.items).find((i) => i.item.key === 'a6');
  const depts = [...a.suggestions.depts].sort((x, y) => y.count - x.count).slice(0, 3);
  const gaps = a.sections
    .flatMap((s) => s.items)
    .filter((i) => i.gap !== null)
    .sort((x, y) => x.gap! - y.gap!)
    .slice(0, 2);
  const urgent = plan.filter((p) => p.phase === 'urgent').slice(0, 4);
  const mid = plan.filter((p) => p.phase === 'mid').slice(0, 4);
  const trendLine =
    trend && trend.cohorts.length > 1
      ? trend.sections.map((s) => `${s.label.replace(/^ด้านที่ \d: /, '')} ${fmtDelta(s.deltaPrev)}`).join(', ')
      : 'ยังมีข้อมูลรุ่นเดียว';
  const slides: Omit<Slide, 'no'>[] = [
    {
      title: `สรุปผลประเมินสอบภาคสนามธุดงค์ รุ่น ${a.name}`,
      content: `ผู้ตอบ ${a.total} คน${a.overallRate !== null ? ` (ตอบกลับ ${fmt(a.overallRate)}%)` : ''}${purpose?.all.top2 != null ? ` | บรรลุวัตถุประสงค์ระดับมาก–มากที่สุด ${fmt(purpose.all.top2, 1)}%` : ''}`,
    },
    {
      title: 'ภาพรวมคะแนนเฉลี่ยรายด้าน (เต็ม 5.00)',
      content: a.sections.map((s) => `${s.section.shortTitle} ${fmt(s.grandMean)}`).join(' | '),
    },
    {
      title: 'จุดแข็งและความประทับใจสูงสุด',
      content: `คะแนนสูงสุด: ${a.strengths.map((s) => `${s.label} (${fmt(s.mean)})`).join(', ')} | ประทับใจ: ${a.impressions.themes.filter((t) => t.count > 0).slice(0, 2).map((t) => t.label).join(', ') || '–'}`,
    },
    {
      title: 'เปรียบเทียบมุมมอง: นักศึกษา เทียบกับ คณะทำงาน',
      content: gaps.length ? `ส่วนต่างมากที่สุด: ${gaps.map((g) => `${g.item.label} (${fmtDelta(g.gap)})`).join(', ')}` : 'ไม่มีข้อมูลคณะทำงานเพียงพอ',
    },
    {
      title: `สถิติข้อเสนอแนะเชิงพัฒนา ${a.suggestions.constructive} รายการ`,
      content: depts.map((d) => `${d.label} ${d.count} (${fmt(d.pct, 1)}%)`).join(' | '),
    },
    {
      title: 'แผนปฏิบัติการระยะเร่งด่วน',
      content: urgent.length ? urgent.map((p) => p.issue).join(' | ') : 'ไม่มีประเด็นเร่งด่วนจากคำสำคัญ',
    },
    {
      title: 'ปัญหาเรื้อรังข้ามรุ่นและแนวโน้ม',
      content: `${mid.length ? mid.map((p) => p.issue).join(' | ') : 'ยังไม่พบปัญหาเรื้อรังข้ามรุ่น'} | แนวโน้มเทียบรุ่นก่อน: ${trendLine}`,
    },
    {
      title: 'มติที่ประชุมและการมอบหมายผู้รับผิดชอบ',
      content: 'ตารางผู้รับผิดชอบรายฝ่าย และกำหนดวันติดตามผล',
    },
  ];
  return slides.map((s, i) => ({ no: i + 1, ...s }));
}

const mdCell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const mdTable = (head: string[], rows: string[][]) =>
  [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(mdCell).join(' | ')} |`)].join('\n');

export function buildFullMarkdown(
  analysis: CohortAnalysis,
  plan: PlanRow[],
  agendaText: string,
  slides: Slide[],
  trend: Trend | null,
): string {
  const a = analysis;
  const out: string[] = [];
  out.push(`# สรุปผลประเมินและวาระการประชุมถอดบทเรียน สอบภาคสนามธุดงค์ รุ่น ${a.name}`, '');

  out.push('## ส่วนที่ 1: ร่างวาระการประชุม', '', agendaText, '');

  out.push('## ส่วนที่ 2: สถิติคะแนนประเมิน', '');
  out.push(
    mdTable(
      ['กลุ่มผู้ประเมิน', 'ตอบ (คน)', 'ยอดรายชื่อ', 'สัดส่วนผู้ตอบ', 'อัตราตอบกลับ'],
      a.groups.map((g) => [g.label, String(g.responded), g.population ? String(g.population) : '–', `${fmt(g.share)}%`, g.rate !== null ? `${fmt(g.rate)}%` : '–']),
    ),
    '',
  );
  for (const s of a.sections) {
    out.push(`### ${s.section.title} (เฉลี่ย ${fmt(s.grandMean)})`, '');
    const showGap = s.section.audience === 'all';
    out.push(
      mdTable(
        ['หัวข้อ', 'N', 'ค่าเฉลี่ย', 'SD', 'มาก–มากที่สุด', ...(showGap ? ['นศ.', 'คณะทำงาน', 'ส่วนต่าง'] : [])],
        s.items.map((i) => [
          i.item.label,
          String(i.all.n),
          fmt(i.all.mean),
          fmt(i.all.sd),
          i.all.top2 !== null ? `${fmt(i.all.top2, 1)}%` : '–',
          ...(showGap ? [fmt(i.student.mean), fmt(i.staff.mean), fmtDelta(i.gap)] : []),
        ]),
      ),
      '',
    );
  }

  out.push('## ส่วนที่ 3: ข้อเสนอแนะและแผนปฏิบัติการ', '');
  out.push(
    `ข้อเสนอแนะเชิงพัฒนา ${a.suggestions.constructive} รายการ (เว้นว่าง ${a.suggestions.blank}, ไม่มีข้อเสนอแนะ/ชมเชย ${a.suggestions.trivial}) — ผู้ตอบ 1 คนอาจเสนอมากกว่า 1 ฝ่าย`,
    '',
  );
  out.push(mdTable(['ฝ่ายงาน', 'จำนวน', 'ร้อยละ'], a.suggestions.depts.map((d) => [d.label, String(d.count), `${fmt(d.pct, 1)}%`])), '');
  if (a.redFlags.length) {
    out.push('**ประเด็นความปลอดภัยและสุขภาพ**', '');
    for (const f of a.redFlags) out.push(`- ${f.title}: ${f.hits.length} รายการ — ${f.hint}`);
    out.push('');
  }
  for (const [phase, title] of [['urgent', 'ระยะเร่งด่วน'], ['mid', 'ระยะกลาง (ปัญหาเรื้อรังข้ามรุ่น)']] as const) {
    const rows = plan.filter((p) => p.phase === phase);
    if (!rows.length) continue;
    out.push(`### แผนปฏิบัติการ${title}`, '');
    out.push(
      mdTable(
        ['ฝ่ายงาน', 'ประเด็น', 'จำนวน', 'แนวทาง', 'เป้าหมาย', 'ผู้รับผิดชอบ'],
        rows.map((p) => [p.dept, p.issue, String(p.count), p.action, p.kpi, p.owner || '–']),
      ),
      '',
    );
  }

  if (trend && trend.cohorts.length > 1) {
    out.push('## ส่วนที่ 4: แนวโน้มเทียบหลายรุ่น', '');
    out.push(
      mdTable(
        ['ด้าน', ...trend.cohorts.map((c) => `รุ่น ${c.name}`), 'เทียบรุ่นก่อน'],
        trend.sections.map((s) => [s.label, ...s.values.map((v) => fmt(v)), fmtDelta(s.deltaPrev)]),
      ),
      '',
    );
    out.push(
      mdTable(
        ['ประเด็นปัญหา', ...trend.cohorts.map((c) => `รุ่น ${c.name}`), 'สถานะ'],
        trend.issues.map((i) => [i.title, ...i.perCohort.map((p) => `${p.count} (${fmt(p.pct, 1)}%)`), i.chronic ? 'เรื้อรังข้ามรุ่น' : '–']),
      ),
      '',
    );
  }

  out.push(`## ส่วนที่ ${trend && trend.cohorts.length > 1 ? 5 : 4}: โครงร่างสไลด์นำเสนอ`, '');
  out.push(mdTable(['สไลด์', 'หัวข้อ', 'เนื้อหา'], slides.map((s) => [String(s.no), s.title, s.content])), '');
  return out.join('\n');
}
