import type { RulesConfig } from './types';

const HEALTH_KEYWORDS = [
  'เจ็บ',
  'ปวด',
  'เหนื่อย',
  'เพลีย',
  'เวียนหัว',
  'หน้ามืด',
  'หายใจ',
  'ตั้งครรภ์',
  'ท้อง',
  'มะเร็ง',
  'เบาหวาน',
  'ความดัน',
  'ไทรอยด์',
  'ยา',
  'โรค',
  'อาการ',
  'เลือดออก',
  'แพ้',
  'ชัก',
  'ทำร้าย',
  'วินิจฉัย',
  'รักษา',
  'ยีน',
  'พันธุกรรม',
];

export function answerGeneralFaqOnly(question: string, rules: RulesConfig): string {
  const normalized = question.trim().toLowerCase();
  if (!normalized) {
    return 'สามารถสอบถามข้อมูลทั่วไปได้ เช่น เก็บตัวอย่างที่ไหน รอผลกี่วัน หรือการเตรียมตัวก่อนตรวจครับ';
  }

  if (HEALTH_KEYWORDS.some((kw) => normalized.includes(kw))) {
    return 'ส่วนถาม-ตอบทั่วไปใช้สำหรับข้อมูลขั้นตอนบริการเท่านั้น หากต้องการประเมินรายการตรวจหรือมีคำถามด้านสุขภาพ กรุณาใช้แบบสอบถามตามตารางกฎหรือกด "คุยกับเจ้าหน้าที่" ครับ';
  }

  for (const faq of rules.generalFaqs) {
    if (faq.keywords.some((kw) => normalized.includes(kw.toLowerCase()))) {
      return faq.answer;
    }
  }

  return 'ขออภัย ระบบตอบเฉพาะคำถามทั่วไปเกี่ยวกับขั้นตอนบริการ (เช่น สถานที่เก็บตัวอย่าง ระยะเวลารายงานผล) หากต้องการข้อมูลเพิ่มเติมกรุณากด "คุยกับเจ้าหน้าที่" ครับ';
}
