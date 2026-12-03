import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CohortAnalysis } from '../engine/analyze';
import { fmt } from '../engine/stats';
import type { AnomalyMode, Cohort, CohortSettings } from '../engine/types';
import { Badge, Card, Field, inputClass, Notice, StatusBadge } from './components';

const MODES: { id: AnomalyMode; label: string }[] = [
  { id: 'keep_overall', label: 'คงไว้ในคะแนนภาพรวม แต่ไม่นับในกลุ่มนักศึกษา/คณะทำงาน' },
  { id: 'remap_staff', label: 'ย้ายเข้ากลุ่มคณะทำงาน' },
  { id: 'remap_student', label: 'ย้ายเข้ากลุ่มนักศึกษาสอบภาคสนาม' },
  { id: 'exclude_all', label: 'ตัดออกจากการคำนวณทั้งหมด' },
];

interface Props {
  cohort: Cohort;
  analysis: CohortAnalysis;
  onUpdate: (patch: Partial<Cohort>) => void;
}

export default function OverviewTab({ cohort, analysis: a, onUpdate }: Props) {
  const setSettings = (patch: Partial<CohortSettings>) => onUpdate({ settings: { ...cohort.settings, ...patch } });
  const setPop = (key: 'student' | 'staff' | 'observer', raw: string) => {
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    setSettings({ population: { ...cohort.settings.population, [key]: n } });
  };
  const chartData = a.sections.map((s) => ({ name: s.section.shortTitle, mean: s.grandMean !== null ? Number(s.grandMean.toFixed(2)) : 0 }));
  const noPopulation = a.populationTotal === 0;

  const missing = ['knowledge', 'virtue'].filter((id) => !a.sections.some((s) => s.section.id === id));

  return (
    <div className="grid gap-4">
      {missing.length > 0 && (
        <Notice tone="warn" title="รุ่นนี้ใช้แบบสอบถามรุ่นเก่า">
          ฟอร์มของรุ่นนี้ไม่มีหมวดความรู้ธรรมะและหมวดคุณธรรม จึงมีคะแนนเฉพาะด้านกิจกรรมและด้านการจัดการ หน้าแนวโน้มจะเว้นว่างสองหมวดนั้นไว้สำหรับรุ่นนี้
        </Notice>
      )}
      <Card title="ตั้งค่าประจำรุ่น" hint="ยอดรายชื่อตั้งต้นใช้คำนวณอัตราการตอบกลับจริง ใส่ 0 ได้ถ้ารุ่นนั้นไม่มีกลุ่มดังกล่าว">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="ชื่อรุ่น">
            <input className={inputClass} value={cohort.name} onChange={(e) => onUpdate({ name: e.target.value })} />
          </Field>
          <Field label="ช่วงวันที่เก็บข้อมูล">
            <input className={inputClass} value={cohort.dateRange} onChange={(e) => onUpdate({ dateRange: e.target.value })} />
          </Field>
          <Field label="ยอดรายชื่อนักศึกษา">
            <input className={inputClass} type="number" min={0} inputMode="numeric" value={cohort.settings.population.student} onChange={(e) => setPop('student', e.target.value)} />
          </Field>
          <Field label="ยอดรายชื่อคณะทำงาน">
            <input className={inputClass} type="number" min={0} inputMode="numeric" value={cohort.settings.population.staff} onChange={(e) => setPop('staff', e.target.value)} />
          </Field>
          <Field label="ยอดผู้เข้าร่วม/สังเกตการณ์">
            <input className={inputClass} type="number" min={0} inputMode="numeric" value={cohort.settings.population.observer} onChange={(e) => setPop('observer', e.target.value)} />
          </Field>
        </div>
        {noPopulation && <p className="mt-3 text-sm text-accent">ยังไม่ได้กรอกยอดรายชื่อ จึงยังคำนวณอัตราการตอบกลับจริงไม่ได้</p>}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-sm text-muted">ผู้ตอบทั้งหมด</div>
          <div className="num mt-1 font-heading text-3xl font-bold">{a.total}</div>
          <div className="mt-1 text-sm text-ink-2">
            {a.overallRate !== null ? `จากรายชื่อ ${a.populationTotal} คน · ตอบกลับ ${fmt(a.overallRate)}%` : 'ยังไม่มียอดรายชื่อ'}
          </div>
          {a.rawTotal !== a.total && <div className="mt-1 text-xs text-muted">ตัดออก {a.rawTotal - a.total} แถวตามการตั้งค่าสถานะผิด</div>}
        </Card>
        {a.groups.map((g) => (
          <Card key={g.status}>
            <div className="flex items-start justify-between gap-2">
              <div className="text-sm text-muted">{g.label}</div>
              {g.lowRate && <Badge tone="warn">ตอบกลับต่ำ</Badge>}
            </div>
            <div className="num mt-1 font-heading text-3xl font-bold">{g.responded}</div>
            <div className="mt-1 text-sm text-ink-2">สัดส่วนผู้ตอบ {fmt(g.share)}%</div>
            <div className="text-sm text-ink-2">
              {g.rate !== null ? `ตอบกลับ ${fmt(g.rate)}% ของ ${g.population} คน · ยังไม่ตอบ ${g.missing}` : 'ไม่มียอดรายชื่อกลุ่มนี้'}
            </div>
          </Card>
        ))}
      </div>

      {a.anomalies.length > 0 && (
        <Card title={`พบ ${a.anomalies.length} รายการเลือกสถานะ "ผู้สังเกตการณ์" ในรุ่นที่ตั้งยอดกลุ่มนี้เป็น 0`} hint="อาจเป็นผู้เข้าสอบหรือคณะทำงานที่กดเลือกผิด เลือกวิธีจัดการได้ ผลคำนวณจะเปลี่ยนทันที">
          <fieldset className="grid gap-1.5">
            <legend className="sr-only">วิธีจัดการรายการสถานะผิด</legend>
            {MODES.map((m) => (
              <label key={m.id} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="anomaly" className="size-4 accent-brand" checked={cohort.settings.anomalyMode === m.id} onChange={() => setSettings({ anomalyMode: m.id })} />
                {m.label}
              </label>
            ))}
          </fieldset>
          <ul className="mt-3 grid gap-2">
            {a.anomalies.map((r) => (
              <li key={r.row} className="rounded-lg border border-line bg-subtle p-3 text-sm">
                <div className="mb-1 text-xs text-muted">แถวที่ {r.row} · {r.timestamp}</div>
                {r.impression && <div><span className="font-semibold">ประทับใจ:</span> {r.impression}</div>}
                {r.suggestion && <div><span className="font-semibold">ข้อเสนอแนะ:</span> {r.suggestion}</div>}
                {!r.impression && !r.suggestion && <div className="text-muted">ไม่ได้เขียนข้อความ</div>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {a.redFlags.length > 0 && (
        <Card title="ประเด็นความปลอดภัยและสุขภาพที่ต้องดูก่อน">
          <div className="grid gap-3">
            {a.redFlags.map((f) => (
              <Notice key={f.id} tone="danger" title={`${f.title} — ${f.hits.length} รายการ`}>
                <p className="mb-2">{f.hint}</p>
                <ul className="grid gap-1.5">
                  {f.hits.slice(0, 5).map((h) => (
                    <li key={h.row} className="flex flex-wrap items-start gap-2">
                      <StatusBadge status={h.status} />
                      <span className="min-w-0 flex-1 text-ink">{h.text}</span>
                    </li>
                  ))}
                </ul>
                {f.hits.length > 5 && <p className="mt-2 text-xs">และอีก {f.hits.length - 5} รายการ ดูได้ในแท็บข้อเสนอแนะ</p>}
              </Notice>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`คะแนนเฉลี่ย ${a.sections.length} ด้าน (เต็ม 5.00)`}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 20, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e2da" />
                <XAxis dataKey="name" tick={{ fontSize: 13 }} />
                <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [Number(v).toFixed(2), 'ค่าเฉลี่ย']} />
                <Bar dataKey="mean" fill="#185c47" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="mean" position="top" formatter={(v) => Number(v).toFixed(2)} style={{ fontSize: 13, fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <div className="grid gap-4">
          <Card title="หัวข้อที่ได้คะแนนสูงสุด 3 อันดับ">
            <ol className="grid gap-1.5 text-sm">
              {a.strengths.map((s, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3">
                  <span><span className="text-muted">{s.sectionTitle} · </span>{s.label}</span>
                  <span className="num font-semibold text-ok">{fmt(s.mean)}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card title="หัวข้อที่ควรเร่งพัฒนา 3 อันดับ">
            <ol className="grid gap-1.5 text-sm">
              {a.weaknesses.map((s, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3">
                  <span><span className="text-muted">{s.sectionTitle} · </span>{s.label}</span>
                  <span className="num font-semibold text-accent">{fmt(s.mean)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
