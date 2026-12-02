import type { ReactNode } from 'react';
import type { Status } from '../engine/types';

export function Card({ title, hint, children, className = '' }: { title?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-4 shadow-sm sm:p-5 ${className}`}>
      {title && (
        <header className="mb-3">
          <h3 className="text-base font-semibold">{title}</h3>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

type Tone = 'neutral' | 'brand' | 'warn' | 'danger' | 'ok';
const TONES: Record<Tone, string> = {
  neutral: 'bg-subtle text-ink-2 border-line',
  brand: 'bg-brand-soft text-brand border-brand/20',
  warn: 'bg-accent-soft text-accent border-accent/30',
  danger: 'bg-danger-soft text-danger border-danger/30',
  ok: 'bg-ok-soft text-ok border-ok/30',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>;
}

export function Notice({ tone = 'neutral', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div className={`rounded-lg border p-3 text-sm ${TONES[tone]}`}>
      {title && <div className="mb-1 font-semibold">{title}</div>}
      <div className="text-ink-2">{children}</div>
    </div>
  );
}

const STATUS_SHORT: Record<Status, string> = { student: 'นักศึกษา', staff: 'คณะทำงาน', observer: 'ผู้สังเกตการณ์', unknown: 'ไม่ระบุ' };
const STATUS_TONE: Record<Status, Tone> = { student: 'brand', staff: 'warn', observer: 'neutral', unknown: 'neutral' };

export function StatusBadge({ status }: { status: Status }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_SHORT[status]}</Badge>;
}

export function DataTable({ head, rows, numericFrom = 1, compact = false }: { head: ReactNode[]; rows: ReactNode[][]; numericFrom?: number; compact?: boolean }) {
  const pad = compact ? 'px-2 py-1.5' : 'px-3 py-2';
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line-strong bg-subtle text-left">
            {head.map((h, i) => (
              <th key={i} scope="col" className={`${pad} font-semibold whitespace-nowrap ${i >= numericFrom ? 'text-right' : ''}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-line last:border-0">
              {r.map((c, ci) => (
                <td key={ci} className={`${pad} align-top ${ci >= numericFrom ? 'num text-right whitespace-nowrap' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const styles = {
    primary: 'bg-brand text-white border-brand hover:bg-brand-hover',
    secondary: 'bg-surface text-ink border-line-strong hover:bg-subtle',
    danger: 'bg-surface text-danger border-danger/40 hover:bg-danger-soft',
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export const inputClass =
  'w-full min-h-10 rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand';

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function DeltaText({ value, text }: { value: number | null; text: string }) {
  if (value === null) return <span className="text-muted">–</span>;
  const r = Math.round(value * 100) / 100;
  const cls = r > 0 ? 'text-ok' : r < 0 ? 'text-danger' : 'text-muted';
  return <span className={`num font-semibold ${cls}`}>{text}</span>;
}

/** แท่งกราฟแนวนอนแบบเบา ใช้แทนกราฟในตารางและรายการจัดอันดับ */
export function BarRow({ label, value, max, suffix, tone = 'brand' }: { label: ReactNode; value: number; max: number; suffix?: string; tone?: 'brand' | 'accent' }) {
  const width = max > 0 ? Math.max((value / max) * 100, value > 0 ? 2 : 0) : 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-1.5 text-sm">
      <div className="min-w-0">{label}</div>
      <div className="num font-semibold">
        {value}
        {suffix && <span className="ml-1 font-normal text-muted">{suffix}</span>}
      </div>
      <div className="col-span-2 h-2 overflow-hidden rounded-full bg-subtle">
        <div className={`h-full rounded-full ${tone === 'brand' ? 'bg-brand' : 'bg-accent'}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}
