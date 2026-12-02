import liff from '@line/liff';
import type { LiffSession, MockClinicProfile } from '../types';

/**
 * LIFF Adapter สำหรับต่อ LINE MINI App ในอนาคต
 * - ถ้าไม่ตั้งค่า VITE_LIFF_ID ใน .env -> ทำงานในโหมดจำลองในเครื่อง (Mock Mode)
 * - เมื่อพร้อมต่อ LINE จริง -> ใส่ VITE_LIFF_ID ใน .env และผูก Endpoint URL ใน LINE Developers
 */
export async function initLiffSession(mockClinic: MockClinicProfile): Promise<LiffSession> {
  const liffId = (import.meta.env.VITE_LIFF_ID as string | undefined)?.trim() || '';

  if (!liffId) {
    return {
      mode: 'mock',
      isInClient: false,
      isLoggedIn: true,
      os: detectBrowserOs(),
      liffId: null,
      userId: mockClinic.lineUserId,
      displayName: mockClinic.staffName,
      statusMessage: 'โหมดต้นแบบในเครื่อง (ยังไม่เชื่อมบัญชี LINE จริง)',
    };
  }

  try {
    await liff.init({ liffId });
    const isInClient = liff.isInClient();
    const isLoggedIn = liff.isLoggedIn();
    const os = (liff.getOS() as 'ios' | 'android' | 'web') || 'web';

    if (!isInClient && !isLoggedIn) {
      return {
        mode: 'liff',
        isInClient,
        isLoggedIn: false,
        os,
        liffId,
        userId: '',
        displayName: 'ยังไม่เข้าสู่ระบบ LINE',
      };
    }

    const profile = await liff.getProfile();
    return {
      mode: 'liff',
      isInClient,
      isLoggedIn: true,
      os,
      liffId,
      userId: profile.userId,
      displayName: profile.displayName,
      statusMessage: profile.statusMessage,
    };
  } catch (err) {
    return {
      mode: 'mock',
      isInClient: false,
      isLoggedIn: true,
      os: detectBrowserOs(),
      liffId,
      userId: mockClinic.lineUserId,
      displayName: mockClinic.staffName,
      error: err instanceof Error ? err.message : 'ไม่สามารถเริ่ม LIFF ได้ ใช้โหมดจำลองแทน',
    };
  }
}

/**
 * สร้างข้อความยืนยันสำหรับส่งเข้าแชท LINE (ตามหลัก CTO/COO: ใส่เฉพาะรหัสคำสั่งซื้อ ห้ามใส่ข้อมูลคนไข้)
 */
export function buildSafeLineOrderSummary(orderId: string, clinicName: string, totalKits: number): string {
  return [
    `[ATGG Lab Order] ยืนยันการส่งคำสั่งชุดตรวจ`,
    `รหัสคำสั่งซื้อ: ${orderId}`,
    `คลินิก: ${clinicName}`,
    `จำนวนรวม: ${totalKits} ชุด`,
    `สถานะ: รอ ATGG ตรวจสอบ (ไม่มีข้อมูลผู้ป่วยในข้อความนี้)`,
  ].join('\n');
}

export async function sendOrderSummaryToLine(
  session: LiffSession,
  orderId: string,
  clinicName: string,
  totalKits: number
): Promise<{ sent: boolean; preview: string; reason: string }> {
  const text = buildSafeLineOrderSummary(orderId, clinicName, totalKits);

  if (session.mode === 'liff' && session.isInClient) {
    await liff.sendMessages([{ type: 'text', text }]);
    return { sent: true, preview: text, reason: 'ส่งข้อความผ่าน liff.sendMessages แล้ว' };
  }

  return {
    sent: false,
    preview: text,
    reason: 'โหมดต้นแบบในเครื่อง: แสดงตัวอย่างข้อความที่จะส่งเมื่อรันในแอป LINE (ไม่ส่งออกภายนอก)',
  };
}

function detectBrowserOs(): 'ios' | 'android' | 'web' {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'web';
}
