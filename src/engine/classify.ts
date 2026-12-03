import { normalizeThaiText, stripPunctuation } from './normalize';
import {
  DEPT_RULES,
  IMPRESSION_THEMES,
  IMPROVE_CUES,
  ISSUE_RULES,
  PRAISE_WORDS,
  RED_FLAG_RULES,
  TRIVIAL_EXACT,
  TRIVIAL_MAX_LENGTH,
} from './rules';

// คำสำคัญถูก normalize ด้วยฟังก์ชันเดียวกับข้อความ เพื่อให้รูปอักขระตรงกัน
const norm = (xs: string[]) => xs.map(normalizeThaiText);

const DEPTS = DEPT_RULES.map((d) => ({ id: d.id, keywords: norm(d.keywords) }));
const THEMES = IMPRESSION_THEMES.map((t) => ({ id: t.id, keywords: norm(t.keywords) }));
const FLAGS = RED_FLAG_RULES.map((r) => ({ id: r.id, keywords: norm(r.keywords) }));
const ISSUES = ISSUE_RULES.map((r) => ({ id: r.id, patterns: r.patterns.map(norm) }));
const TRIVIAL = new Set(TRIVIAL_EXACT.map((x) => stripPunctuation(normalizeThaiText(x))));
const PRAISE = norm(PRAISE_WORDS);
const CUES = norm(IMPROVE_CUES);

const hasAny = (text: string, keywords: string[]) => keywords.some((k) => text.includes(k));

export type SuggestionKind = 'blank' | 'trivial' | 'constructive';

export function matchDepts(normText: string): string[] {
  return DEPTS.filter((d) => hasAny(normText, d.keywords)).map((d) => d.id);
}

export function matchIssues(normText: string): string[] {
  return ISSUES.filter((i) => i.patterns.some((p) => p.every((k) => normText.includes(k)))).map((i) => i.id);
}

export function matchThemes(normText: string): string[] {
  return THEMES.filter((t) => hasAny(normText, t.keywords)).map((t) => t.id);
}

export function matchRedFlags(normText: string): string[] {
  return FLAGS.filter((f) => hasAny(normText, f.keywords)).map((f) => f.id);
}

/** แยกช่องข้อเสนอแนะเป็น ว่าง / ไม่มีข้อเสนอแนะ-ชมเชย / ข้อเสนอแนะเชิงพัฒนา */
export function classifySuggestion(raw: string): SuggestionKind {
  if (!raw || !raw.trim()) return 'blank';
  const n = normalizeThaiText(raw);
  const bare = stripPunctuation(n).replace(/(ครับผม|ครับ|ค่ะ|คะ|คับ|จ้า|นะ)+$/g, '');
  if (TRIVIAL.has(bare)) return 'trivial';
  // "ขอบคุณ" มีคำว่า "ขอ" ซ้อนอยู่ ต้องตัดออกก่อนหาคำบ่งชี้ข้อเสนอ
  const cueText = n.replace(/ขอบ(?:พระ)?คุณ/g, '');
  if (bare.length < TRIVIAL_MAX_LENGTH && hasAny(n, PRAISE) && !hasAny(cueText, CUES) && matchDepts(n).length === 0) {
    return 'trivial';
  }
  return 'constructive';
}
