import { useMemo, useState } from 'react';
import type { CohortAnalysis } from '../engine/analyze';
import { normalizeThaiText } from '../engine/normalize';
import { DEPT_RULES } from '../engine/rules';
import { fmt } from '../engine/stats';
import type { Status } from '../engine/types';
import { BarRow, Card, inputClass, StatusBadge } from './components';

const PAGE = 50;
const deptShort = (id: string) => DEPT_RULES.find((d) => d.id === id)?.shortName ?? id;

export default function FeedbackTab({ analysis: a }: { analysis: CohortAnalysis }) {
  const [dept, setDept] = useState<string>('all');
  const [status, setStatus] = useState<'all' | Status>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const q = normalizeThaiText(query);
  const filtered = useMemo(
    () =>
      a.suggestions.entries.filter((e) => {
        if (dept === 'none' ? e.depts.length > 0 : dept !== 'all' && !e.depts.includes(dept)) return false;
        if (status !== 'all' && e.status !== status) return false;
        // ค้นจากข้อความที่จัดรูปแบบแล้ว จึงเจอคำที่ผู้ตอบสะกดคลาดเคลื่อนด้วย
        if (q && !e.norm.includes(q)) return false;
        return true;
      }),
    [a, dept, status, q],
  );
  const maxDept = Math.max(1, ...a.suggestions.depts.map((d) => d.count));
  const maxTheme = Math.max(1, ...a.impressions.themes.map((t) => t.count));
  const reset = () => setLimit(PAGE);

  const chip = (id: string, label: string, count?: number) => (
    <button
      key={id}
      type="button"
      aria-pressed={dept === id}
      onClick={() => {
        setDept(id);
        reset();
      }}
      className={`min-h-9 rounded-full border px-3 py-1 text-sm font-semibold transition-colors ${dept === id ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface hover:bg-subtle'}`}
    >
      {label}
      {count !== undefined && <span className="num ml-1.5 font-normal opacity-80">{count}</span>}
    </button>
  );

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title={`ข้อเสนอแนะเชิงพัฒนา ${a.suggestions.constructive} รายการ แยกตาม 7 ฝ่ายงาน`}
          hint={`เว้นว่าง ${a.suggestions.blank} · ไม่มีข้อเสนอแนะ/ชมเชย ${a.suggestions.trivial} · ยังไม่เข้าหมวดใด ${a.suggestions.uncategorized} · 1 ข้อความอยู่ได้หลายฝ่าย`}
        >
          {a.suggestions.depts.map((d) => (
            <BarRow key={d.id} label={d.label} value={d.count} max={maxDept} suffix={`(${fmt(d.pct, 1)}%)`} />
          ))}
        </Card>
        <Card title="สิ่งที่ประทับใจมากที่สุด" hint={`จากผู้เขียนความประทับใจ ${a.impressions.written} คน · 1 ข้อความอยู่ได้หลายประเด็น`}>
          {a.impressions.themes.map((t) => (
            <BarRow key={t.id} label={t.label} value={t.count} max={maxTheme} suffix={`(${fmt(t.pct, 1)}%)`} tone="accent" />
          ))}
        </Card>
      </div>

      <Card title="อ่านข้อความจริงจากผู้ตอบ" hint="การจัดหมวดใช้คำสำคัญ อาจจัดผิดได้ ควรเปิดอ่านข้อความประกอบการตัดสินใจ">
        <div className="flex flex-wrap gap-2">
          {chip('all', 'ทุกฝ่าย', a.suggestions.constructive)}
          {a.suggestions.depts.map((d) => chip(d.id, deptShort(d.id), d.count))}
          {chip('none', 'ยังไม่เข้าหมวด', a.suggestions.uncategorized)}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
          <input
            className={inputClass}
            type="search"
            placeholder="ค้นหาคำสำคัญ เช่น หิน, สุขา, ข้าว, ปลั๊ก"
            aria-label="ค้นหาคำสำคัญในข้อเสนอแนะ"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              reset();
            }}
          />
          <select
            className={inputClass}
            aria-label="กรองตามสถานะผู้ตอบ"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as 'all' | Status);
              reset();
            }}
          >
            <option value="all">ผู้ตอบทุกกลุ่ม</option>
            <option value="student">เฉพาะนักศึกษา</option>
            <option value="staff">เฉพาะคณะทำงาน</option>
            <option value="observer">เฉพาะผู้สังเกตการณ์</option>
          </select>
        </div>
        <p className="mt-3 text-sm text-muted" aria-live="polite">พบ {filtered.length} รายการ</p>
        <ul className="mt-2 grid gap-2">
          {filtered.slice(0, limit).map((e) => (
            <li key={e.row} className="rounded-lg border border-line bg-subtle p-3 text-sm">
              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={e.status} />
                {e.depts.map((d) => (
                  <span key={d} className="rounded-full border border-line-strong bg-surface px-2 py-0.5 text-xs text-ink-2">{deptShort(d)}</span>
                ))}
                <span className="ml-auto text-xs text-muted">แถวที่ {e.row}</span>
              </div>
              <p className="whitespace-pre-wrap break-words">{e.text}</p>
            </li>
          ))}
        </ul>
        {filtered.length === 0 && <p className="mt-2 text-sm text-muted">ไม่มีข้อความที่ตรงกับตัวกรอง ลองล้างคำค้นหรือเลือก “ทุกฝ่าย”</p>}
        {filtered.length > limit && (
          <button type="button" className="mt-3 min-h-10 w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm font-semibold hover:bg-subtle" onClick={() => setLimit(limit + PAGE)}>
            แสดงเพิ่มอีก {Math.min(PAGE, filtered.length - limit)} รายการ
          </button>
        )}
      </Card>
    </div>
  );
}
