import Papa from 'papaparse';
import { ImportError, pickSheet } from '../engine/parse';
import type { FormProfile } from '../engine/profiles';

/** อ่านไฟล์ CSV หรือ XLSX เป็นตารางดิบ (ประมวลผลในเบราว์เซอร์ ไม่อัปโหลดไปที่ใด) */
export async function readFileToGrid(file: File, profile: FormProfile): Promise<{ grid: unknown[][]; sheetName?: string }> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.tsv') || file.type === 'text/csv') {
    const text = await file.text();
    const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' });
    return { grid: res.data };
  }
  if (name.endsWith('.xlsx')) {
    // โหลดตัวอ่าน Excel เมื่อใช้จริงเท่านั้น
    const { default: readXlsxFile } = await import('read-excel-file/browser');
    const sheets = await readXlsxFile(file);
    const picked = pickSheet(sheets as { sheet: string; data: unknown[][] }[], profile);
    return { grid: picked.data, sheetName: picked.sheet };
  }
  throw new ImportError('รองรับเฉพาะไฟล์ .csv และ .xlsx');
}

export function downloadText(filename: string, text: string, type = 'text/plain') {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
