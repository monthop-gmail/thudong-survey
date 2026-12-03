import Dexie, { type Table } from 'dexie';
import type { Cohort } from '../engine/types';

/** ข้อมูลทุกรุ่นเก็บใน IndexedDB ของเบราว์เซอร์เครื่องนี้เท่านั้น ไม่ส่งออกไปที่ใด */
class SurveyDB extends Dexie {
  cohorts!: Table<Cohort, string>;
  constructor() {
    super('thudong-survey');
    this.version(1).stores({ cohorts: 'id, name' });
  }
}

export const db = new SurveyDB();

export const listCohorts = () => db.cohorts.toArray();
export const saveCohort = (c: Cohort) => db.cohorts.put(c);
export const deleteCohort = (id: string) => db.cohorts.delete(id);

export interface Backup {
  app: 'thudong-survey';
  version: 1;
  exportedAt: string;
  cohorts: Cohort[];
}

export async function exportBackup(): Promise<Backup> {
  return { app: 'thudong-survey', version: 1, exportedAt: new Date().toISOString(), cohorts: await listCohorts() };
}

export async function importBackup(raw: unknown): Promise<number> {
  const b = raw as Partial<Backup>;
  if (!b || b.app !== 'thudong-survey' || !Array.isArray(b.cohorts)) {
    throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองข้อมูลของระบบ');
  }
  const valid = b.cohorts.filter((c) => c && typeof c.id === 'string' && Array.isArray(c.rows) && c.settings);
  await db.cohorts.bulkPut(valid);
  return valid.length;
}
