import type { ClinicStorefront, LabOrder, PaymentMethodMock } from '../types';

export type DateRangeFilter = 'all' | '7d' | '30d';

export interface SalesFilterOptions {
  dateRange: DateRangeFilter;
  clinicId: string; // 'all' or specific clinicId
  includeCancelled: boolean;
}

export interface SalesKpiSummary {
  clinicRevenue: number;
  referenceRevenue: number;
  estimatedSpread: number;
  orderCount: number;
  totalKits: number;
  completedCount: number;
  completedRatePct: number;
  cancelledInScope: number;
}

export interface BranchSalesRow {
  clinicId: string;
  clinicSlug: string;
  clinicName: string;
  clinicType: string;
  orderCount: number;
  totalKits: number;
  clinicRevenue: number;
  referenceRevenue: number;
  estimatedSpread: number;
  completedCount: number;
  primaryPaymentMethod: PaymentMethodMock | null;
  sharePct: number;
}

export interface DailySalesPoint {
  dateKey: string; // YYYY-MM-DD in Asia/Bangkok
  shortLabel: string; // e.g. '2 ธ.ค.'
  clinicRevenue: number;
  referenceRevenue: number;
  orderCount: number;
  totalKits: number;
}

export interface TopTestRow {
  code: string;
  nameTh: string;
  category: string;
  totalKits: number;
  clinicRevenue: number;
  referenceRevenue: number;
}

export interface CategorySalesRow {
  category: string;
  totalKits: number;
  clinicRevenue: number;
  sharePct: number;
}

export interface PaymentBreakdownRow {
  method: PaymentMethodMock;
  shortLabel: string;
  orderCount: number;
  clinicRevenue: number;
  sharePct: number;
}

export interface SalesDashboardAnalytics {
  kpis: SalesKpiSummary;
  branches: BranchSalesRow[];
  dailyTrend: DailySalesPoint[];
  topTests: TopTestRow[];
  categories: CategorySalesRow[];
  payments: PaymentBreakdownRow[];
}

export const SHORT_PAYMENT_LABELS: Record<PaymentMethodMock, string> = {
  promptpay_mock: 'PromptPay',
  linepay_mock: 'LINE Pay',
  b2b_invoice_mock: 'วางบิล B2B',
};

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

function toBangkokDateKey(iso: string): string {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '0000-00-00';
  const bkk = new Date(ms + 7 * 3_600_000);
  const y = bkk.getUTCFullYear();
  const m = String(bkk.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bkk.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortThaiDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const monthName = THAI_SHORT_MONTHS[monthIdx] || parts[1];
  return `${day} ${monthName}`;
}

export function getOrderClinicTotal(order: LabOrder): number {
  return typeof order.clinicTotal === 'number' ? order.clinicTotal : order.referenceTotal;
}

export function getOrderPaymentMethod(order: LabOrder): PaymentMethodMock {
  return order.paymentMethod || 'b2b_invoice_mock';
}

export function computeSalesAnalytics(
  orders: LabOrder[],
  clinics: ClinicStorefront[],
  options: SalesFilterOptions
): SalesDashboardAnalytics {
  const nowMs = Date.now();
  const cutoffMs =
    options.dateRange === '7d'
      ? nowMs - 7 * 86_400_000
      : options.dateRange === '30d'
        ? nowMs - 30 * 86_400_000
        : null;

  // Scope by date range & clinic first so we can count cancelled orders accurately
  const scopedOrders = orders.filter((order) => {
    if (options.clinicId !== 'all' && order.clinicId !== options.clinicId) {
      return false;
    }
    if (cutoffMs !== null) {
      const createdMs = new Date(order.createdAt).getTime();
      if (!Number.isFinite(createdMs) || createdMs < cutoffMs) return false;
    }
    return true;
  });

  const cancelledInScope = scopedOrders.filter((o) => o.status === 'cancelled').length;
  const activeOrders = options.includeCancelled
    ? scopedOrders
    : scopedOrders.filter((o) => o.status !== 'cancelled');

  // KPIs
  let clinicRevenue = 0;
  let referenceRevenue = 0;
  let totalKits = 0;
  let completedCount = 0;

  for (const order of activeOrders) {
    clinicRevenue += getOrderClinicTotal(order);
    referenceRevenue += order.referenceTotal;
    totalKits += order.totalKits;
    if (order.status === 'result_sent_to_doctor') completedCount += 1;
  }

  const orderCount = activeOrders.length;
  const completedRatePct = orderCount > 0 ? Math.round((completedCount / orderCount) * 100) : 0;

  // Branch Breakdown
  const clinicMetaById = new Map<string, ClinicStorefront>();
  for (const c of clinics) clinicMetaById.set(c.clinicId, c);

  const branchMap = new Map<
    string,
    {
      clinicId: string;
      clinicSlug: string;
      clinicName: string;
      clinicType: string;
      orderCount: number;
      totalKits: number;
      clinicRevenue: number;
      referenceRevenue: number;
      completedCount: number;
      paymentCounts: Record<PaymentMethodMock, number>;
    }
  >();

  // Pre-seed known clinics (when viewing all branches or that specific branch)
  for (const c of clinics) {
    if (options.clinicId !== 'all' && c.clinicId !== options.clinicId) continue;
    branchMap.set(c.clinicId, {
      clinicId: c.clinicId,
      clinicSlug: c.slug,
      clinicName: c.name,
      clinicType: c.clinicType,
      orderCount: 0,
      totalKits: 0,
      clinicRevenue: 0,
      referenceRevenue: 0,
      completedCount: 0,
      paymentCounts: { promptpay_mock: 0, linepay_mock: 0, b2b_invoice_mock: 0 },
    });
  }

  for (const order of activeOrders) {
    const existing = branchMap.get(order.clinicId);
    const meta = clinicMetaById.get(order.clinicId);
    const entry = existing || {
      clinicId: order.clinicId,
      clinicSlug: order.clinicSlug || meta?.slug || order.clinicId,
      clinicName: meta?.name || order.clinicName,
      clinicType: meta?.clinicType || order.clinicType,
      orderCount: 0,
      totalKits: 0,
      clinicRevenue: 0,
      referenceRevenue: 0,
      completedCount: 0,
      paymentCounts: { promptpay_mock: 0, linepay_mock: 0, b2b_invoice_mock: 0 },
    };

    entry.orderCount += 1;
    entry.totalKits += order.totalKits;
    entry.clinicRevenue += getOrderClinicTotal(order);
    entry.referenceRevenue += order.referenceTotal;
    if (order.status === 'result_sent_to_doctor') entry.completedCount += 1;
    const pm = getOrderPaymentMethod(order);
    entry.paymentCounts[pm] += 1;
    branchMap.set(order.clinicId, entry);
  }

  const branches: BranchSalesRow[] = Array.from(branchMap.values())
    .map((b) => {
      let primaryPaymentMethod: PaymentMethodMock | null = null;
      let maxCount = 0;
      (Object.keys(b.paymentCounts) as PaymentMethodMock[]).forEach((m) => {
        if (b.paymentCounts[m] > maxCount) {
          maxCount = b.paymentCounts[m];
          primaryPaymentMethod = m;
        }
      });

      return {
        clinicId: b.clinicId,
        clinicSlug: b.clinicSlug,
        clinicName: b.clinicName,
        clinicType: b.clinicType,
        orderCount: b.orderCount,
        totalKits: b.totalKits,
        clinicRevenue: b.clinicRevenue,
        referenceRevenue: b.referenceRevenue,
        estimatedSpread: b.clinicRevenue - b.referenceRevenue,
        completedCount: b.completedCount,
        primaryPaymentMethod,
        sharePct: clinicRevenue > 0 ? Math.round((b.clinicRevenue / clinicRevenue) * 100) : 0,
      };
    })
    .sort((a, b) => b.clinicRevenue - a.clinicRevenue || b.orderCount - a.orderCount);

  // Daily Sales Trend
  const dailyMap = new Map<string, DailySalesPoint>();
  for (const order of activeOrders) {
    const dateKey = toBangkokDateKey(order.createdAt);
    const point = dailyMap.get(dateKey) || {
      dateKey,
      shortLabel: formatShortThaiDate(dateKey),
      clinicRevenue: 0,
      referenceRevenue: 0,
      orderCount: 0,
      totalKits: 0,
    };
    point.clinicRevenue += getOrderClinicTotal(order);
    point.referenceRevenue += order.referenceTotal;
    point.orderCount += 1;
    point.totalKits += order.totalKits;
    dailyMap.set(dateKey, point);
  }
  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );

  // Top 5 Tests & Category Breakdown
  const itemMap = new Map<string, TopTestRow>();
  const categoryMap = new Map<string, { totalKits: number; clinicRevenue: number }>();

  for (const order of activeOrders) {
    for (const item of order.items) {
      const lineClinic = typeof item.clinicSubtotal === 'number' ? item.clinicSubtotal : item.subtotal;
      const existingItem = itemMap.get(item.code) || {
        code: item.code,
        nameTh: item.nameTh,
        category: item.category,
        totalKits: 0,
        clinicRevenue: 0,
        referenceRevenue: 0,
      };
      existingItem.totalKits += item.quantity;
      existingItem.clinicRevenue += lineClinic;
      existingItem.referenceRevenue += item.subtotal;
      itemMap.set(item.code, existingItem);

      const catEntry = categoryMap.get(item.category) || { totalKits: 0, clinicRevenue: 0 };
      catEntry.totalKits += item.quantity;
      catEntry.clinicRevenue += lineClinic;
      categoryMap.set(item.category, catEntry);
    }
  }

  const topTests = Array.from(itemMap.values())
    .sort((a, b) => b.clinicRevenue - a.clinicRevenue || b.totalKits - a.totalKits)
    .slice(0, 5);

  const categories: CategorySalesRow[] = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      totalKits: val.totalKits,
      clinicRevenue: val.clinicRevenue,
      sharePct: clinicRevenue > 0 ? Math.round((val.clinicRevenue / clinicRevenue) * 100) : 0,
    }))
    .sort((a, b) => b.clinicRevenue - a.clinicRevenue);

  // Payment Method Breakdown
  const payOrder: PaymentMethodMock[] = ['promptpay_mock', 'linepay_mock', 'b2b_invoice_mock'];
  const payMap = new Map<PaymentMethodMock, { orderCount: number; clinicRevenue: number }>(
    payOrder.map((m) => [m, { orderCount: 0, clinicRevenue: 0 }])
  );
  for (const order of activeOrders) {
    const pm = getOrderPaymentMethod(order);
    const entry = payMap.get(pm)!;
    entry.orderCount += 1;
    entry.clinicRevenue += getOrderClinicTotal(order);
  }
  const payments: PaymentBreakdownRow[] = payOrder.map((method) => {
    const entry = payMap.get(method)!;
    return {
      method,
      shortLabel: SHORT_PAYMENT_LABELS[method],
      orderCount: entry.orderCount,
      clinicRevenue: entry.clinicRevenue,
      sharePct: clinicRevenue > 0 ? Math.round((entry.clinicRevenue / clinicRevenue) * 100) : 0,
    };
  });

  return {
    kpis: {
      clinicRevenue,
      referenceRevenue,
      estimatedSpread: clinicRevenue - referenceRevenue,
      orderCount,
      totalKits,
      completedCount,
      completedRatePct,
      cancelledInScope,
    },
    branches,
    dailyTrend,
    topTests,
    categories,
    payments,
  };
}
