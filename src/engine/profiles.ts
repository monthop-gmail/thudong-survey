/**
 * โปรไฟล์ฟอร์ม: บอกว่าแต่ละคอลัมน์ของไฟล์ผลตอบกลับคืออะไร
 *
 * engine อ่านข้อมูลตาม "ลำดับคอลัมน์" เสมอ ไม่จับคู่ชื่อหัวตาราง เพราะหัวตารางของแต่ละรุ่น
 * ต่างภาษากันและมีชื่อซ้ำ ถ้ารุ่นเก่า (เช่น 65, 66-1, 66-2) ใช้ฟอร์มต่างจากนี้
 * ให้เพิ่มโปรไฟล์ใหม่ในไฟล์นี้ โดยใช้ `key` ของข้อเดิมกับข้อที่ถามเรื่องเดียวกัน
 * เพื่อให้หน้าแนวโน้มเทียบข้ามรุ่นได้
 */

export type Scale = 'level' | 'satisfaction';
export type Audience = 'student' | 'all';

export interface ProfileItem {
  /** index คอลัมน์ (เริ่มที่ 0) */
  idx: number;
  /** รหัสคงที่ของข้อ ใช้เทียบข้ามโปรไฟล์ */
  key: string;
  label: string;
}

export interface ProfileSection {
  id: string;
  title: string;
  shortTitle: string;
  scale: Scale;
  audience: Audience;
  items: ProfileItem[];
}

export interface FormProfile {
  id: string;
  name: string;
  minColumns: number;
  timestampIdx: number;
  statusIdx: number;
  sections: ProfileSection[];
  commentIdx: number[];
  impressionIdx: number;
  suggestionIdx: number;
}

export const WP_THUDONG_32: FormProfile = {
  id: 'wp-thudong-32',
  name: 'แบบสอบถามสอบภาคสนามธุดงค์ (32 คอลัมน์)',
  minColumns: 32,
  timestampIdx: 0,
  statusIdx: 1,
  sections: [
    {
      id: 'knowledge',
      title: 'ด้านที่ 1: ความรู้ธรรมะและสมาธิ',
      shortTitle: 'ความรู้',
      scale: 'level',
      audience: 'student',
      items: [
        { idx: 2, key: 'k1', label: '1. ประวัติพระอาจารย์หลวงพ่อ' },
        { idx: 3, key: 'k2', label: '2. เกร็ดธรรมะ' },
        { idx: 4, key: 'k3', label: '3. ความรู้เกี่ยวกับสมาธิ' },
        { idx: 5, key: 'k4', label: '4. ความรู้เกี่ยวกับการธุดงค์' },
        { idx: 6, key: 'k5', label: '5. ประโยชน์ของสมาธิ' },
        { idx: 7, key: 'k6', label: '6. ชวนะจิตในการแก้ปัญหา' },
        { idx: 8, key: 'k7', label: '7. การนำสมาธิไปใช้ในชีวิตประจำวัน' },
      ],
    },
    {
      id: 'virtue',
      title: 'ด้านที่ 2: คุณธรรมที่ได้รับการพัฒนา',
      shortTitle: 'คุณธรรม',
      scale: 'level',
      audience: 'student',
      items: [
        { idx: 10, key: 'v1', label: '1. มีเมตตา' },
        { idx: 11, key: 'v2', label: '2. มีเหตุผล' },
        { idx: 12, key: 'v3', label: '3. มีความรับผิดชอบ' },
        { idx: 13, key: 'v4', label: '4. มีวินัย' },
        { idx: 14, key: 'v5', label: '5. มีความอดทน' },
        { idx: 15, key: 'v6', label: '6. มีความเสียสละ' },
        { idx: 16, key: 'v7', label: '7. รู้จักให้อภัย' },
      ],
    },
    {
      id: 'activity',
      title: 'ด้านที่ 3: รูปแบบและกิจกรรมธุดงค์',
      shortTitle: 'กิจกรรม',
      scale: 'satisfaction',
      audience: 'all',
      items: [
        { idx: 18, key: 'a1', label: '1) กำหนดการ' },
        { idx: 19, key: 'a2', label: '2) เส้นทางเดินธุดงค์' },
        { idx: 20, key: 'a3', label: '3) พี่เลี้ยง นศ. / การกำกับแถวเดินธุดงค์' },
        { idx: 21, key: 'a4', label: '4) ศาสนพิธี (เปิด, ปิด, สวดมนต์, บรรยายธรรม)' },
        { idx: 22, key: 'a5', label: '5) พิธีกล่าวแสดงความรู้สึก' },
        { idx: 23, key: 'a6', label: '6) จัดงานได้ตรงตามวัตถุประสงค์งานธุดงค์' },
      ],
    },
    {
      id: 'facility',
      title: 'ด้านที่ 4: การจัดการและสิ่งอำนวยความสะดวก',
      shortTitle: 'การจัดการ',
      scale: 'satisfaction',
      audience: 'all',
      items: [
        { idx: 24, key: 'f1', label: '1) การประชาสัมพันธ์ทั้งภายใน/ภายนอกงาน' },
        { idx: 25, key: 'f2', label: '2) การติดต่อประสานงาน/อำนวยความสะดวก' },
        { idx: 26, key: 'f3', label: '3) บรรยากาศสถานที่จัดงาน' },
        { idx: 27, key: 'f4', label: '4) เต็นท์/ที่พัก' },
        { idx: 28, key: 'f5', label: '5) อาหารและเครื่องดื่ม' },
        { idx: 29, key: 'f6', label: '6) ห้องอาบน้ำและห้องสุขา' },
      ],
    },
  ],
  commentIdx: [9, 17],
  impressionIdx: 30,
  suggestionIdx: 31,
};

export const PROFILES: Record<string, FormProfile> = {
  [WP_THUDONG_32.id]: WP_THUDONG_32,
};

export const DEFAULT_PROFILE = WP_THUDONG_32;

export function getProfile(id: string): FormProfile {
  return PROFILES[id] ?? DEFAULT_PROFILE;
}
