import { describe, expect, it } from 'vitest';
import { analyzeCohort } from '../src/engine/analyze';
import { classifySuggestion, matchDepts, matchIssues, matchRedFlags } from '../src/engine/classify';
import { normalizeThaiText } from '../src/engine/normalize';
import { detectProfile, detectSlashOrder, ImportError, parseGrid, parseLikert, parseStatus, parseTimestamp, pickSheet } from '../src/engine/parse';
import { WP_THUDONG_32 as P, WP_THUDONG_65, WP_THUDONG_66_1, type FormProfile } from '../src/engine/profiles';
import { buildActionPlan, buildAgendaText, buildFullMarkdown, buildSlides, EMPTY_AGENDA_META } from '../src/engine/report';
import { generateSampleGrid, SAMPLE_SPECS } from '../src/engine/sample';
import { itemStats, round } from '../src/engine/stats';
import { cohortSortKey, computeTrend } from '../src/engine/trend';
import type { AnomalyMode, Cohort } from '../src/engine/types';

function cohortFromGrid(name: string, grid: unknown[][], population = { student: 0, staff: 0, observer: 0 }, anomalyMode: AnomalyMode = 'keep_overall'): Cohort {
  const parsed = parseGrid(grid, P);
  return {
    id: name,
    name,
    dateRange: parsed.dateRange,
    profileId: P.id,
    sourceName: 'test',
    importedAt: '2026-01-01T00:00:00',
    settings: { population, anomalyMode },
    rows: parsed.rows,
  };
}

/** สร้างแถวคำตอบ 32 คอลัมน์แบบกำหนดเอง */
function row(status: string, opts: { level?: string; sat?: string; suggestion?: string; impression?: string; ts?: string } = {}): string[] {
  const r: string[] = new Array(32).fill('');
  r[0] = opts.ts ?? '29/11/2026, 10:40:35';
  r[1] = status;
  if (status === 'นักศึกษาสอบภาคสนาม') {
    for (const i of [2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16]) r[i] = opts.level ?? 'มาก';
  }
  for (let i = 18; i <= 29; i++) r[i] = opts.sat ?? 'พอใจมาก';
  r[30] = opts.impression ?? '';
  r[31] = opts.suggestion ?? '';
  return r;
}

const HEADER = new Array(32).fill('หัวข้อ').map((h, i) => (i === 0 ? 'ประทับเวลา' : i === 1 ? 'โปรดระบุสถานะของท่าน' : `${h} ${i}`));

describe('normalizeThaiText', () => {
  it('รวมสระอำแยกส่วนและสลับตำแหน่งวรรณยุกต์', () => {
    const target = 'ห้องน้ำ';
    expect(normalizeThaiText('ห้องนํ้า')).toBe(target); // นิคหิต + ไม้โท + สระอา
    expect(normalizeThaiText('ห้องน้ํา')).toBe(target); // ไม้โท + นิคหิต + สระอา
    expect(normalizeThaiText('ห้องนำ้')).toBe(target); // สระอำ + ไม้โท (นำ้)
    expect(normalizeThaiText('คํา')).toBe('คำ');
  });

  it('แก้คำสะกดคลาดเคลื่อนที่พบบ่อย', () => {
    expect(normalizeThaiText('หอ้งน้ำ')).toBe('ห้องน้ำ');
    for (const w of ['เต้นท์', 'เต๊นท์', 'เค้นท์']) expect(normalizeThaiText(w)).toBe('เต็นท์');
    expect(normalizeThaiText('เต็นท์')).toBe('เต็นท์');
    expect(normalizeThaiText('รสชาด สุขขา สถาณที่')).toBe('รสชาติ สุขา สถานที่');
    expect(normalizeThaiText('ชาตไฟ ปลักไฟ')).toBe('ชาร์จ ปลั๊กไฟ');
  });

  it('ยุบช่องว่างและคงข้อความปกติไว้', () => {
    expect(normalizeThaiText('  อาหาร   อร่อย \n')).toBe('อาหาร อร่อย');
    expect(normalizeThaiText('')).toBe('');
  });
});

describe('parse helpers', () => {
  it('แปลงมาตรวัด 5 ระดับทั้งสองแบบ', () => {
    expect(parseLikert('มากที่สุด')).toBe(5);
    expect(parseLikert('น้อยที่สุด')).toBe(1);
    expect(parseLikert('พอใจมากที่สุด')).toBe(5);
    expect(parseLikert('พอใจปานกลาง')).toBe(3);
    expect(parseLikert(' พอใจ น้อย ')).toBe(2);
    expect(parseLikert('')).toBeNull();
    expect(parseLikert('ไม่แน่ใจ')).toBeNull();
    expect(parseLikert(4)).toBe(4);
  });

  it('อ่านสถานะผู้ตอบ รวมคำสะกดสองแบบของผู้สังเกตการณ์', () => {
    expect(parseStatus('นักศึกษาสอบภาคสนาม')).toBe('student');
    expect(parseStatus('คณะทำงาน')).toBe('staff');
    expect(parseStatus('ผู้เข้าร่วมงาน/สังเกตุการณ์')).toBe('observer');
    expect(parseStatus('ผู้เข้าร่วมงาน/สังเกตการณ์')).toBe('observer');
    expect(parseStatus('โปรดระบุสถานะของท่าน')).toBe('unknown');
  });

  it('อ่านประทับเวลาสองรูปแบบและปี พ.ศ.', () => {
    expect(parseTimestamp('2024-12-09 08:05:01')).toBe('2024-12-09T08:05:01');
    expect(parseTimestamp('29/11/2026, 9:40:35')).toBe('2026-11-29T09:40:35');
    expect(parseTimestamp('29/11/2569 9:40:35')).toBe('2026-11-29T09:40:35');
    expect(parseTimestamp('Timestamp')).toBeNull();
  });
});

describe('parseGrid', () => {
  it('อ่านตามลำดับคอลัมน์ ไม่ขึ้นกับภาษาหัวตาราง', () => {
    const th = parseGrid([HEADER, row('นักศึกษาสอบภาคสนาม'), row('คณะทำงาน')], P);
    const en = parseGrid([['Timestamp', ...HEADER.slice(1)], row('นักศึกษาสอบภาคสนาม', { ts: '2024-12-09 10:00:00' })], P);
    expect(th.hasHeader).toBe(true);
    expect(th.rows).toHaveLength(2);
    expect(th.rows[0].row).toBe(2);
    expect(en.rows[0].iso).toBe('2024-12-09T10:00:00');
    expect(th.dateRange).toBe('29 พ.ย. 2569');
  });

  it('ไม่มีหัวตารางก็อ่านได้ และข้ามแถวว่าง', () => {
    const r = parseGrid([row('คณะทำงาน'), new Array(32).fill(''), row('นักศึกษาสอบภาคสนาม')], P);
    expect(r.hasHeader).toBe(false);
    expect(r.rows.map((x) => x.row)).toEqual([1, 3]);
  });

  it('แจ้งเตือนเมื่อจำนวนคอลัมน์ไม่ถึงโครงสร้างมาตรฐาน', () => {
    expect(() => parseGrid([['a', 'b', 'c'], ['1', '2', '3']], P)).toThrow(ImportError);
  });

  it('เลือกแผ่นงานหลัก 32 คอลัมน์ ข้ามแผ่นสรุปย่อย', () => {
    const main = { sheet: 'การตอบแบบฟอร์ม 1', data: [HEADER, row('คณะทำงาน')] };
    const pivot = { sheet: 'Pivot Table 1', data: [['a', 'b']] };
    const tagged = { sheet: '4_1', data: [[...HEADER, 'tags', 'ฝ่าย']] };
    const picked = pickSheet([pivot, tagged, main]);
    expect(picked.sheet.sheet).toBe('การตอบแบบฟอร์ม 1');
    expect(picked.profile.id).toBe(P.id);
    expect(() => pickSheet([pivot])).toThrow(ImportError);
  });
});

describe('itemStats', () => {
  it('คำนวณค่าเฉลี่ย SD (หาร N-1) และ Top-2 Box', () => {
    const s = itemStats([5, 5, 4, 3, null, undefined]);
    expect(s.n).toBe(4);
    expect(s.mean).toBe(4.25);
    expect(round(s.sd!, 4)).toBe(0.9574);
    expect(s.dist).toEqual([0, 0, 1, 1, 2]);
    expect(s.top2).toBe(75);
  });

  it('ไม่มีคำตอบคืนค่า null ไม่หารด้วยศูนย์', () => {
    expect(itemStats([null]).mean).toBeNull();
    expect(itemStats([4]).sd).toBeNull();
  });
});

describe('classify', () => {
  it('แยกคำตอบว่าง / ไม่มีข้อเสนอแนะ / ข้อเสนอเชิงพัฒนา', () => {
    expect(classifySuggestion('')).toBe('blank');
    expect(classifySuggestion('   ')).toBe('blank');
    for (const t of ['-', '_', '.', 'ไม่มี', 'ไม่มีครับ', 'ไม่มีค่ะ', 'ดีมากแล้วค่ะ', 'ดีอยู่แล้ว', 'ขอบคุณทุกท่าน อนุโมทนาสาธุ']) {
      expect(classifySuggestion(t), t).toBe('trivial');
    }
    for (const t of ['ห้องน้ำไม่พอ', 'อยากให้เพิ่มเวลาพัก', 'อาหารดีแต่น้อยไป']) {
      expect(classifySuggestion(t), t).toBe('constructive');
    }
  });

  it('จัดหมวดได้หลายฝ่ายต่อหนึ่งข้อความ และจับคำสะกดผิดได้', () => {
    const n = normalizeThaiText('ห้องนำ้ไม่พอ และเต้นท์ชิดกันเกินไป');
    expect(matchDepts(n)).toEqual(expect.arrayContaining(['restroom', 'tent']));
    expect(matchIssues(n)).toEqual(expect.arrayContaining(['toilet_shortage', 'tent_noise']));
  });

  it('ไม่จับคำสั้นที่ซ้อนอยู่ในคำอื่น', () => {
    expect(matchDepts(normalizeThaiText('ตามเป้าหมายของงาน'))).toEqual([]);
    expect(matchDepts(normalizeThaiText('ดุจญาติมิตร'))).toEqual([]);
    expect(matchDepts(normalizeThaiText('หมอนไม่มี'))).toEqual([]);
  });

  it('ตรวจจับธงแดงด้านสุขภาพและความปลอดภัย', () => {
    expect(matchRedFlags(normalizeThaiText('อาหารมีกลิ่นบูด ท้องเสียกลางดึก'))).toEqual(['food_safety']);
    expect(matchRedFlags(normalizeThaiText('เจ้าหน้าที่ถูกสุนัขกัด'))).toEqual(['animal']);
    expect(matchRedFlags(normalizeThaiText('ทุกอย่างดี'))).toEqual([]);
  });
});

describe('analyzeCohort', () => {
  const grid = [
    HEADER,
    row('นักศึกษาสอบภาคสนาม', { level: 'มากที่สุด', sat: 'พอใจมากที่สุด', suggestion: 'ห้องน้ำไม่พอ' }),
    row('นักศึกษาสอบภาคสนาม', { level: 'มาก', sat: 'พอใจมาก', suggestion: 'ไม่มี' }),
    row('นักศึกษาสอบภาคสนาม', { level: 'ปานกลาง', sat: 'พอใจปานกลาง', impression: 'พี่เลี้ยงดูแลดี' }),
    row('คณะทำงาน', { sat: 'พอใจปานกลาง', suggestion: 'อาหารบูด มีคนท้องเสีย' }),
    row('ผู้เข้าร่วมงาน/สังเกตการณ์', { sat: 'พอใจน้อย', suggestion: 'ห้องสุขาชายน้อยไปครับ' }),
  ];
  const pop = { student: 4, staff: 10, observer: 0 };

  it('นับผู้ตอบ อัตราตอบกลับ และเตือนกลุ่มที่ตอบต่ำกว่า 40%', () => {
    const a = analyzeCohort(cohortFromGrid('t', grid, pop), P);
    expect(a.total).toBe(5);
    expect(a.counts).toMatchObject({ student: 3, staff: 1, observer: 1 });
    const student = a.groups.find((g) => g.status === 'student')!;
    const staff = a.groups.find((g) => g.status === 'staff')!;
    expect(student.rate).toBe(75);
    expect(student.share).toBe(60);
    expect(student.missing).toBe(1);
    expect(staff.rate).toBe(10);
    expect(staff.lowRate).toBe(true);
    expect(a.overallRate).toBe(round((5 / 14) * 100));
  });

  it('หมวดความรู้/คุณธรรมคิดเฉพาะนักศึกษา ไม่นับเซลล์ว่างเป็นตัวหาร', () => {
    const a = analyzeCohort(cohortFromGrid('t', grid, pop), P);
    const knowledge = a.sections[0];
    expect(knowledge.items[0].all.n).toBe(3);
    expect(knowledge.grandMean).toBe(4);
    const activity = a.sections[2];
    expect(activity.items[0].all.n).toBe(5);
    // (5 + 4 + 3 + 3 + 2) / 5
    expect(activity.grandMean).toBeCloseTo(3.4, 10);
    // คณะทำงาน 3 − นักศึกษา 4
    expect(activity.items[0].gap).toBeCloseTo(-1, 10);
  });

  it('วิธีจัดการสถานะผิดทั้ง 4 โหมดเปลี่ยนผลคำนวณตามที่ตั้ง', () => {
    const by = (mode: AnomalyMode) => analyzeCohort(cohortFromGrid('t', grid, pop, mode), P);
    expect(by('keep_overall').anomalies).toHaveLength(1);
    expect(by('keep_overall').sections[2].items[0].staff.n).toBe(1);
    expect(by('remap_staff').counts.staff).toBe(2);
    expect(by('remap_staff').sections[2].items[0].staff.mean).toBe(2.5);
    expect(by('remap_student').counts.student).toBe(4);
    // แถวที่ย้ายมาไม่มีคะแนนหมวดความรู้ จึงไม่เพิ่มตัวหาร
    expect(by('remap_student').sections[0].items[0].all.n).toBe(3);
    expect(by('exclude_all').total).toBe(4);
    expect(by('exclude_all').rawTotal).toBe(5);
    expect(by('exclude_all').sections[2].grandMean).toBeCloseTo(3.75, 10);
  });

  it('รุ่นที่มีผู้สังเกตการณ์จริงไม่ถือเป็นข้อมูลผิดปกติ', () => {
    const a = analyzeCohort(cohortFromGrid('t', grid, { ...pop, observer: 2 }, 'exclude_all'), P);
    expect(a.anomalies).toHaveLength(0);
    expect(a.total).toBe(5);
  });

  it('ยังไม่กรอกยอดรายชื่อ ยังไม่ตัดสินว่าเป็นข้อมูลผิดปกติ', () => {
    const a = analyzeCohort(cohortFromGrid('t', grid, { student: 0, staff: 0, observer: 0 }, 'exclude_all'), P);
    expect(a.anomalies).toHaveLength(0);
    expect(a.total).toBe(5);
    expect(a.overallRate).toBeNull();
  });

  it('สรุปข้อเสนอแนะ หมวดฝ่าย และธงแดง', () => {
    const a = analyzeCohort(cohortFromGrid('t', grid, pop), P);
    expect(a.suggestions).toMatchObject({ blank: 1, trivial: 1, constructive: 3 });
    expect(a.suggestions.depts.find((d) => d.id === 'restroom')!.count).toBe(2);
    expect(a.suggestions.issues.find((i) => i.id === 'toilet_shortage')!.pct).toBe(40);
    expect(a.redFlags.map((f) => f.id)).toEqual(['food_safety']);
    expect(a.impressions.written).toBe(1);
    expect(a.impressions.themes[0].id).toBe('team');
  });
});

describe('ข้อมูลตัวอย่างสังเคราะห์ → parser → วิเคราะห์ → รายงาน', () => {
  const cohorts = SAMPLE_SPECS.map((s) => cohortFromGrid(s.name, generateSampleGrid(s), s.population));
  const analyses = cohorts.map((c) => analyzeCohort(c, P));

  it('สร้างซ้ำได้ผลเดิมและจำนวนแถวตรงตามสเปก', () => {
    SAMPLE_SPECS.forEach((s, i) => {
      expect(analyses[i].total).toBe(s.students + s.staff + s.observers);
      expect(analyses[i].counts.student).toBe(s.students);
    });
    expect(generateSampleGrid(SAMPLE_SPECS[0])).toEqual(generateSampleGrid(SAMPLE_SPECS[0]));
    for (const a of analyses) for (const s of a.sections) expect(s.grandMean).toBeGreaterThan(3);
  });

  it('เรียงรุ่นและคำนวณแนวโน้มข้ามรุ่น', () => {
    expect(cohortSortKey('66/2')).toBeGreaterThan(cohortSortKey('66/1'));
    expect(cohortSortKey('67/1')).toBeGreaterThan(cohortSortKey('66-2'));
    expect(cohortSortKey('65')).toBeLessThan(cohortSortKey('66/1'));
    const trend = computeTrend([analyses[2], analyses[0], analyses[1]]);
    expect(trend.cohorts.map((c) => c.name)).toEqual(SAMPLE_SPECS.map((s) => s.name));
    expect(trend.items).toHaveLength(26);
    const k1 = trend.items.find((i) => i.key === 'k1')!;
    expect(k1.deltaPrev).toBeCloseTo(k1.values[2]! - k1.values[1]!, 10);
    expect(k1.deltaFirst).toBeCloseTo(k1.values[2]! - k1.values[0]!, 10);
    const toilet = trend.issues.find((i) => i.id === 'toilet_shortage')!;
    expect(toilet.chronic).toBe(true);
    expect(toilet.streak).toBe(3);
  });

  it('รุ่นเดียวยังไม่ถือว่าเรื้อรัง', () => {
    expect(computeTrend([analyses[0]]).issues.every((i) => !i.chronic)).toBe(true);
  });

  it('สร้างแผนปฏิบัติการ วาระ สไลด์ และ Markdown ครบ', () => {
    const trend = computeTrend(analyses);
    const a = analyses[2];
    const plan = buildActionPlan(a, trend, { toilet_shortage: { owner: 'ฝ่ายสถานที่' } });
    expect(plan.find((p) => p.id === 'toilet_shortage')).toMatchObject({ phase: 'mid', owner: 'ฝ่ายสถานที่', chronic: true });
    expect(plan.some((p) => p.phase === 'urgent')).toBe(true);
    const agenda = buildAgendaText(a, plan, EMPTY_AGENDA_META);
    expect(agenda).toContain('วาระที่ 4');
    expect(agenda).toContain('[วันที่]');
    expect(agenda).toContain(String(a.total));
    const slides = buildSlides(a, plan, trend);
    expect(slides).toHaveLength(8);
    const md = buildFullMarkdown(a, plan, agenda, slides, trend);
    expect(md).toContain('## ส่วนที่ 5: โครงร่างสไลด์นำเสนอ');
    expect(md).toContain('| ฝ่ายงาน | จำนวน | ร้อยละ |');
    expect(a.redFlags.some((f) => f.id === 'food_safety')).toBe(true);
  });
});

/** สร้างตารางดิบตามโปรไฟล์ใดก็ได้ (หัวตาราง + แถวคำตอบ) */
function gridFor(profile: FormProfile, people: { status: string; score: number; suggestion?: string }[], ts = (i: number) => `12/${11 + (i % 2)}/2023 8:${String(10 + i).padStart(2, '0')}:47`): string[][] {
  const LEVEL = ['น้อยที่สุด', 'น้อย', 'ปานกลาง', 'มาก', 'มากที่สุด'];
  const width = profile.minColumns + 3;
  const header: string[] = new Array(width).fill('');
  header[profile.timestampIdx] = 'Timestamp';
  header[profile.statusIdx] = 'โปรดระบุสถานะของท่าน';
  for (const s of profile.sections) for (const it of s.items) header[it.idx] = it.label;
  header[profile.impressionIdx] = 'สิ่งที่ประทับใจมากที่สุด';
  header[profile.suggestionIdx] = 'สิ่งที่ควรปรับปรุง/ข้อเสนอแนะ';
  const rows = people.map((p, i) => {
    const r: string[] = new Array(width).fill('');
    r[profile.timestampIdx] = ts(i);
    r[profile.statusIdx] = p.status;
    for (const s of profile.sections) {
      if (s.audience === 'student' && p.status !== 'นักศึกษาสอบภาคสนาม') continue;
      for (const it of s.items) r[it.idx] = (s.scale === 'satisfaction' ? 'พอใจ' : '') + LEVEL[p.score - 1];
    }
    r[profile.impressionIdx] = i % 2 ? 'พี่เลี้ยงดูแลดี' : '';
    r[profile.suggestionIdx] = p.suggestion ?? '';
    return r;
  });
  return [header, ...rows];
}

const PEOPLE = [
  { status: 'นักศึกษาสอบภาคสนาม', score: 5, suggestion: 'ห้องน้ำไม่พอ' },
  { status: 'นักศึกษาสอบภาคสนาม', score: 4 },
  { status: 'นักศึกษาสอบภาคสนาม', score: 3, suggestion: 'ไม่มี' },
  { status: 'คณะทำงาน', score: 4 },
  { status: 'ผู้เข้าร่วมงาน/สังเกตุการณ์', score: 2 },
];

describe('ฟอร์มรุ่นเก่า (65, 66/1) และการตรวจจับโปรไฟล์', () => {
  const g32 = gridFor(P, PEOPLE);
  const g661 = gridFor(WP_THUDONG_66_1, PEOPLE);
  const g65 = gridFor(WP_THUDONG_65, PEOPLE);

  it('ตรวจจับโปรไฟล์จากเนื้อหาได้ถูกทั้งสามฟอร์ม', () => {
    expect(detectProfile(g32)?.id).toBe(P.id);
    expect(detectProfile(g661)?.id).toBe(WP_THUDONG_66_1.id);
    expect(detectProfile(g65)?.id).toBe(WP_THUDONG_65.id);
    expect(detectProfile([['a', 'b', 'c'], ['1', '2', '3']])).toBeNull();
  });

  it('ไฟล์ 66/2 ที่มีคอลัมน์ว่างต่อท้ายยังเป็นฟอร์มมาตรฐาน', () => {
    const wide = g32.map((r) => [...r, '', '', '']);
    expect(detectProfile(wide)?.id).toBe(P.id);
  });

  it('ข้อมูลตัวอย่างสังเคราะห์ถูกตรวจเป็นฟอร์มมาตรฐาน', () => {
    for (const spec of SAMPLE_SPECS) expect(detectProfile(generateSampleGrid(spec))?.id).toBe(P.id);
  });

  it('ฟอร์ม 66/1 เรียงคอลัมน์ต่างกันแต่ได้ผลเท่าฟอร์มมาตรฐาน', () => {
    const analyze = (grid: string[][], profile: FormProfile) => {
      const parsed = parseGrid(grid, profile);
      return analyzeCohort({ id: 'x', name: 'x', dateRange: '', profileId: profile.id, sourceName: '', importedAt: '', settings: { population: { student: 0, staff: 0, observer: 0 }, anomalyMode: 'keep_overall' }, rows: parsed.rows }, profile);
    };
    const a = analyze(g32, P);
    const b = analyze(g661, WP_THUDONG_66_1);
    expect(b.counts).toEqual(a.counts);
    const mean = (x: typeof a, id: string) => x.sections.find((s) => s.section.id === id)!.grandMean;
    for (const id of ['knowledge', 'virtue', 'activity', 'facility']) expect(mean(b, id)).toBeCloseTo(mean(a, id)!, 10);
    expect(mean(b, 'knowledge')).toBe(4);
    expect(mean(b, 'activity')).toBeCloseTo(3.6, 10);
    expect(b.suggestions.constructive).toBe(1);
  });

  it('ฟอร์ม 65 มีเฉพาะความพึงพอใจ และเทียบแนวโน้มกับรุ่นอื่นได้ตามข้อที่ตรงกัน', () => {
    const mk = (name: string, grid: string[][], profile: FormProfile) => {
      const parsed = parseGrid(grid, profile);
      return analyzeCohort({ id: name, name, dateRange: parsed.dateRange, profileId: profile.id, sourceName: '', importedAt: '', settings: { population: { student: 0, staff: 0, observer: 0 }, anomalyMode: 'keep_overall' }, rows: parsed.rows }, profile);
    };
    const a65 = mk('65', g65, WP_THUDONG_65);
    expect(a65.sections.map((s) => s.section.id)).toEqual(['activity', 'facility']);
    expect(a65.total).toBe(5);
    const trend = computeTrend([mk('67/1', g32, P), a65, mk('66/1', g661, WP_THUDONG_66_1)]);
    expect(trend.cohorts.map((c) => c.name)).toEqual(['65', '66/1', '67/1']);
    // เรียงหมวดตามฟอร์มมาตรฐาน แม้รุ่นแรกจะไม่มีหมวดความรู้
    expect(trend.sections.map((s) => s.sectionId)).toEqual(['knowledge', 'virtue', 'activity', 'facility']);
    expect(trend.sections[0].values[0]).toBeNull();
    expect(trend.sections[0].values[1]).toBe(4);
    expect(trend.items).toHaveLength(26);
    expect(trend.items[0].key).toBe('k1');
    const a1 = trend.items.find((i) => i.key === 'a1')!;
    expect(a1.values.every((v) => v !== null)).toBe(true);
    expect(a1.deltaFirst).toBeCloseTo(0, 10);
  });

  it('วันที่แบบอังกฤษ เดือน/วัน/ปี ถูกอ่านไม่สลับวันกับเดือน', () => {
    expect(detectSlashOrder(['12/11/2023 8:37:47', '12/5/2023 9:00:00'])).toBe('mdy');
    expect(detectSlashOrder(['7/30/2023 9:48:33'])).toBe('mdy');
    expect(detectSlashOrder(['29/11/2026, 10:40:35'])).toBe('dmy');
    expect(detectSlashOrder(['05/12/2025, 9:00:00', '06/12/2025, 9:00:00'])).toBe('dmy');
    expect(parseTimestamp('12/11/2023 8:37:47', 'mdy')).toBe('2023-12-11T08:37:47');
    expect(parseGrid(g661, WP_THUDONG_66_1).dateRange).toBe('11–12 ธ.ค. 2566');
  });
});
