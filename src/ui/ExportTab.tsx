import { useState } from 'react';
import type { CohortAnalysis } from '../engine/analyze';
import type { PlanRow, Slide } from '../engine/report';
import { fmt, fmtDelta } from '../engine/stats';
import type { Trend } from '../engine/trend';
import { downloadText } from '../io/readFile';
import { Button, Card, DataTable } from './components';

interface Props {
  analysis: CohortAnalysis;
  slides: Slide[];
  markdown: string;
}

export default function ExportTab({ analysis, slides, markdown }: Props) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const [showMd, setShowMd] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied('ok');
    } catch {
      // เบราว์เซอร์ไม่อนุญาตให้คัดลอก ให้ผู้ใช้คัดลอกเองจากกล่องข้อความ
      setCopied('fail');
      setShowMd(true);
    }
    setTimeout(() => setCopied(null), 4000);
  };
  const fileName = `สรุปผลประเมิน_สอบภาคสนามธุดงค์_${analysis.name.replace(/[\\/:*?"<>|\s]+/g, '-')}.md`;

  return (
    <div className="grid gap-4">
      <Card title="โครงร่างสไลด์นำเสนอ 8 หน้า" hint="ตัวเลขดึงจากผลคำนวณของรุ่นที่เลือก">
        <ol className="grid gap-3 sm:grid-cols-2">
          {slides.map((s) => (
            <li key={s.no} className="rounded-lg border border-line bg-subtle p-3">
              <div className="text-xs font-semibold text-brand">สไลด์ {s.no}</div>
              <div className="font-heading font-semibold">{s.title}</div>
              <p className="mt-1 text-sm text-ink-2">{s.content}</p>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="ส่งออกรายงาน" hint="ใน Google Docs ให้คลิกขวาแล้วเลือก Paste from Markdown เพื่อวางเป็นเอกสารพร้อมตาราง">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={copy}>คัดลอก Markdown ฉบับเต็ม</Button>
          <Button onClick={() => downloadText(fileName, markdown, 'text/markdown')}>ดาวน์โหลดไฟล์ .md</Button>
          <Button onClick={() => window.print()}>พิมพ์ / บันทึกเป็น PDF (A4)</Button>
          <Button onClick={() => setShowMd(!showMd)}>{showMd ? 'ซ่อน Markdown' : 'ดู Markdown'}</Button>
        </div>
        <p className="mt-2 min-h-5 text-sm" aria-live="polite">
          {copied === 'ok' && <span className="text-ok">คัดลอกแล้ว</span>}
          {copied === 'fail' && <span className="text-danger">เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ เลือกข้อความในกล่องด้านล่างแล้วคัดลอกเอง</span>}
        </p>
        {showMd && <textarea readOnly aria-label="Markdown ฉบับเต็ม" className="mt-1 h-96 w-full rounded-lg border border-line-strong bg-subtle p-3 font-mono text-xs" value={markdown} onFocus={(e) => e.currentTarget.select()} />}
      </Card>
    </div>
  );
}

/** ฉบับพิมพ์ A4: แสดงเฉพาะตอนสั่งพิมพ์ */
export function PrintReport({ analysis: a, plan, agendaText, slides, trend }: { analysis: CohortAnalysis; plan: PlanRow[]; agendaText: string; slides: Slide[]; trend: Trend | null }) {
  const multi = trend !== null && trend.cohorts.length > 1;
  return (
    <div className="print-only">
      <h1 className="mb-1 text-xl font-bold">สรุปผลประเมินสอบภาคสนามธุดงค์ รุ่น {a.name}</h1>
      <p className="mb-4 text-sm">ผู้ตอบ {a.total} คน{a.dateRange ? ` · เก็บข้อมูล ${a.dateRange}` : ''}</p>

      <h2 className="mt-4 mb-2 text-lg font-bold">1. ร่างวาระการประชุม</h2>
      <p className="text-sm whitespace-pre-wrap">{agendaText}</p>

      <h2 className="mt-6 mb-2 text-lg font-bold">2. ผู้ตอบและอัตราการตอบกลับ</h2>
      <DataTable compact head={['กลุ่ม', 'ตอบ', 'ยอดรายชื่อ', 'สัดส่วนผู้ตอบ', 'อัตราตอบกลับ']} rows={a.groups.map((g) => [g.label, g.responded, g.population || '–', `${fmt(g.share)}%`, g.rate !== null ? `${fmt(g.rate)}%` : '–'])} />

      <h2 className="mt-6 mb-2 text-lg font-bold">3. สถิติคะแนนรายหัวข้อ</h2>
      {a.sections.map((s) => (
        <div key={s.section.id} className="mb-3">
          <h3 className="mb-1 font-semibold">{s.section.title} — เฉลี่ย {fmt(s.grandMean)}</h3>
          <DataTable
            compact
            head={['หัวข้อ', 'N', 'ค่าเฉลี่ย', 'SD', 'มาก–มากที่สุด', ...(s.section.audience === 'all' ? ['นศ.', 'คณะทำงาน', 'ส่วนต่าง'] : [])]}
            rows={s.items.map((i) => [
              i.item.label,
              i.all.n,
              fmt(i.all.mean),
              fmt(i.all.sd),
              i.all.top2 !== null ? `${fmt(i.all.top2, 1)}%` : '–',
              ...(s.section.audience === 'all' ? [fmt(i.student.mean), fmt(i.staff.mean), fmtDelta(i.gap)] : []),
            ])}
          />
        </div>
      ))}

      <h2 className="mt-6 mb-2 text-lg font-bold">4. ข้อเสนอแนะและแผนปฏิบัติการ</h2>
      <p className="mb-2 text-sm">ข้อเสนอแนะเชิงพัฒนา {a.suggestions.constructive} รายการ (เว้นว่าง {a.suggestions.blank}, ไม่มีข้อเสนอแนะ/ชมเชย {a.suggestions.trivial})</p>
      <DataTable compact head={['ฝ่ายงาน', 'จำนวน', 'ร้อยละ']} rows={a.suggestions.depts.map((d) => [d.label, d.count, `${fmt(d.pct, 1)}%`])} />
      {a.redFlags.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm">
          {a.redFlags.map((f) => <li key={f.id}>{f.title}: {f.hits.length} รายการ — {f.hint}</li>)}
        </ul>
      )}
      {plan.length > 0 && (
        <div className="mt-3">
          <DataTable compact numericFrom={99} head={['ระยะ', 'ประเด็น', 'จำนวน', 'แนวทาง', 'ผู้รับผิดชอบ']} rows={plan.map((p) => [p.phase === 'urgent' ? 'เร่งด่วน' : 'ระยะกลาง', p.issue, p.count, p.action, p.owner || '–'])} />
        </div>
      )}

      {multi && (
        <>
          <h2 className="mt-6 mb-2 text-lg font-bold">5. แนวโน้มเทียบหลายรุ่น</h2>
          <DataTable compact head={['ด้าน', ...trend.cohorts.map((c) => `รุ่น ${c.name}`), 'เทียบรุ่นก่อน']} rows={trend.sections.map((s) => [s.label, ...s.values.map((v) => fmt(v)), fmtDelta(s.deltaPrev)])} />
          <div className="mt-3">
            <DataTable compact head={['ประเด็นปัญหา', ...trend.cohorts.map((c) => `รุ่น ${c.name}`), 'สถานะ']} rows={trend.issues.map((i) => [i.title, ...i.perCohort.map((p) => `${p.count} (${fmt(p.pct, 1)}%)`), i.chronic ? 'เรื้อรัง' : '–'])} />
          </div>
        </>
      )}

      <h2 className="mt-6 mb-2 text-lg font-bold">{multi ? 6 : 5}. โครงร่างสไลด์นำเสนอ</h2>
      <DataTable compact numericFrom={99} head={['สไลด์', 'หัวข้อ', 'เนื้อหา']} rows={slides.map((s) => [s.no, s.title, s.content])} />
    </div>
  );
}
