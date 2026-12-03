import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CohortAnalysis } from '../engine/analyze';
import { fmt, fmtDelta } from '../engine/stats';
import { Card, DataTable, DeltaText } from './components';

const shorten = (s: string) => (s.length > 30 ? `${s.slice(0, 29)}…` : s);

export default function StatsTab({ analysis: a }: { analysis: CohortAnalysis }) {
  const gapItems = a.sections.filter((s) => s.section.audience === 'all').flatMap((s) => s.items);
  const hasStaff = gapItems.some((i) => i.staff.n > 0);
  const gapData = gapItems.map((i) => ({
    name: shorten(i.item.label.replace(/\s*\(.*\)$/, '')),
    student: i.student.mean !== null ? Number(i.student.mean.toFixed(2)) : null,
    staff: i.staff.mean !== null ? Number(i.staff.mean.toFixed(2)) : null,
  }));
  const sortedGap = [...gapItems].sort((x, y) => (x.gap ?? 0) - (y.gap ?? 0));

  return (
    <div className="grid gap-4">
      <Card title="เปรียบเทียบมุมมอง: นักศึกษา เทียบกับ คณะทำงาน" hint="ส่วนต่าง = คะแนนเฉลี่ยคณะทำงาน − นักศึกษา ค่าติดลบมากคือจุดที่ทีมงานเห็นปัญหามากกว่าผู้เข้าสอบ">
        {hasStaff ? (
          <div className="grid gap-4 xl:grid-cols-2">
            <div style={{ height: Math.max(320, gapData.length * 34) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gapData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e2da" />
                  <XAxis type="number" domain={[3, 5]} tick={{ fontSize: 12 }} allowDataOverflow />
                  <YAxis type="category" dataKey="name" width={215} tick={{ fontSize: 12, width: 400 }} interval={0} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 13 }} />
                  <Bar dataKey="student" name="นักศึกษา" fill="#185c47" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  <Bar dataKey="staff" name="คณะทำงาน" fill="#d97706" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <DataTable
              compact
              head={['หัวข้อ', 'นักศึกษา', 'คณะทำงาน', 'ส่วนต่าง']}
              rows={sortedGap.map((i) => [i.item.label, fmt(i.student.mean), fmt(i.staff.mean), <DeltaText value={i.gap} text={fmtDelta(i.gap)} />])}
            />
          </div>
        ) : (
          <p className="text-sm text-muted">รุ่นนี้ยังไม่มีคำตอบจากคณะทำงาน จึงเปรียบเทียบมุมมองไม่ได้</p>
        )}
      </Card>

      {a.sections.map((s) => (
        <Card
          key={s.section.id}
          title={`${s.section.title} — เฉลี่ย ${fmt(s.grandMean)}`}
          hint={s.section.audience === 'student' ? 'ประเมินเฉพาะนักศึกษาสอบภาคสนาม' : 'ประเมินโดยผู้ตอบทุกกลุ่ม'}
        >
          <DataTable
            head={['หัวข้อ', 'N', 'ค่าเฉลี่ย', 'SD', '5', '4', '3', '2', '1', 'มาก–มากที่สุด']}
            rows={s.items.map((i) => [
              i.item.label,
              i.all.n,
              <span className="font-semibold">{fmt(i.all.mean)}</span>,
              fmt(i.all.sd),
              ...[4, 3, 2, 1, 0].map((lv) => (
                <span>
                  {i.all.dist[lv]}
                  <span className="ml-1 text-xs text-muted">{i.all.n ? `${((i.all.dist[lv] / i.all.n) * 100).toFixed(1)}%` : ''}</span>
                </span>
              )),
              i.all.top2 !== null ? `${fmt(i.all.top2, 1)}%` : '–',
            ])}
          />
        </Card>
      ))}
    </div>
  );
}
