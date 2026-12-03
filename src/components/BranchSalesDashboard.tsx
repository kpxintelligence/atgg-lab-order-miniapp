import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CreditCard,
  Layers,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import type { ClinicStorefront, LabOrder, PaymentMethodMock } from '../types';
import { formatBaht } from '../lib/format';
import {
  computeSalesAnalytics,
  SHORT_PAYMENT_LABELS,
  type DateRangeFilter,
} from '../lib/salesAnalytics';

interface BranchSalesDashboardProps {
  orders: LabOrder[];
  clinics: ClinicStorefront[];
  loading: boolean;
  onRefresh: () => void;
  onSelectBranchOrders: (clinicId: string) => void;
}

const DATE_RANGE_OPTIONS: Array<{ key: DateRangeFilter; label: string }> = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: '7d', label: '7 วันล่าสุด' },
  { key: '30d', label: '30 วันล่าสุด' },
];

const PAYMENT_COLORS: Record<PaymentMethodMock, string> = {
  promptpay_mock: '#113566',
  linepay_mock: '#06c755',
  b2b_invoice_mock: '#0f766e',
};

function formatCompactBaht(value: number): string {
  if (value >= 100_000) return `${(value / 1000).toFixed(0)}k`;
  if (value >= 10_000) return `${(value / 1000).toFixed(1)}k`;
  return value.toLocaleString('th-TH');
}

export function BranchSalesDashboard({
  orders,
  clinics,
  loading,
  onRefresh,
  onSelectBranchOrders,
}: BranchSalesDashboardProps) {
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [clinicFilter, setClinicFilter] = useState<string>('all');
  const [includeCancelled, setIncludeCancelled] = useState<boolean>(false);

  const analytics = useMemo(
    () =>
      computeSalesAnalytics(orders, clinics, {
        dateRange,
        clinicId: clinicFilter,
        includeCancelled,
      }),
    [orders, clinics, dateRange, clinicFilter, includeCancelled]
  );

  const { kpis, branches, dailyTrend, topTests, categories, payments } = analytics;
  const maxBranchRev = Math.max(1, ...branches.map((b) => b.clinicRevenue));
  const maxDailyRev = Math.max(1, ...dailyTrend.map((d) => d.clinicRevenue));
  const maxTopTestRev = Math.max(1, ...topTests.map((t) => t.clinicRevenue));

  return (
    <div className="view-stack sales-dashboard">
      {/* Header & Disclaimer Strip */}
      <div className="panel-card dash-filter-card">
        <div className="card-head-row">
          <div>
            <div className="dash-eyebrow">
              <BarChart3 size={14} />
              <span>แดชบอร์ดยอดขายแยกสาขา · ข้อมูลสมมติในเครื่อง</span>
            </div>
            <h3 className="card-title">ภาพรวมยอดขายทุกสาขา / คลินิก</h3>
          </div>
          <button
            type="button"
            className="btn-icon-text"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            รีเฟรช
          </button>
        </div>

        <div className="dash-disclaimer-strip">
          ตัวเลขทั้งหมดเป็นข้อมูลสมมติสำหรับสาธิตในเครื่อง — ยอดอ้างอิงคำนวณจากราคาขายปลีก ATGenes (<code>catalog.json</code>) ยังไม่ใช่ราคาส่งจริงสำหรับคลินิก
        </div>

        {/* Filter Controls */}
        <div className="dash-filters-row">
          <div className="dash-seg-group" role="tablist" aria-label="เลือกช่วงเวลา">
            {DATE_RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={dateRange === opt.key}
                className={`dash-seg-btn ${dateRange === opt.key ? 'active' : ''}`}
                onClick={() => setDateRange(opt.key)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="dash-branch-select-wrap">
            <label htmlFor="dashBranchSelect" className="sr-only-input">
              กรองตามสาขา/คลินิก
            </label>
            <select
              id="dashBranchSelect"
              className="dash-select"
              value={clinicFilter}
              onChange={(e) => setClinicFilter(e.target.value)}
            >
              <option value="all">ทุกสาขา / คลินิก ({clinics.length} แห่ง)</option>
              {clinics.map((c) => (
                <option key={c.clinicId} value={c.clinicId}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="dash-cancel-toggle">
          <input
            type="checkbox"
            checked={includeCancelled}
            onChange={(e) => setIncludeCancelled(e.target.checked)}
          />
          <span>
            รวมคำสั่งซื้อที่ยกเลิกในยอดขาย
            <em className="dash-cancel-count tnum">
              {' '}
              (พบคำสั่งซื้อยกเลิก {kpis.cancelledInScope} รายการในช่วงที่เลือก)
            </em>
          </span>
        </label>
      </div>

      {/* KPI Summary Cards */}
      <div className="dash-kpi-grid">
        <div className="dash-kpi-card dash-kpi-accent">
          <span className="dash-kpi-label">ยอดขายหน้าร้านคลินิกรวม</span>
          <strong className="dash-kpi-value tnum">{formatBaht(kpis.clinicRevenue)}</strong>
          <span className="dash-kpi-sub">คำนวณจากราคาขายหน้าร้าน (สมมติ)</span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-label">ยอดอ้างอิงราคาปลีก ATGenes</span>
          <strong className="dash-kpi-value tnum">{formatBaht(kpis.referenceRevenue)}</strong>
          <span className="dash-kpi-sub">อ้างอิงจาก catalog.json (ไม่ถูกแก้ไข)</span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-label">ส่วนต่างประมาณการ</span>
          <strong
            className={`dash-kpi-value tnum ${
              kpis.estimatedSpread >= 0 ? 'val-positive' : 'val-negative'
            }`}
          >
            {kpis.estimatedSpread >= 0 ? '+' : ''}
            {formatBaht(kpis.estimatedSpread)}
          </strong>
          <span className="dash-kpi-sub">เทียบราคาอ้างอิง (ไม่ใช่ราคาส่งจริง)</span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-label">คำสั่งซื้อ / ชุดตรวจรวม</span>
          <strong className="dash-kpi-value tnum">{kpis.orderCount} ออเดอร์</strong>
          <span className="dash-kpi-sub tnum">รวมทั้งหมด {kpis.totalKits} ชุดตรวจ</span>
        </div>

        <div className="dash-kpi-card">
          <span className="dash-kpi-label">ออกผลส่งแพทย์แล้ว</span>
          <strong className="dash-kpi-value tnum">
            {kpis.completedCount} ออเดอร์
          </strong>
          <span className="dash-kpi-sub tnum">
            สัดส่วน {kpis.completedRatePct}% ของออเดอร์ที่นับยอด
          </span>
        </div>
      </div>

      {/* Charts Row: Branch Horizontal Comparison + Daily Trend (2 cols on Desktop) */}
      <div className="dash-charts-2col">
        {/* Branch Horizontal Comparison Bars */}
        <div className="panel-card">
          <div className="card-head-row">
            <div className="card-title-icon">
              <Building2 size={16} color="#0f766e" />
              <h3 className="card-title">ยอดขายแยกตามสาขา / คลินิก</h3>
            </div>
            <span className="muted-small">คลิกสาขาเพื่อดูคำสั่งซื้อเฉพาะสาขานั้น</span>
          </div>

          {branches.length === 0 ? (
            <p className="muted-small">ยังไม่มีข้อมูลสาขาในช่วงเวลาที่เลือก</p>
          ) : (
            <div className="branch-bar-list">
              {branches.map((branch, idx) => {
                const widthPct =
                  branch.clinicRevenue > 0
                    ? Math.max(4, Math.round((branch.clinicRevenue / maxBranchRev) * 100))
                    : 0;
                return (
                  <button
                    key={branch.clinicId}
                    type="button"
                    className="branch-bar-item"
                    onClick={() => onSelectBranchOrders(branch.clinicId)}
                  >
                    <div className="branch-bar-head">
                      <span className="branch-bar-name">
                        <span className="rank-num tnum">{idx + 1}.</span> {branch.clinicName}
                      </span>
                      <span className="branch-bar-amount tnum">
                        <strong>{formatBaht(branch.clinicRevenue)}</strong>
                        <span className="branch-bar-share">({branch.sharePct}%)</span>
                      </span>
                    </div>
                    <div className="h-bar-track" aria-hidden="true">
                      <div
                        className="h-bar-fill"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="branch-bar-foot tnum">
                      <span>
                        {branch.clinicType} · {branch.orderCount} ออเดอร์ · {branch.totalKits} ชุด
                      </span>
                      <span className="branch-drill-link">
                        ดูออเดอร์ <ArrowRight size={12} />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Daily Sales Trend */}
        <div className="panel-card">
          <div className="card-head-row">
            <div className="card-title-icon">
              <TrendingUp size={16} color="#0f766e" />
              <h3 className="card-title">แนวโน้มยอดขายรายวัน</h3>
            </div>
            <span className="muted-small tnum">{dailyTrend.length} วันที่มีคำสั่งซื้อ</span>
          </div>

          {dailyTrend.length === 0 ? (
            <p className="muted-small">ยังไม่มีคำสั่งซื้อในช่วงเวลาที่เลือก</p>
          ) : (
            <div className="daily-chart-scroll">
              <div className="daily-chart-bars" role="list" aria-label="กราฟยอดขายรายวัน">
                {dailyTrend.map((point) => {
                  const heightPct = Math.max(
                    8,
                    Math.round((point.clinicRevenue / maxDailyRev) * 100)
                  );
                  return (
                    <div
                      key={point.dateKey}
                      className="daily-col"
                      role="listitem"
                      title={`${point.shortLabel}: ${formatBaht(point.clinicRevenue)} (${point.orderCount} ออเดอร์, ${point.totalKits} ชุด)`}
                    >
                      <span className="daily-col-val tnum">
                        {formatCompactBaht(point.clinicRevenue)}
                      </span>
                      <div className="daily-col-track">
                        <div
                          className="daily-col-bar"
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className="daily-col-date">{point.shortLabel}</span>
                      <span className="daily-col-orders tnum">{point.orderCount} ออเดอร์</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Branch Summary Table (Desktop/Tablet) / Cards (Mobile) */}
      {branches.length > 0 && (
        <div className="panel-card">
          <div className="card-head-row">
            <h3 className="card-title">ตารางสรุปยอดขายรายสาขา</h3>
            <span className="muted-small">คลิกแถวเพื่อกรองคำสั่งซื้อเฉพาะสาขา</span>
          </div>

          <div className="branch-table-wrap branch-table-standalone">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>สาขา / คลินิก</th>
                  <th className="num">ออเดอร์</th>
                  <th className="num">ชุดตรวจ</th>
                  <th className="num">ยอดขายหน้าร้าน</th>
                  <th className="num">ยอดอ้างอิง ATGenes</th>
                  <th>รับเงินหลัก</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {branches.map((branch) => (
                  <tr
                    key={branch.clinicId}
                    className="dash-table-row-clickable"
                    onClick={() => onSelectBranchOrders(branch.clinicId)}
                  >
                    <td>
                      <div className="dash-td-name">{branch.clinicName}</div>
                      <div className="dash-td-sub">{branch.clinicType}</div>
                    </td>
                    <td className="num tnum">{branch.orderCount}</td>
                    <td className="num tnum">{branch.totalKits}</td>
                    <td className="num tnum">
                      <strong>{formatBaht(branch.clinicRevenue)}</strong>
                    </td>
                    <td className="num tnum">{formatBaht(branch.referenceRevenue)}</td>
                    <td>
                      <span className="dash-pay-pill">
                        {branch.primaryPaymentMethod
                          ? SHORT_PAYMENT_LABELS[branch.primaryPaymentMethod]
                          : '-'}
                      </span>
                    </td>
                    <td className="num">
                      <span className="branch-drill-link">
                        ดูออเดอร์ <ArrowRight size={12} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="branch-mobile-cards">
            {branches.map((branch) => (
              <button
                key={branch.clinicId}
                type="button"
                className="branch-mobile-card"
                onClick={() => onSelectBranchOrders(branch.clinicId)}
              >
                <div className="branch-mobile-top">
                  <div>
                    <div className="dash-td-name">{branch.clinicName}</div>
                    <div className="dash-td-sub">{branch.clinicType}</div>
                  </div>
                  <span className="dash-pay-pill">
                    {branch.primaryPaymentMethod
                      ? SHORT_PAYMENT_LABELS[branch.primaryPaymentMethod]
                      : '-'}
                  </span>
                </div>
                <div className="branch-mobile-grid tnum">
                  <div>
                    <span>ยอดขายหน้าร้าน</span>
                    <strong>{formatBaht(branch.clinicRevenue)}</strong>
                  </div>
                  <div>
                    <span>อ้างอิง ATGenes</span>
                    <strong>{formatBaht(branch.referenceRevenue)}</strong>
                  </div>
                  <div>
                    <span>ออเดอร์ / ชุด</span>
                    <strong>
                      {branch.orderCount} / {branch.totalKits} ชุด
                    </strong>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Bottom 2-Column Insights: Top 5 Tests + Categories & Payment Channels */}
      <div className="dash-insights-grid">
        {/* Top 5 Best-Selling Tests */}
        <div className="panel-card">
          <div className="card-head-row">
            <div className="card-title-icon">
              <Layers size={16} color="#0f766e" />
              <h3 className="card-title">รายการตรวจขายดี Top 5</h3>
            </div>
          </div>

          {topTests.length === 0 ? (
            <p className="muted-small">ยังไม่มีรายการตรวจในช่วงที่เลือก</p>
          ) : (
            <div className="top-test-list">
              {topTests.map((item, idx) => {
                const pct = Math.max(6, Math.round((item.clinicRevenue / maxTopTestRev) * 100));
                return (
                  <div key={item.code} className="top-test-row">
                    <div className="top-test-head">
                      <div className="top-test-title">
                        <span className="rank-badge tnum">{idx + 1}</span>
                        <div className="top-test-name-wrap">
                          <div className="top-test-name">{item.nameTh}</div>
                          <div className="top-test-meta">
                            {item.code} · {item.category}
                          </div>
                        </div>
                      </div>
                      <div className="top-test-val tnum">
                        <strong>{formatBaht(item.clinicRevenue)}</strong>
                        <span>{item.totalKits} ชุด</span>
                      </div>
                    </div>
                    <div className="h-bar-track h-bar-thin" aria-hidden="true">
                      <div className="h-bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {categories.length > 0 && (
            <div className="dash-category-block">
              <div className="dash-sub-heading">สัดส่วนตามหมวดหมู่</div>
              <div className="dash-category-chips">
                {categories.map((cat) => (
                  <div key={cat.category} className="dash-cat-pill">
                    <span>{cat.category}</span>
                    <strong className="tnum">
                      {cat.sharePct}% · {cat.totalKits} ชุด
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Payment Method Share */}
        <div className="panel-card">
          <div className="card-head-row">
            <div className="card-title-icon">
              <CreditCard size={16} color="#0f766e" />
              <h3 className="card-title">สัดส่วนช่องทางรับเงิน (สมมติ)</h3>
            </div>
          </div>

          {/* Stacked Bar */}
          <div className="pay-stacked-bar" aria-label="สัดส่วนช่องทางชำระเงิน">
            {payments.map((p) =>
              p.sharePct > 0 ? (
                <div
                  key={p.method}
                  className="pay-stacked-seg"
                  style={{
                    width: `${p.sharePct}%`,
                    backgroundColor: PAYMENT_COLORS[p.method],
                  }}
                  title={`${p.shortLabel}: ${p.sharePct}%`}
                />
              ) : null
            )}
          </div>

          <div className="pay-breakdown-list">
            {payments.map((p) => (
              <div key={p.method} className="pay-breakdown-row">
                <div className="pay-breakdown-left">
                  <span
                    className="pay-color-dot"
                    style={{ backgroundColor: PAYMENT_COLORS[p.method] }}
                  />
                  <div>
                    <div className="pay-breakdown-name">{p.shortLabel}</div>
                    <div className="muted-small tnum">{p.orderCount} ออเดอร์</div>
                  </div>
                </div>
                <div className="pay-breakdown-right tnum">
                  <strong>{formatBaht(p.clinicRevenue)}</strong>
                  <span>{p.sharePct}%</span>
                </div>
              </div>
            ))}
          </div>

          <p className="dash-footnote">
            การชำระเงินทั้งหมดเป็นการจำลองในเครื่องเท่านั้น ยังไม่มีการเชื่อมต่อธนาคารหรือ Payment Gateway จริง
          </p>
        </div>
      </div>
    </div>
  );
}
