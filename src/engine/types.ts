export type Status = 'student' | 'staff' | 'observer' | 'unknown';

/** วิธีจัดการแถวที่เลือกสถานะ "ผู้สังเกตการณ์" ในรุ่นที่ตั้งยอดรายชื่อกลุ่มนี้เป็น 0 */
export type AnomalyMode = 'keep_overall' | 'remap_staff' | 'remap_student' | 'exclude_all';

export interface ResponseRow {
  /** เลขแถวในไฟล์ต้นฉบับ (เริ่มที่ 1 รวมหัวตาราง) */
  row: number;
  /** ค่าประทับเวลาตามที่อ่านได้ */
  timestamp: string;
  /** ประทับเวลาแบบ ISO (เวลาท้องถิ่น) ถ้าแปลงได้ */
  iso: string | null;
  status: Status;
  statusRaw: string;
  /** คะแนน 1–5 เรียงตาม index คอลัมน์ของฟอร์ม, null = ไม่ใช่ข้อคะแนนหรือเว้นว่าง */
  scores: (number | null)[];
  impression: string;
  suggestion: string;
  comments: string[];
}

export interface Population {
  student: number;
  staff: number;
  observer: number;
}

export interface CohortSettings {
  population: Population;
  anomalyMode: AnomalyMode;
}

export interface PlanRowEdit {
  action?: string;
  kpi?: string;
  owner?: string;
}

export interface AgendaMeta {
  date: string;
  time: string;
  place: string;
  chair: string;
  deadline: string;
}

export interface Cohort {
  id: string;
  /** ชื่อรุ่น เช่น 69/1 */
  name: string;
  dateRange: string;
  profileId: string;
  sourceName: string;
  importedAt: string;
  isSample?: boolean;
  settings: CohortSettings;
  rows: ResponseRow[];
  /** การแก้ไขแผนปฏิบัติการ แยกตาม id ของประเด็น */
  planEdits?: Record<string, PlanRowEdit>;
  agendaMeta?: AgendaMeta;
  /** ข้อความวาระที่ผู้ใช้แก้เอง (ถ้าไม่มีจะสร้างจากข้อมูล) */
  agendaText?: string;
}

export interface ItemStats {
  n: number;
  mean: number | null;
  sd: number | null;
  /** จำนวนคำตอบระดับ 1..5 (index 0 = ระดับ 1) */
  dist: [number, number, number, number, number];
  /** ร้อยละของระดับ 4–5 */
  top2: number | null;
}
