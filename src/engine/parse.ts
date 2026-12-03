import { normalizeThaiText } from './normalize';
import { PROFILE_LIST, type FormProfile, type Scale } from './profiles';
import type { ResponseRow, Status } from './types';

export class ImportError extends Error {}

export interface ParseResult {
  rows: ResponseRow[];
  hasHeader: boolean;
  columnCount: number;
  warnings: string[];
  /** ช่วงวันที่ที่อ่านได้จากประทับเวลา เช่น "29–30 พ.ย. 2026" */
  dateRange: string;
}

const LEVELS: Record<string, number> = {
  มากที่สุด: 5,
  มาก: 4,
  ปานกลาง: 3,
  น้อย: 2,
  น้อยที่สุด: 1,
};

export function cellToString(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return formatIso(cell);
  return String(cell).trim();
}

/** แปลงคำตอบมาตรวัด 5 ระดับเป็นคะแนน, คืน null ถ้าว่างหรืออ่านไม่ออก */
export function parseLikert(cell: unknown, _scale?: Scale): number | null {
  if (typeof cell === 'number') return cell >= 1 && cell <= 5 && Number.isInteger(cell) ? cell : null;
  const raw = cellToString(cell);
  if (!raw) return null;
  if (/^[1-5]$/.test(raw)) return Number(raw);
  const key = normalizeThaiText(raw).replace(/\s+/g, '').replace(/^พึงพอใจ|^พอใจ/, '');
  return LEVELS[key] ?? null;
}

export function parseStatus(cell: unknown): Status {
  const s = normalizeThaiText(cellToString(cell));
  if (!s) return 'unknown';
  if (s.includes('นักศึกษา') || s.includes('ผู้เข้าสอบ')) return 'student';
  if (s.includes('คณะทำงาน') || s.includes('ทีมงาน')) return 'staff';
  if (s.includes('สังเกต') || s.includes('ผู้เข้าร่วมงาน')) return 'observer';
  return 'unknown';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function fixYear(y: number): number {
  // ปี พ.ศ. → ค.ศ.
  return y > 2400 ? y - 543 : y;
}

export type SlashOrder = 'dmy' | 'mdy';

/**
 * รองรับ `YYYY-MM-DD HH:mm:ss`, วันที่แบบมีทับ และค่า Date จากไฟล์ Excel
 * วันที่แบบมีทับมีสองแบบตามภาษาของ Google Sheets: ไทย `DD/MM/YYYY, H:mm:ss` และอังกฤษ `M/D/YYYY H:mm:ss`
 */
export function parseTimestamp(cell: unknown, order: SlashOrder = 'dmy'): string | null {
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? null : formatIso(cell);
  const s = cellToString(cell);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    return `${fixYear(+m[1])}-${pad(+m[2])}-${pad(+m[3])}T${pad(+(m[4] ?? 0))}:${pad(+(m[5] ?? 0))}:${pad(+(m[6] ?? 0))}`;
  }
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    const [day, month] = order === 'dmy' ? [+m[1], +m[2]] : [+m[2], +m[1]];
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${fixYear(+m[3])}-${pad(month)}-${pad(day)}T${pad(+(m[4] ?? 0))}:${pad(+(m[5] ?? 0))}:${pad(+(m[6] ?? 0))}`;
  }
  return null;
}

/**
 * ตัดสินว่าวันที่แบบมีทับของทั้งไฟล์เป็น วัน/เดือน หรือ เดือน/วัน
 * ดูจากค่าที่เกิน 12 ก่อน ถ้าตัดสินไม่ได้ใช้เครื่องหมายจุลภาค (ไฟล์ภาษาไทยมี ไฟล์ภาษาอังกฤษไม่มี)
 */
export function detectSlashOrder(cells: unknown[]): SlashOrder {
  let comma = 0;
  let plain = 0;
  for (const c of cells) {
    if (typeof c !== 'string') continue;
    const m = c.trim().match(/^(\d{1,2})\/(\d{1,2})\/\d{4}(,?)/);
    if (!m) continue;
    if (+m[1] > 12) return 'dmy';
    if (+m[2] > 12) return 'mdy';
    if (m[3]) comma++;
    else plain++;
  }
  return plain > comma ? 'mdy' : 'dmy';
}

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export function describeDateRange(isoList: (string | null)[]): string {
  const days = isoList.filter((x): x is string => !!x).map((x) => x.slice(0, 10)).sort();
  if (days.length === 0) return '';
  const [y1, m1, d1] = days[0].split('-').map(Number);
  const [y2, m2, d2] = days[days.length - 1].split('-').map(Number);
  const be = (y: number) => y + 543;
  if (y1 === y2 && m1 === m2) {
    return d1 === d2 ? `${d1} ${TH_MONTHS[m1 - 1]} ${be(y1)}` : `${d1}–${d2} ${TH_MONTHS[m1 - 1]} ${be(y1)}`;
  }
  return `${d1} ${TH_MONTHS[m1 - 1]} ${be(y1)} – ${d2} ${TH_MONTHS[m2 - 1]} ${be(y2)}`;
}

function isEmptyRow(row: unknown[]): boolean {
  return row.every((c) => cellToString(c) === '');
}

/**
 * แปลงตารางดิบ (แถว × คอลัมน์) เป็นรายการคำตอบ โดยอ่านตามลำดับคอลัมน์ของโปรไฟล์
 * ไม่อ้างชื่อหัวตาราง จึงรองรับหัวตารางไทย/อังกฤษและชื่อคอลัมน์ซ้ำ
 */
export function parseGrid(grid: unknown[][], profile: FormProfile): ParseResult {
  const indexed = grid.map((cells, i) => ({ cells: cells ?? [], row: i + 1 })).filter((r) => !isEmptyRow(r.cells));
  if (indexed.length === 0) throw new ImportError('ไฟล์ไม่มีข้อมูล');

  const columnCount = indexed.reduce((max, r) => Math.max(max, r.cells.length), 0);
  if (columnCount < profile.minColumns) {
    throw new ImportError(
      `ไฟล์มี ${columnCount} คอลัมน์ แต่โครงสร้าง "${profile.name}" ต้องมีอย่างน้อย ${profile.minColumns} คอลัมน์`,
    );
  }

  const first = indexed[0].cells;
  const hasHeader =
    parseStatus(first[profile.statusIdx]) === 'unknown' && parseTimestamp(first[profile.timestampIdx]) === null;
  const body = hasHeader ? indexed.slice(1) : indexed;
  const order = detectSlashOrder(body.map((r) => r.cells[profile.timestampIdx]));

  const scoreCols = new Map<number, Scale>();
  for (const sec of profile.sections) for (const it of sec.items) scoreCols.set(it.idx, sec.scale);

  const warnings: string[] = [];
  let unknownStatus = 0;
  let unreadable = 0;
  const rows: ResponseRow[] = [];

  for (const { cells, row } of body) {
    const statusRaw = cellToString(cells[profile.statusIdx]);
    const status = parseStatus(statusRaw);
    if (status === 'unknown') unknownStatus++;
    const scores: (number | null)[] = new Array(profile.minColumns).fill(null);
    for (const [idx, scale] of scoreCols) {
      const cell = cells[idx];
      const v = parseLikert(cell, scale);
      if (v === null && cellToString(cell) !== '') unreadable++;
      scores[idx] = v;
    }
    rows.push({
      row,
      timestamp: cellToString(cells[profile.timestampIdx]),
      iso: parseTimestamp(cells[profile.timestampIdx], order),
      status,
      statusRaw,
      scores,
      impression: cellToString(cells[profile.impressionIdx]),
      suggestion: cellToString(cells[profile.suggestionIdx]),
      comments: profile.commentIdx.map((i) => cellToString(cells[i])).filter(Boolean),
    });
  }

  if (rows.length === 0) throw new ImportError('ไฟล์มีแต่หัวตาราง ไม่มีแถวคำตอบ');
  if (unknownStatus > 0) warnings.push(`มี ${unknownStatus} แถวที่อ่านสถานะผู้ตอบไม่ออก (นับเฉพาะในภาพรวม)`);
  if (unreadable > 0) warnings.push(`มี ${unreadable} ช่องคะแนนที่อ่านค่าไม่ออกและถูกข้าม`);

  return { rows, hasHeader, columnCount, warnings, dateRange: describeDateRange(rows.map((r) => r.iso)) };
}

export interface SheetData {
  sheet: string;
  data: unknown[][];
}

const SAMPLE_ROWS = 60;
const MIN_CONFIDENCE = 0.6;

/** คำตอบตรงกับมาตรวัดของหมวดนั้นหรือไม่ (ความพึงพอใจขึ้นต้นด้วย "พอใจ", ระดับความรู้/คุณธรรมไม่มี) */
function matchesScale(cell: unknown, scale: Scale): boolean {
  if (parseLikert(cell) === null) return false;
  if (typeof cell === 'number' || /^[1-5]$/.test(cellToString(cell))) return true;
  const satisfied = normalizeThaiText(cellToString(cell)).includes('พอใจ');
  return scale === 'satisfaction' ? satisfied : !satisfied;
}

/**
 * ให้คะแนน 0–1 ว่าตารางนี้ตรงกับโปรไฟล์เพียงใด โดยดูจากเนื้อหา ไม่ดูชื่อหัวตาราง:
 * คอลัมน์สถานะอ่านออก, คอลัมน์คะแนนตรงมาตรวัด, คอลัมน์ข้อความไม่ใช่คำตอบมาตรวัด
 */
export function profileScore(grid: unknown[][], profile: FormProfile): number {
  const rows = grid.filter((r) => r && !isEmptyRow(r));
  const width = rows.slice(0, 5).reduce((m, r) => Math.max(m, r.length), 0);
  if (width < profile.minColumns) return 0;
  const sample = rows.slice(0, SAMPLE_ROWS + 1);
  let statusOk = 0;
  let scoreCells = 0;
  let scoreOk = 0;
  let textCells = 0;
  let textLikert = 0;
  let body = 0;
  for (const r of sample) {
    if (parseStatus(r[profile.statusIdx]) === 'unknown') continue;
    statusOk++;
    body++;
    for (const sec of profile.sections) {
      for (const it of sec.items) {
        if (cellToString(r[it.idx]) === '') continue;
        scoreCells++;
        if (matchesScale(r[it.idx], sec.scale)) scoreOk++;
      }
    }
    for (const idx of [profile.impressionIdx, profile.suggestionIdx]) {
      if (cellToString(r[idx]) === '') continue;
      textCells++;
      if (parseLikert(r[idx]) !== null) textLikert++;
    }
  }
  if (body === 0 || scoreCells === 0) return 0;
  // แถวแรกอาจเป็นหัวตาราง จึงไม่นับเป็นแถวที่ควรอ่านสถานะได้
  const statusRate = statusOk / Math.max(sample.length - 1, 1);
  const textPenalty = textCells ? textLikert / textCells : 0;
  return Math.min(statusRate, 1) * (scoreOk / scoreCells) * (1 - textPenalty);
}

/** หาโปรไฟล์ที่ตรงกับตารางที่สุด คืน null ถ้าไม่มีโปรไฟล์ใดมั่นใจพอ */
export function detectProfile(grid: unknown[][], profiles: FormProfile[] = PROFILE_LIST): FormProfile | null {
  let best: FormProfile | null = null;
  let bestScore = 0;
  for (const p of profiles) {
    const sc = profileScore(grid, p);
    if (sc > bestScore) {
      best = p;
      bestScore = sc;
    }
  }
  return bestScore >= MIN_CONFIDENCE ? best : null;
}

const UNKNOWN_FORM = 'ไม่พบโครงสร้างแบบสอบถามที่ระบบรู้จักในไฟล์นี้ ตรวจว่าเป็นไฟล์ผลตอบกลับแบบสอบถามสอบภาคสนามธุดงค์ และมีคอลัมน์สถานะผู้ตอบกับคะแนนครบ';

/** เลือกแผ่นงานหลักและโปรไฟล์: แผ่นแรกที่ตรงกับโปรไฟล์ใดโปรไฟล์หนึ่ง (ข้าม Pivot และแผ่นสรุปย่อย) */
export function pickSheet(sheets: SheetData[], profiles: FormProfile[] = PROFILE_LIST): { sheet: SheetData; profile: FormProfile } {
  for (const sheet of sheets) {
    const profile = detectProfile(sheet.data, profiles);
    if (profile) return { sheet, profile };
  }
  throw new ImportError(UNKNOWN_FORM);
}

export function detectProfileOrThrow(grid: unknown[][]): FormProfile {
  const profile = detectProfile(grid);
  if (!profile) throw new ImportError(UNKNOWN_FORM);
  return profile;
}
