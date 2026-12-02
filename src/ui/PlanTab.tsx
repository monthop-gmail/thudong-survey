import type { PlanRow } from '../engine/report';
import { EMPTY_AGENDA_META } from '../engine/report';
import { fmt } from '../engine/stats';
import type { AgendaMeta, Cohort, PlanRowEdit } from '../engine/types';
import { Badge, Button, Card, Field, inputClass } from './components';

interface Props {
  cohort: Cohort;
  plan: PlanRow[];
  agendaText: string;
  onUpdate: (patch: Partial<Cohort>) => void;
}

const cellInput = 'w-full min-h-9 rounded-md border border-line bg-surface px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-brand';

function PlanTable({ rows, onEdit }: { rows: PlanRow[]; onEdit: (id: string, patch: PlanRowEdit) => void }) {
  if (rows.length === 0) return <p className="text-sm text-muted">ไม่มีประเด็นในกลุ่มนี้</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line-strong bg-subtle text-left">
            <th scope="col" className="w-[24%] px-2 py-2 font-semibold">ประเด็นปัญหา</th>
            <th scope="col" className="w-[8%] px-2 py-2 text-right font-semibold">จำนวน</th>
            <th scope="col" className="w-[30%] px-2 py-2 font-semibold">แนวทางปฏิบัติ</th>
            <th scope="col" className="w-[22%] px-2 py-2 font-semibold">เป้าหมายความสำเร็จ</th>
            <th scope="col" className="w-[16%] px-2 py-2 font-semibold">ผู้รับผิดชอบ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="border-b border-line align-top last:border-0">
              <td className="px-2 py-2">
                <div className="font-semibold">{p.issue}</div>
                <div className="text-xs text-muted">{p.dept}</div>
                {p.chronic && <div className="mt-1"><Badge tone="danger">เรื้อรังข้ามรุ่น</Badge></div>}
              </td>
              <td className="num px-2 py-2 text-right">
                {p.count}
                <div className="text-xs text-muted">{fmt(p.pct, 1)}%</div>
              </td>
              <td className="px-2 py-2">
                <textarea aria-label={`แนวทางปฏิบัติ: ${p.issue}`} rows={3} className={cellInput} value={p.action} onChange={(e) => onEdit(p.id, { action: e.target.value })} />
              </td>
              <td className="px-2 py-2">
                <textarea aria-label={`เป้าหมาย: ${p.issue}`} rows={3} className={cellInput} value={p.kpi} onChange={(e) => onEdit(p.id, { kpi: e.target.value })} />
              </td>
              <td className="px-2 py-2">
                <input aria-label={`ผู้รับผิดชอบ: ${p.issue}`} className={cellInput} placeholder="ระบุชื่อ/ฝ่าย" value={p.owner} onChange={(e) => onEdit(p.id, { owner: e.target.value })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PlanTab({ cohort, plan, agendaText, onUpdate }: Props) {
  const meta = cohort.agendaMeta ?? EMPTY_AGENDA_META;
  const setMeta = (patch: Partial<AgendaMeta>) => onUpdate({ agendaMeta: { ...meta, ...patch } });
  const onEdit = (id: string, patch: PlanRowEdit) => onUpdate({ planEdits: { ...cohort.planEdits, [id]: { ...cohort.planEdits?.[id], ...patch } } });
  const edited = cohort.agendaText !== undefined;

  return (
    <div className="grid gap-4">
      <Card title="แผนปฏิบัติการระยะเร่งด่วน" hint="ประเด็นที่มีผู้สะท้อนในรุ่นนี้ เรียงตามจำนวน แก้แนวทาง เป้าหมาย และผู้รับผิดชอบได้ในตาราง">
        <PlanTable rows={plan.filter((p) => p.phase === 'urgent')} onEdit={onEdit} />
      </Card>
      <Card title="แผนปฏิบัติการระยะกลาง" hint="ประเด็นที่เป็นปัญหาเรื้อรังข้ามรุ่น ควรพิจารณาลงทุนแก้ไขแบบถาวร">
        <PlanTable rows={plan.filter((p) => p.phase === 'mid')} onEdit={onEdit} />
      </Card>

      <Card title="ร่างระเบียบวาระการประชุม" hint="กรอกข้อมูลหัวกระดาษ ระบบจะเติมลงในร่างให้ และแก้ข้อความในกล่องด้านล่างได้โดยตรง">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="วันที่ประชุม"><input className={inputClass} value={meta.date} onChange={(e) => setMeta({ date: e.target.value })} /></Field>
          <Field label="เวลา"><input className={inputClass} value={meta.time} onChange={(e) => setMeta({ time: e.target.value })} /></Field>
          <Field label="สถานที่"><input className={inputClass} value={meta.place} onChange={(e) => setMeta({ place: e.target.value })} /></Field>
          <Field label="ประธานที่ประชุม"><input className={inputClass} value={meta.chair} onChange={(e) => setMeta({ chair: e.target.value })} /></Field>
          <Field label="กำหนดส่งแผนรายฝ่าย"><input className={inputClass} value={meta.deadline} onChange={(e) => setMeta({ deadline: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {edited ? <Badge tone="warn">แก้ไขเองแล้ว — ตัวเลขจะไม่อัปเดตตามข้อมูล</Badge> : <Badge tone="brand">สร้างจากข้อมูลอัตโนมัติ</Badge>}
          {edited && <Button onClick={() => onUpdate({ agendaText: undefined })}>สร้างใหม่จากข้อมูล</Button>}
        </div>
        <textarea
          aria-label="ร่างระเบียบวาระการประชุม"
          className="mt-3 min-h-[28rem] w-full rounded-lg border border-line-strong bg-surface p-3 text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-brand"
          value={agendaText}
          onChange={(e) => onUpdate({ agendaText: e.target.value })}
        />
      </Card>
    </div>
  );
}
