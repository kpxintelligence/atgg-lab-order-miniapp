import type {
  AdvisorRecommendationItem,
  AdvisorReferralDraft,
} from '../advisor/types';
import type {
  ClinicPricingOverride,
  ClinicStorefront,
  LabOrder,
  LineDispatchLogEntry,
  LineEnvStatus,
  LineFlexEventType,
  LineFlexPreviewResponse,
  LinePayMode,
  OrderStatus,
  PaymentMethodMock,
} from '../types';

export interface CreateOrderPayload {
  clinicId: string;
  clinicSlug?: string;
  clinicName: string;
  clinicType: string;
  staffName: string;
  lineUserId: string;
  contactPhone: string;
  deliveryAddress: string;
  note: string;
  paymentMethod?: PaymentMethodMock;
  slipSimulated?: boolean;
  items: Array<{ code: string; quantity: number }>;
}

export interface UpdateClinicPayload {
  name?: string;
  clinicType?: string;
  tagline?: string;
  staffName?: string;
  staffRole?: string;
  contactPhone?: string;
  deliveryAddress?: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  lineOaUrl?: string;
  lineOaHandle?: string;
  lineMessagingWebhookReady?: boolean;
  promptPayEnabled?: boolean;
  promptPayId?: string;
  promptPayAccountName?: string;
  linePayEnabled?: boolean;
  linePayMode?: LinePayMode;
  linePayMerchantLabel?: string;
  pricingOverrides?: Record<string, ClinicPricingOverride>;
}

export async function fetchClinics(): Promise<ClinicStorefront[]> {
  const res = await fetch('/api/clinics');
  if (!res.ok) {
    throw new Error('โหลดข้อมูลร้านคลินิกไม่สำเร็จ');
  }
  const data = await res.json();
  return data.clinics as ClinicStorefront[];
}

export async function fetchClinicBySlug(slug: string): Promise<ClinicStorefront> {
  const res = await fetch(`/api/clinics/${encodeURIComponent(slug)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ไม่พบร้านคลินิกนี้');
  }
  return data.clinic as ClinicStorefront;
}

export async function updateClinicStorefront(
  slug: string,
  payload: UpdateClinicPayload
): Promise<ClinicStorefront> {
  const res = await fetch(`/api/clinics/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'บันทึกการตั้งค่าร้านคลินิกไม่สำเร็จ');
  }
  return data.clinic as ClinicStorefront;
}

export async function uploadClinicImage(
  slug: string,
  kind: 'logo' | 'cover',
  dataUrl: string,
  filename?: string
): Promise<{ url: string; clinic: ClinicStorefront }> {
  const res = await fetch(`/api/clinics/${encodeURIComponent(slug)}/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, dataUrl, filename }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'อัปโหลดรูปภาพไม่สำเร็จ');
  }
  return { url: data.url as string, clinic: data.clinic as ClinicStorefront };
}

export async function resetDemoClinics(): Promise<ClinicStorefront[]> {
  const res = await fetch('/api/clinics/reset', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'รีเซ็ตข้อมูลร้านคลินิกไม่สำเร็จ');
  }
  return data.clinics as ClinicStorefront[];
}

export async function fetchOrders(clinicId?: string): Promise<LabOrder[]> {
  const query = clinicId ? `?clinicId=${encodeURIComponent(clinicId)}` : '';
  const res = await fetch(`/api/orders${query}`);
  if (!res.ok) {
    throw new Error('โหลดรายการคำสั่งซื้อไม่สำเร็จ');
  }
  const data = await res.json();
  return data.orders as LabOrder[];
}

export async function createOrder(payload: CreateOrderPayload): Promise<LabOrder> {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'สร้างคำสั่งซื้อไม่สำเร็จ');
  }
  return data.order as LabOrder;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  note: string,
  updatedBy: string
): Promise<LabOrder> {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note, updatedBy }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'อัปเดตสถานะไม่สำเร็จ');
  }
  return data.order as LabOrder;
}

export async function resetDemoOrders(): Promise<LabOrder[]> {
  const res = await fetch('/api/reset', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'รีเซ็ตข้อมูลสมมติไม่สำเร็จ');
  }
  return data.orders as LabOrder[];
}

export async function fetchLinePreview(
  clinicSlug: string,
  eventType: LineFlexEventType,
  orderId?: string
): Promise<LineFlexPreviewResponse> {
  const res = await fetch('/api/line/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clinicSlug, eventType, orderId }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'สร้างพรีวิวการ์ด LINE ไม่สำเร็จ');
  }
  return data as LineFlexPreviewResponse;
}

export async function triggerLineTestDispatch(
  clinicSlug: string,
  eventType: LineFlexEventType,
  orderId?: string
): Promise<{ logs: LineDispatchLogEntry[]; status: string }> {
  const res = await fetch('/api/line/test-dispatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clinicSlug, eventType, orderId }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ทดสอบส่งแจ้งเตือนจำลองไม่สำเร็จ');
  }
  return {
    logs: data.logs as LineDispatchLogEntry[],
    status: String(data.dispatch?.status || 'simulated'),
  };
}

export async function triggerMockLineWebhook(
  clinicSlug: string
): Promise<{ receivedCount: number; log: LineDispatchLogEntry }> {
  const res = await fetch(`/api/line/webhook/${encodeURIComponent(clinicSlug)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Mock-Webhook': 'true',
    },
    body: JSON.stringify({
      destination: `U_MOCK_OA_${clinicSlug.toUpperCase()}`,
      events: [
        {
          type: 'follow',
          timestamp: Date.now(),
          source: { type: 'user', userId: 'U_MOCK_CLINIC_STAFF' },
        },
        {
          type: 'postback',
          timestamp: Date.now(),
          source: { type: 'user', userId: 'U_MOCK_CLINIC_STAFF' },
          postback: { data: `action=check_orders&clinic=${clinicSlug}` },
        },
      ],
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ทดสอบรับ Webhook จำลองไม่สำเร็จ');
  }
  return {
    receivedCount: Number(data.receivedCount || 0),
    log: data.log as LineDispatchLogEntry,
  };
}

export async function fetchLineLogs(
  clinicSlug: string
): Promise<{ logs: LineDispatchLogEntry[]; envStatus: LineEnvStatus | null }> {
  const res = await fetch(`/api/line/logs?clinicSlug=${encodeURIComponent(clinicSlug)}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'โหลดประวัติการส่ง LINE ไม่สำเร็จ');
  }
  return {
    logs: (data.logs || []) as LineDispatchLogEntry[],
    envStatus: (data.envStatus || null) as LineEnvStatus | null,
  };
}

// =====================================================
// Embedded Advisor APIs (in-memory mock referrals)
// =====================================================
export async function fetchAdvisorStatus(): Promise<{
  advisorEnabled: boolean;
  engineMode: string;
  medicalReviewStatus: string;
  heldCodes: string[];
}> {
  const res = await fetch('/api/advisor/status');
  if (!res.ok) {
    return {
      advisorEnabled: true,
      engineMode: 'rules-only',
      medicalReviewStatus: 'รอแพทย์ตรวจ',
      heldCodes: [],
    };
  }
  return res.json();
}

export async function fetchAdvisorReferrals(clinicSlug?: string): Promise<AdvisorReferralDraft[]> {
  const q = clinicSlug ? `?clinicSlug=${encodeURIComponent(clinicSlug)}` : '';
  const res = await fetch(`/api/advisor/referrals${q}`);
  if (!res.ok) {
    throw new Error('โหลดรายการใบแนะนำไม่สำเร็จ');
  }
  const data = await res.json();
  return (data.referrals || []) as AdvisorReferralDraft[];
}

export async function submitAdvisorReferral(payload: {
  clinicSlug: string;
  recommendations: AdvisorRecommendationItem[];
  budgetNote: string | null;
  doctorSummary: string;
}): Promise<AdvisorReferralDraft> {
  const res = await fetch('/api/advisor/referrals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ส่งใบแนะนำให้คลินิกไม่สำเร็จ');
  }
  return data.referral as AdvisorReferralDraft;
}

export async function confirmAdvisorReferral(
  referralId: string,
  reviewedBy: string,
  reviewNote?: string
): Promise<AdvisorReferralDraft> {
  const res = await fetch(`/api/advisor/referrals/${encodeURIComponent(referralId)}/confirm`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewedBy, reviewNote }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ยืนยันใบแนะนำไม่สำเร็จ');
  }
  return data.referral as AdvisorReferralDraft;
}

export async function declineAdvisorReferral(
  referralId: string,
  reviewedBy: string,
  reviewNote?: string
): Promise<AdvisorReferralDraft> {
  const res = await fetch(`/api/advisor/referrals/${encodeURIComponent(referralId)}/decline`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reviewedBy, reviewNote }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'ปฏิเสธใบแนะนำไม่สำเร็จ');
  }
  return data.referral as AdvisorReferralDraft;
}

export async function createOrderFromReferral(
  referralId: string,
  staffName: string,
  codes?: string[]
): Promise<{ order: LabOrder; referral: AdvisorReferralDraft }> {
  const res = await fetch(`/api/advisor/referrals/${encodeURIComponent(referralId)}/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ staffName, codes }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'สร้างคำสั่งซื้อจากใบแนะนำไม่สำเร็จ');
  }
  return {
    order: data.order as LabOrder,
    referral: data.referral as AdvisorReferralDraft,
  };
}
