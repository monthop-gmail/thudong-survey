import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHRONIC_MIN_STREAK, CHRONIC_THRESHOLD_PCT } from '../engine/rules';
import { fmt, fmtDelta } from '../engine/stats';
import type { Trend } from '../engine/trend';
import { Badge, Card, DataTable, DeltaText } from './components';

const COLORS = ['#185c47', '#d97706', '#1d4ed8', '#9333ea'];

export default function TrendTab({ trend }: { trend: Trend }) {
  if (trend.cohorts.length < 2) {
    return (
      <Card title="เปรียบเทียบแนวโน้มหลายรุ่น">
        <p className="text-sm text-muted">ต้องมีข้อมูลอย่างน้อย 2 รุ่นจึงจะเทียบแนวโน้มได้ นำเข้าไฟล์ของรุ่นอื่นเพิ่มจากปุ่ม “นำเข้าข้อมูล” ด้านบน</p>
      </Card>
    );
  }
  const lineData = trend.cohorts.map((c, ci) => {
    const point: Record<string, string | number | null> = { name: c.name };
    trend.sections.forEach((s) => {
      const v = s.values[ci];
      point[s.key] = v !== null ? Number(v.toFixed(2)) : null;
    });
    return point;
  });
  const all = trend.sections.flatMap((s) => s.values).filter((v): v is number => v !== null);
  const lo = Math.max(0, Math.floor((Math.min(...all) - 0.15) * 10) / 10);
  const hi = Math.min(5, Math.ceil((Math.max(...all) + 0.1) * 10) / 10);
  const names = trend.cohorts.map((c) => `รุ่น ${c.name}`);
  let lastSection = '';

  return (
    <div className="grid gap-4">
      <Card title="แนวโน้มคะแนนเฉลี่ย 4 ด้าน" hint={`เรียงรุ่นตามเลขในชื่อรุ่น · ผู้ตอบ: ${trend.cohorts.map((c) => `${c.name} = ${c.total} คน`).join(', ')}`}>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e2da" />
              <XAxis dataKey="name" tick={{ fontSize: 13 }} />
              <YAxis domain={[lo, hi]} tick={{ fontSize: 12 }} tickFormatter={(v) => Number(v).toFixed(2)} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 13 }} />
              {trend.sections.map((s, i) => (
                <Line key={s.key} type="monotone" dataKey={s.key} name={s.label.replace(/^ด้านที่ \d: /, '')} stroke={COLORS[i % COLORS.length]} strokeWidth={2.5} dot={{ r: 4 }} connectNulls isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3">
          <DataTable
            head={['ด้านการประเมิน', ...names, 'เทียบรุ่นก่อน', 'เทียบรุ่นแรก']}
            rows={trend.sections.map((s) => [
              s.label,
              ...s.values.map((v) => fmt(v)),
              <DeltaText value={s.deltaPrev} text={fmtDelta(s.deltaPrev)} />,
              <DeltaText value={s.deltaFirst} text={fmtDelta(s.deltaFirst)} />,
            ])}
          />
        </div>
      </Card>

      <Card title="เปรียบเทียบคะแนนรายหัวข้อ" hint="ส่วนต่างคิดจากรุ่นล่าสุด เทียบกับรุ่นก่อนหน้าและรุ่นแรกที่มีข้อนั้น">
        <DataTable
          compact
          numericFrom={2}
          head={['หมวด', 'หัวข้อ', ...names, 'เทียบรุ่นก่อน', 'เทียบรุ่นแรก']}
          rows={trend.items.map((r) => {
            const showSection = r.sectionTitle !== lastSection;
            lastSection = r.sectionTitle;
            return [
              <span className={showSection ? 'font-semibold' : 'text-transparent'}>{r.sectionTitle}</span>,
              r.label,
              ...r.values.map((v) => fmt(v)),
              <DeltaText value={r.deltaPrev} text={fmtDelta(r.deltaPrev)} />,
              <DeltaText value={r.deltaFirst} text={fmtDelta(r.deltaFirst)} />,
            ];
          })}
        />
      </Card>

      <Card
        title="ติดตามปัญหาเรื้อรังข้ามรุ่น"
        hint={`นับจากคำสำคัญในข้อเสนอแนะ ร้อยละเทียบผู้ตอบทั้งหมดของรุ่นนั้น · ติดป้ายเรื้อรังเมื่อเกิน ${CHRONIC_THRESHOLD_PCT}% ติดต่อกัน ${CHRONIC_MIN_STREAK} รุ่นขึ้นไปจนถึงรุ่นล่าสุด`}
      >
        <DataTable
          head={['ประเด็นปัญหา', ...names, 'สถานะ']}
          rows={trend.issues.map((i) => [
            i.title,
            ...i.perCohort.map((p) => (
              <span className={(p.pct ?? 0) > CHRONIC_THRESHOLD_PCT ? 'font-semibold' : ''}>
                {p.count} <span className="text-xs text-muted">({fmt(p.pct, 1)}%)</span>
              </span>
            )),
            i.chronic ? <Badge tone="danger">เรื้อรัง {i.streak} รุ่น</Badge> : <span className="text-muted">–</span>,
          ])}
        />
      </Card>
    </div>
  );
}
