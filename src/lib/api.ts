import type { LabOrder, OrderStatus } from '../types';

export interface CreateOrderPayload {
  clinicId: string;
  clinicName: string;
  clinicType: string;
  staffName: string;
  lineUserId: string;
  contactPhone: string;
  deliveryAddress: string;
  note: string;
  items: Array<{ code: string; quantity: number }>;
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
