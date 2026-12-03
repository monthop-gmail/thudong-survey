import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteCohort, exportBackup, importBackup, listCohorts, saveCohort } from './data/db';
import { analyzeCohort, type CohortAnalysis } from './engine/analyze';
import { ImportError, parseGrid } from './engine/parse';
import { DEFAULT_PROFILE, getProfile } from './engine/profiles';
import { buildActionPlan, buildAgendaText, buildFullMarkdown, buildSlides, EMPTY_AGENDA_META } from './engine/report';
import { generateSampleGrid, SAMPLE_SPECS } from './engine/sample';
import { cohortSortKey, computeTrend } from './engine/trend';
import type { Cohort } from './engine/types';
import { downloadText, readFileToGrid } from './io/readFile';
import { Badge, Button, Card, Field, inputClass, Notice } from './ui/components';
import ExportTab, { PrintReport } from './ui/ExportTab';
import FeedbackTab from './ui/FeedbackTab';
import OverviewTab from './ui/OverviewTab';
import PlanTab from './ui/PlanTab';
import StatsTab from './ui/StatsTab';
import TrendTab from './ui/TrendTab';

const TABS = [
  { id: 'overview', label: 'สรุปภาพรวม' },
  { id: 'stats', label: 'สถิติรายหัวข้อ' },
  { id: 'trend', label: 'แนวโน้มหลายรุ่น' },
  { id: 'feedback', label: 'ข้อเสนอแนะ 7 ฝ่าย' },
  { id: 'plan', label: 'แผนปฏิบัติการ & วาระ' },
  { id: 'export', label: 'สไลด์ & ส่งออก' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const tabFromHash = (): TabId => {
  const h = window.location.hash.replace('#', '');
  return TABS.some((t) => t.id === h) ? (h as TabId) : 'overview';
};

const sortCohorts = (list: Cohort[]) => [...list].sort((a, b) => cohortSortKey(a.name) - cohortSortKey(b.name) || a.name.localeCompare(b.name, 'th'));

/** เดาชื่อรุ่นจากชื่อไฟล์ เช่น "69/1_แบบสอบถาม….csv" หรือ "69-1 …" → "69/1" */
function guessCohortName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  const m = base.match(/(?:^|\D)(\d{2})[\/_\-. ](\d)(?:\D|$)/);
  return m ? `${m[1]}/${m[2]}` : base.slice(0, 40);
}

type Message = { tone: 'ok' | 'warn' | 'danger'; text: string; details?: string[] };

export default function App() {
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async (preferId?: string) => {
    const list = sortCohorts(await listCohorts());
    setCohorts(list);
    setSelectedId((cur) => {
      const want = preferId ?? cur;
      if (want && list.some((c) => c.id === want)) return want;
      return list.length ? list[list.length - 1].id : null;
    });
  }, []);

  useEffect(() => {
    reload()
      .catch(() => setMessage({ tone: 'danger', text: 'เปิดที่เก็บข้อมูลในเบราว์เซอร์ไม่ได้ ตรวจว่าไม่ได้ใช้โหมดส่วนตัวที่ปิดการเก็บข้อมูล' }))
      .finally(() => setLoading(false));
  }, [reload]);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const goTab = (id: TabId) => {
    window.location.hash = id;
    setTab(id);
  };

  const cohortsRef = useRef(cohorts);
  cohortsRef.current = cohorts;
  const updateCohort = useCallback((id: string, patch: Partial<Cohort>) => {
    const current = cohortsRef.current.find((c) => c.id === id);
    if (!current) return;
    const changed = { ...current, ...patch };
    cohortsRef.current = cohortsRef.current.map((c) => (c.id === id ? changed : c));
    setCohorts(cohortsRef.current);
    void saveCohort(changed);
  }, []);

  // วิเคราะห์ใหม่เฉพาะรุ่นที่ข้อมูลหรือการตั้งค่าเปลี่ยน (การแก้แผน/วาระไม่กระทบผลวิเคราะห์)
  const cache = useRef(new Map<string, { rows: Cohort['rows']; key: string; analysis: CohortAnalysis }>());
  const analyses = useMemo(() => {
    const alive = new Set(cohorts.map((c) => c.id));
    for (const id of cache.current.keys()) if (!alive.has(id)) cache.current.delete(id);
    return cohorts.map((c) => {
      const key = `${c.name}|${c.dateRange}|${c.profileId}|${JSON.stringify(c.settings)}`;
      const hit = cache.current.get(c.id);
      if (hit && hit.rows === c.rows && hit.key === key) return hit.analysis;
      const analysis = analyzeCohort(c, getProfile(c.profileId));
      cache.current.set(c.id, { rows: c.rows, key, analysis });
      return analysis;
    });
  }, [cohorts]);

  const cohort = cohorts.find((c) => c.id === selectedId) ?? null;
  const analysis = analyses.find((a) => a.cohortId === selectedId) ?? null;
  // เทียบแนวโน้มเฉพาะรุ่นประเภทเดียวกับรุ่นที่เลือก ข้อมูลตัวอย่างจะไม่ปนกับข้อมูลจริง
  const selectedIsSample = !!cohort?.isSample;
  const trend = useMemo(() => {
    const ids = new Set(cohorts.filter((c) => !!c.isSample === selectedIsSample).map((c) => c.id));
    const peers = analyses.filter((a) => ids.has(a.cohortId));
    return peers.length ? computeTrend(peers) : null;
  }, [analyses, cohorts, selectedIsSample]);

  const report = useMemo(() => {
    if (!cohort || !analysis) return null;
    const plan = buildActionPlan(analysis, trend, cohort.planEdits);
    const agendaText = cohort.agendaText ?? buildAgendaText(analysis, plan, cohort.agendaMeta ?? EMPTY_AGENDA_META);
    const slides = buildSlides(analysis, plan, trend);
    return { plan, agendaText, slides, markdown: buildFullMarkdown(analysis, plan, agendaText, slides, trend) };
  }, [cohort, analysis, trend]);

  const onPickFile = (file: File | undefined) => {
    if (!file) return;
    setPendingFile(file);
    setPendingName(guessCohortName(file.name));
    setMessage(null);
  };

  const doImport = async () => {
    if (!pendingFile) return;
    const name = pendingName.trim();
    if (!name) {
      setMessage({ tone: 'warn', text: 'กรอกชื่อรุ่นก่อนนำเข้า เช่น 69/1' });
      return;
    }
    setBusy(true);
    try {
      const { grid, profile, sheetName } = await readFileToGrid(pendingFile);
      const parsed = parseGrid(grid, profile);
      const existing = cohorts.find((c) => c.name === name);
      if (existing && !window.confirm(`มีรุ่น "${name}" อยู่แล้ว ต้องการแทนที่ข้อมูลเดิมหรือไม่ (การตั้งค่ายอดรายชื่อจะคงไว้)`)) return;
      const next: Cohort = {
        id: existing?.id ?? crypto.randomUUID(),
        name,
        dateRange: parsed.dateRange,
        profileId: profile.id,
        sourceName: pendingFile.name + (sheetName ? ` (แผ่นงาน ${sheetName})` : ''),
        importedAt: new Date().toISOString(),
        settings: existing?.settings ?? { population: { student: 0, staff: 0, observer: 0 }, anomalyMode: 'keep_overall' },
        rows: parsed.rows,
        planEdits: existing?.planEdits,
        agendaMeta: existing?.agendaMeta,
      };
      await saveCohort(next);
      await reload(next.id);
      setMessage({ tone: 'ok', text: `นำเข้ารุ่น ${name} แล้ว ${parsed.rows.length} แถว — กรอกยอดรายชื่อตั้งต้นในแท็บสรุปภาพรวมเพื่อคำนวณอัตราการตอบกลับ`, details: [...(profile.id === DEFAULT_PROFILE.id ? [] : [`ตรวจพบฟอร์มรุ่นเก่า: ${profile.name}`]), ...parsed.warnings] });
      setPendingFile(null);
      setPendingName('');
      setImportOpen(false);
      if (fileRef.current) fileRef.current.value = '';
      goTab('overview');
    } catch (err) {
      setMessage({
        tone: 'danger',
        text: err instanceof ImportError ? err.message : 'อ่านไฟล์ไม่สำเร็จ ตรวจว่าเป็นไฟล์ .csv หรือ .xlsx ที่ส่งออกจาก Google Sheets และไฟล์ไม่เสียหาย',
      });
    } finally {
      setBusy(false);
    }
  };

  const loadSamples = async () => {
    setBusy(true);
    try {
      for (const [i, spec] of SAMPLE_SPECS.entries()) {
        const parsed = parseGrid(generateSampleGrid(spec), DEFAULT_PROFILE);
        await saveCohort({
          id: `sample-${i + 1}`,
          name: spec.name,
          dateRange: parsed.dateRange,
          profileId: DEFAULT_PROFILE.id,
          sourceName: 'ข้อมูลตัวอย่างสังเคราะห์',
          importedAt: new Date().toISOString(),
          isSample: true,
          settings: { population: spec.population, anomalyMode: 'keep_overall' },
          rows: parsed.rows,
        });
      }
      await reload(`sample-${SAMPLE_SPECS.length}`);
      setMessage({ tone: 'ok', text: 'โหลดข้อมูลตัวอย่าง 3 รุ่นแล้ว (ข้อมูลสังเคราะห์ ไม่ใช่ผลประเมินจริง)' });
      setImportOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const removeCohort = async () => {
    if (!cohort) return;
    if (!window.confirm(`ลบรุ่น "${cohort.name}" ออกจากเครื่องนี้ ข้อมูลและการตั้งค่าของรุ่นนี้จะหายถาวร`)) return;
    await deleteCohort(cohort.id);
    await reload();
    setMessage({ tone: 'ok', text: `ลบรุ่น ${cohort.name} แล้ว` });
  };

  const doBackup = async () => {
    const backup = await exportBackup();
    downloadText(`thudong-survey-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup), 'application/json');
  };

  const doRestore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const n = await importBackup(JSON.parse(await file.text()));
      await reload();
      setMessage({ tone: 'ok', text: `กู้คืนข้อมูล ${n} รุ่นแล้ว` });
      setImportOpen(false);
    } catch (err) {
      setMessage({ tone: 'danger', text: err instanceof Error && !(err instanceof SyntaxError) ? err.message : 'ไฟล์สำรองข้อมูลอ่านไม่ได้' });
    } finally {
      if (backupRef.current) backupRef.current.value = '';
    }
  };

  const importPanel = (
    <Card title="นำเข้าข้อมูล" hint="ไฟล์ผลตอบกลับจาก Google Forms / Google Sheets (.csv หรือ .xlsx) ระบบตรวจให้เองว่าเป็นฟอร์มรุ่นใด (65, 66/1 หรือมาตรฐาน 32 คอลัมน์) ไฟล์ถูกประมวลผลในเบราว์เซอร์นี้เท่านั้น ไม่ถูกส่งออกไปที่ใด">
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
        <Field label="ไฟล์ผลตอบกลับ">
          <input ref={fileRef} className={inputClass} type="file" accept=".csv,.xlsx" onChange={(e) => onPickFile(e.target.files?.[0])} />
        </Field>
        <Field label="ชื่อรุ่น">
          <input className={inputClass} placeholder="เช่น 69/1" value={pendingName} onChange={(e) => setPendingName(e.target.value)} />
        </Field>
        <Button variant="primary" disabled={!pendingFile || busy} onClick={doImport}>{busy ? 'กำลังนำเข้า…' : 'นำเข้า'}</Button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button disabled={busy} onClick={loadSamples}>โหลดข้อมูลตัวอย่าง 3 รุ่น</Button>
        <Button disabled={cohorts.length === 0} onClick={doBackup}>สำรองข้อมูลทุกรุ่น (.json)</Button>
        <Button onClick={() => backupRef.current?.click()}>กู้คืนจากไฟล์สำรอง</Button>
        <input ref={backupRef} type="file" accept="application/json,.json" className="sr-only" aria-label="เลือกไฟล์สำรองข้อมูล" tabIndex={-1} onChange={(e) => doRestore(e.target.files?.[0])} />
      </div>
      <p className="mt-3 text-xs text-muted">ไฟล์สำรองมีข้อความของผู้ตอบทั้งหมด ควรเก็บและส่งต่อเหมือนไฟล์ต้นฉบับ</p>
    </Card>
  );

  return (
    <>
      <div className="no-print min-h-screen">
        <header className="sticky top-0 z-40 border-b border-line bg-surface shadow-sm">
          <div className="mx-auto flex max-w-[1260px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
              <div className="hidden text-xs font-semibold tracking-wide text-brand sm:block">Thudong Survey Analytics</div>
              <h1 className="text-base font-bold sm:truncate sm:text-lg">ระบบวิเคราะห์แบบสอบถามสอบภาคสนามธุดงค์</h1>
            </div>
            {cohorts.length > 0 && (
              <label className="flex items-center gap-2 text-sm">
                <span className="font-semibold text-ink-2">รุ่น</span>
                <select className={`${inputClass} w-auto`} value={selectedId ?? ''} onChange={(e) => setSelectedId(e.target.value)}>
                  {cohorts.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.rows.length})</option>
                  ))}
                </select>
              </label>
            )}
            <Button variant="primary" onClick={() => setImportOpen(!importOpen)}>{importOpen ? 'ปิด' : 'นำเข้าข้อมูล'}</Button>
          </div>
          {cohort && (
            <nav aria-label="ส่วนของรายงาน" className="mx-auto max-w-[1260px] overflow-x-auto px-2 sm:px-4">
              <ul className="flex gap-1">
                {TABS.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-current={tab === t.id ? 'page' : undefined}
                      onClick={() => goTab(t.id)}
                      className={`min-h-11 border-b-[3px] px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}
                    >
                      {t.label}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </header>

        <main className="mx-auto grid max-w-[1260px] gap-4 px-4 py-5 sm:px-6">
          {message && (
            <Notice tone={message.tone}>
              <div className="flex items-start justify-between gap-3">
                <div role="status">
                  {message.text}
                  {message.details && message.details.length > 0 && (
                    <ul className="mt-1 list-disc pl-5">{message.details.map((d, i) => <li key={i}>{d}</li>)}</ul>
                  )}
                </div>
                <button type="button" className="shrink-0 rounded px-2 text-sm font-semibold underline" onClick={() => setMessage(null)}>ปิด</button>
              </div>
            </Notice>
          )}

          {(importOpen || (!loading && cohorts.length === 0)) && importPanel}

          {loading && <p className="text-sm text-muted">กำลังเปิดข้อมูลในเครื่อง…</p>}

          {!loading && cohorts.length === 0 && (
            <Card title="เริ่มต้นใช้งาน">
              <p className="text-sm text-ink-2">
                ยังไม่มีข้อมูลในเครื่องนี้ นำเข้าไฟล์ผลตอบกลับของแต่ละรุ่นจากด้านบน หรือโหลดข้อมูลตัวอย่างเพื่อดูหน้าตารายงานก่อน
                เมื่อมีตั้งแต่ 2 รุ่นขึ้นไป ระบบจะเทียบแนวโน้มและตรวจปัญหาเรื้อรังข้ามรุ่นให้
              </p>
            </Card>
          )}

          {cohort && analysis && report && (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                <span>ไฟล์: {cohort.sourceName}</span>
                {cohort.isSample && <Badge tone="warn">ข้อมูลตัวอย่างสังเคราะห์</Badge>}
                {cohort.profileId !== DEFAULT_PROFILE.id && <Badge>{getProfile(cohort.profileId).name}</Badge>}
                <span className="ml-auto">
                  <Button variant="danger" onClick={removeCohort}>ลบรุ่นนี้</Button>
                </span>
              </div>
              {tab === 'overview' && <OverviewTab cohort={cohort} analysis={analysis} onUpdate={(p) => updateCohort(cohort.id, p)} />}
              {tab === 'stats' && <StatsTab analysis={analysis} />}
              {tab === 'trend' && trend && <TrendTab trend={trend} />}
              {tab === 'feedback' && <FeedbackTab key={cohort.id} analysis={analysis} />}
              {tab === 'plan' && <PlanTab cohort={cohort} plan={report.plan} agendaText={report.agendaText} onUpdate={(p) => updateCohort(cohort.id, p)} />}
              {tab === 'export' && <ExportTab analysis={analysis} slides={report.slides} markdown={report.markdown} />}
            </>
          )}
        </main>

        <footer className="mx-auto max-w-[1260px] px-4 pb-8 text-xs text-muted sm:px-6">
          ข้อมูลทั้งหมดเก็บในเบราว์เซอร์ของเครื่องนี้เท่านั้น ไม่มีการส่งขึ้นเซิร์ฟเวอร์ · ใช้งานแบบออฟไลน์ได้หลังเปิดครั้งแรก
        </footer>
      </div>

      {analysis && report && <PrintReport analysis={analysis} plan={report.plan} agendaText={report.agendaText} slides={report.slides} trend={trend} />}
    </>
  );
}
