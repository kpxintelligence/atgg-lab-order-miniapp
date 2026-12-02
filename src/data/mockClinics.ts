import type { MockClinicProfile, OrderStatus } from '../types';

export const MOCK_CLINICS: MockClinicProfile[] = [
  {
    clinicId: 'CLN-DEMO-01',
    clinicName: 'คลินิกความงาม ลุมพินี เวลเนส (สมมติ)',
    clinicType: 'ความงาม / ชะลอวัย',
    staffName: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
    staffRole: 'พยาบาลผู้ประสานงานคลินิก',
    lineUserId: 'U_MOCK_CLINIC_STAFF_01',
    contactPhone: '02-000-0101 (เบอร์สมมติ)',
    deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ แขวงลุมพินี เขตปทุมวัน กรุงเทพฯ 10330',
  },
  {
    clinicId: 'CLN-DEMO-02',
    clinicName: 'คลินิกสูตินรีเวช สาทรแคร์ (สมมติ)',
    clinicType: 'สูตินรีเวช / มีบุตรยาก',
    staffName: 'คุณณัฐพล รักษาการ (สมมติ)',
    staffRole: 'เจ้าหน้าที่รับส่งสิ่งส่งตรวจ',
    lineUserId: 'U_MOCK_CLINIC_STAFF_02',
    contactPhone: '02-000-0202 (เบอร์สมมติ)',
    deliveryAddress: 'เลขที่ 99/9 อาคารสมมติ ถ.สาทรใต้ แขวงยานนาวา เขตสาทร กรุงเทพฯ 10120',
  },
  {
    clinicId: 'CLN-DEMO-03',
    clinicName: 'คลินิกเวชกรรม อารีย์ เมดิคอล (สมมติ)',
    clinicType: 'เวชกรรมทั่วไป',
    staffName: 'คุณสุภาวดี สมมติกุล (สมมติ)',
    staffRole: 'ผู้จัดการคลินิก',
    lineUserId: 'U_MOCK_CLINIC_STAFF_03',
    contactPhone: '02-000-0303 (เบอร์สมมติ)',
    deliveryAddress: 'ซอยอารีย์ตัวอย่าง ถ.พหลโยธิน แขวงสามเสนใน เขตพญาไท กรุงเทพฯ 10400',
  },
];

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; shortLabel: string; description: string; color: string; bg: string; step: number }
> = {
  pending_review: {
    label: 'รอ ATGG ตรวจสอบ',
    shortLabel: 'รอตรวจ',
    description: 'คลินิกส่งคำสั่งแล้ว รอ Sales Admin ของ ATGG ตรวจและยืนยัน (เป้า ≤ 2 ชม. ทำการ)',
    color: '#b45309',
    bg: '#fef3c7',
    step: 1,
  },
  confirmed: {
    label: 'ยืนยันคำสั่งซื้อแล้ว',
    shortLabel: 'ยืนยันแล้ว',
    description: 'ATGG ออกรหัสเคสและจัดเตรียมชุดเก็บตัวอย่างตามรายการตรวจ',
    color: '#0f766e',
    bg: '#ccfbf1',
    step: 2,
  },
  shipping_kit: {
    label: 'กำลังจัดส่งชุดตรวจ',
    shortLabel: 'กำลังส่งชุด',
    description: 'อยู่ระหว่างจัดส่งชุดเก็บตัวอย่างและบาร์โค้ดไปยังคลินิก',
    color: '#1d4ed8',
    bg: '#dbeafe',
    step: 3,
  },
  kit_delivered: {
    label: 'ส่งมอบชุดตรวจแล้ว',
    shortLabel: 'ได้รับชุดแล้ว',
    description: 'คลินิกได้รับชุดตรวจแล้ว พร้อมเก็บตัวอย่างตามมาตรฐานและแจ้งรับส่งกลับแล็บ',
    color: '#4338ca',
    bg: '#e0e7ff',
    step: 4,
  },
  lab_processing: {
    label: 'ATGenes รับตัวอย่าง / กำลังตรวจ',
    shortLabel: 'กำลังตรวจ',
    description: 'แล็บ ATGenes รับสิ่งส่งตรวจเข้าสู่ระบบและกำลังวิเคราะห์ผล',
    color: '#7e22ce',
    bg: '#f3e8ff',
    step: 5,
  },
  result_sent_to_doctor: {
    label: 'ออกผลแล้ว (ส่งแพทย์โดยตรง)',
    shortLabel: 'ออกผลแล้ว',
    description: 'ATGenes ส่งรายงานผลฉบับทางการให้แพทย์ของคลินิกโดยตรง (ATGG ไม่เก็บไฟล์ผลตรวจ)',
    color: '#15803d',
    bg: '#dcfce7',
    step: 6,
  },
  cancelled: {
    label: 'ยกเลิกคำสั่งซื้อ',
    shortLabel: 'ยกเลิก',
    description: 'คำสั่งซื้อถูกยกเลิก',
    color: '#b91c1c',
    bg: '#fee2e2',
    step: 0,
  },
};

export const ORDERED_STATUS_FLOW: OrderStatus[] = [
  'pending_review',
  'confirmed',
  'shipping_kit',
  'kit_delivered',
  'lab_processing',
  'result_sent_to_doctor',
];
