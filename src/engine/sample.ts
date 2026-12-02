/**
 * ข้อมูลตัวอย่างแบบสังเคราะห์ (ไม่ใช่ข้อมูลผู้ตอบจริง)
 * ใช้ทดลองระบบและเป็นข้อมูลทดสอบ สร้างเป็นตารางดิบรูปแบบเดียวกับไฟล์จาก Google Forms
 * แล้วส่งผ่าน parser ตัวเดียวกับไฟล์จริง
 */
import { WP_THUDONG_32, type FormProfile } from './profiles';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEVEL = ['น้อยที่สุด', 'น้อย', 'ปานกลาง', 'มาก', 'มากที่สุด'];

const IMPRESSIONS = [
  'พี่เลี้ยงดูแลดีมาก เอาใจใส่ทุกคน',
  'ประทับใจคณะทำงานและแม่ครัวจิตอาสา',
  'พระอาจารย์บรรยายธรรมเข้าใจง่าย',
  'บรรยากาศสถานที่ร่มรื่น เส้นทางเดินธุดงค์สวย',
  'ความสามัคคีของเพื่อนร่วมรุ่น',
  'การจัดงานเป็นระบบทุกฝ่าย',
  'อาหารอร่อย น้ำปานะดี',
  'ทุกอย่างดีเยี่ยม',
  '',
];

// มีคำสะกดคลาดเคลื่อนปนอยู่โดยตั้งใจ เพื่อทดสอบการจัดรูปแบบข้อความ
const SUGGESTIONS: { text: string; weight: number }[] = [
  { text: '', weight: 30 },
  { text: '-', weight: 6 },
  { text: 'ไม่มีครับ', weight: 6 },
  { text: 'ดีมากแล้วค่ะ', weight: 5 },
  { text: 'ห้องนำ้ไม่พอ ต้องรอคิวนาน', weight: 6 },
  { text: 'อยากให้เพิ่มห้องสุขาชาย', weight: 4 },
  { text: 'พื้นลานมีหิน นั่งนานแล้วเจ็บก้น ขอเก้าอี้สำหรับผู้สูงอายุ', weight: 6 },
  { text: 'กับข้าวไม่พอแถวท้าย', weight: 4 },
  { text: 'ข้าวบางมื้อดิบ', weight: 3 },
  { text: 'เต้นท์ชิดกันเกินไป กลางคืนมีเสียงดัง', weight: 3 },
  { text: 'ช่วงกล่าวแสดงความรู้สึกนานไป เลิกดึก', weight: 2 },
  { text: 'จุดชาร์จแบตมีน้อย', weight: 2 },
  { text: 'ทางขึ้นเขาชันและลื่น ควรคัดกรองผู้สูงอายุ', weight: 2 },
  { text: 'ข้อมูลประชาสัมพันธ์ก่อนมาไม่ตรงกับสถานที่จริง', weight: 2 },
  { text: 'อยากให้มีเวลาพักมากกว่านี้', weight: 2 },
];

export interface SampleSpec {
  name: string;
  seed: number;
  students: number;
  staff: number;
  observers: number;
  population: { student: number; staff: number; observer: number };
  /** ค่าเอนเอียงคะแนน (0–1 ยิ่งมากยิ่งได้คะแนนสูง) */
  bias: number;
  startDate: string;
  /** จำนวนคำตอบ "อาหารบูด/ท้องเสีย" ที่ใส่เพิ่ม เพื่อให้ธงแดงทำงาน */
  spoiled: number;
  englishHeader?: boolean;
}

export const SAMPLE_SPECS: SampleSpec[] = [
  { name: 'ตัวอย่าง 01/1', seed: 11, students: 150, staff: 30, observers: 4, population: { student: 170, staff: 60, observer: 6 }, bias: 0.55, startDate: '2024-12-09', spoiled: 1, englishHeader: true },
  { name: 'ตัวอย่าง 02/1', seed: 22, students: 130, staff: 24, observers: 0, population: { student: 150, staff: 70, observer: 0 }, bias: 0.62, startDate: '2025-12-15', spoiled: 0 },
  { name: 'ตัวอย่าง 03/1', seed: 33, students: 110, staff: 20, observers: 2, population: { student: 125, staff: 80, observer: 0 }, bias: 0.66, startDate: '2026-11-29', spoiled: 3 },
];

function header(profile: FormProfile, english: boolean): string[] {
  const h: string[] = new Array(profile.minColumns).fill('');
  h[profile.timestampIdx] = english ? 'Timestamp' : 'ประทับเวลา';
  h[profile.statusIdx] = 'โปรดระบุสถานะของท่าน';
  for (const s of profile.sections) for (const i of s.items) h[i.idx] = i.label;
  // ชื่อซ้ำกันโดยตั้งใจ เหมือนไฟล์จริง
  for (const i of profile.commentIdx) h[i] = '8. อื่น ๆ';
  h[profile.impressionIdx] = 'สิ่งที่ประทับใจมากที่สุด';
  h[profile.suggestionIdx] = 'สิ่งที่ควรปรับปรุง/ข้อเสนอแนะ';
  return h;
}

export function generateSampleGrid(spec: SampleSpec, profile: FormProfile = WP_THUDONG_32): string[][] {
  const rnd = mulberry32(spec.seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const totalWeight = SUGGESTIONS.reduce((s, x) => s + x.weight, 0);
  const pickSuggestion = () => {
    let r = rnd() * totalWeight;
    for (const s of SUGGESTIONS) {
      r -= s.weight;
      if (r <= 0) return s.text;
    }
    return '';
  };
  const score = (bias: number) => {
    const r = rnd();
    if (r < bias) return 5;
    if (r < bias + (1 - bias) * 0.7) return 4;
    if (r < bias + (1 - bias) * 0.95) return 3;
    return rnd() < 0.8 ? 2 : 1;
  };

  const grid: string[][] = [header(profile, !!spec.englishHeader)];
  const people: string[] = [
    ...new Array(spec.students).fill('นักศึกษาสอบภาคสนาม'),
    ...new Array(spec.staff).fill('คณะทำงาน'),
    ...new Array(spec.observers).fill('ผู้เข้าร่วมงาน/สังเกตการณ์'),
  ];
  const [y, m, d] = spec.startDate.split('-').map(Number);
  let spoiledLeft = spec.spoiled;

  people.forEach((status, n) => {
    const row: string[] = new Array(profile.minColumns).fill('');
    const day = d + (n % 2);
    const hh = 8 + Math.floor(rnd() * 12);
    const mm = Math.floor(rnd() * 60);
    const ss = Math.floor(rnd() * 60);
    const p2 = (x: number) => String(x).padStart(2, '0');
    row[profile.timestampIdx] = spec.englishHeader
      ? `${y}-${p2(m)}-${p2(day)} ${p2(hh)}:${p2(mm)}:${p2(ss)}`
      : `${p2(day)}/${p2(m)}/${y}, ${hh}:${p2(mm)}:${p2(ss)}`;
    row[profile.statusIdx] = status;
    const isStudent = status === 'นักศึกษาสอบภาคสนาม';
    for (const s of profile.sections) {
      if (s.audience === 'student' && !isStudent) continue;
      for (const it of s.items) {
        // ข้ออาหารและห้องสุขาได้คะแนนต่ำกว่าข้ออื่นเล็กน้อย, คณะทำงานให้คะแนนเข้มกว่า
        let bias = spec.bias;
        if (it.key === 'f5' || it.key === 'f6' || it.key === 'a5') bias -= 0.15;
        if (!isStudent) bias -= 0.08;
        const v = score(Math.max(0.1, bias));
        row[it.idx] = (s.scale === 'satisfaction' ? 'พอใจ' : '') + LEVEL[v - 1];
      }
    }
    row[profile.impressionIdx] = pick(IMPRESSIONS);
    row[profile.suggestionIdx] = pickSuggestion();
    if (spoiledLeft > 0 && isStudent && n % 17 === 3) {
      row[profile.suggestionIdx] = 'อาหารห่อขึ้นเขามีกลิ่นบูด มีคนท้องเสีย';
      spoiledLeft--;
    }
    grid.push(row);
  });
  return grid;
}
