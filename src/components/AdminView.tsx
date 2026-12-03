import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import type { ClinicStorefront, LabOrder, OrderStatus } from '../types';
import {
  ORDERED_STATUS_FLOW,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
} from '../data/mockClinics';
import { formatBaht, formatThaiDateTime } from '../lib/format';
import { resetDemoOrders, updateOrderStatus } from '../lib/api';
import { BranchSalesDashboard } from './BranchSalesDashboard';

export type AdminSubTab = 'orders' | 'dashboard';

interface AdminViewProps {
  orders: LabOrder[];
  clinics: ClinicStorefront[];
  loading: boolean;
  activeTab: AdminSubTab;
  onChangeTab: (tab: AdminSubTab) => void;
  onRefresh: () => void;
  onOrdersChanged: (orders: LabOrder[]) => void;
}

const ALL_STATUS_OPTIONS: OrderStatus[] = [...ORDERED_STATUS_FLOW, 'cancelled'];

export function AdminView({
  orders,
  clinics,
  loading,
  activeTab,
  onChangeTab,
  onRefresh,
  onOrdersChanged,
}: AdminViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [adminName, setAdminName] = useState('Sales Admin ATGG (สมมติ)');
  const [draftStatus, setDraftStatus] = useState<Record<string, OrderStatus>>({});
  const [draftNote, setDraftNote] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
  }, [activeTab]);

  const stats = useMemo(() => {
    const scoped =
      branchFilter === 'all' ? orders : orders.filter((o) => o.clinicId === branchFilter);
    const pending = scoped.filter((o) => o.status === 'pending_review').length;
    const inProgress = scoped.filter((o) =>
      ['confirmed', 'shipping_kit', 'kit_delivered', 'lab_processing'].includes(o.status)
    ).length;
    const done = scoped.filter((o) => o.status === 'result_sent_to_doctor').length;
    return { total: scoped.length, pending, inProgress, done };
  }, [orders, branchFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (branchFilter !== 'all' && o.clinicId !== branchFilter) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.clinicName.toLowerCase().includes(q) ||
        o.staffName.toLowerCase().includes(q) ||
        o.items.some((it) => it.nameTh.toLowerCase().includes(q) || it.code.toLowerCase().includes(q))
      );
    });
  }, [orders, branchFilter, statusFilter, search]);

  const activeBranchName = useMemo(() => {
    if (branchFilter === 'all') return null;
    const fromClinic = clinics.find((c) => c.clinicId === branchFilter);
    if (fromClinic) return fromClinic.name;
    const fromOrder = orders.find((o) => o.clinicId === branchFilter);
    return fromOrder?.clinicName || branchFilter;
  }, [branchFilter, clinics, orders]);

  function handleSelectBranchFromDashboard(clinicId: string) {
    setBranchFilter(clinicId);
    setStatusFilter('all');
    onChangeTab('orders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSaveStatus(order: LabOrder) {
    const nextStatus = draftStatus[order.id] || order.status;
    const note = (draftNote[order.id] || '').trim();
    setSavingId(order.id);
    setError(null);
    setToast(null);
    try {
      const updated = await updateOrderStatus(order.id, nextStatus, note, adminName);
      onOrdersChanged(orders.map((o) => (o.id === updated.id ? updated : o)));
      setDraftNote((prev) => ({ ...prev, [order.id]: '' }));
      setToast(`อัปเดต ${updated.id} เป็น "${ORDER_STATUS_META[updated.status].label}" แล้ว`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setSavingId(null);
    }
  }

  async function handleReset() {
    if (!window.confirm('รีเซ็ตคำสั่งซื้อกลับเป็นชุดข้อมูลสมมติตั้งต้นใช่หรือไม่?')) return;
    setError(null);
    setToast(null);
    try {
      const seeded = await resetDemoOrders();
      onOrdersChanged(seeded);
      setToast('รีเซ็ตคำสั่งซื้อกลับเป็นข้อมูลสมมติตั้งต้นแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'รีเซ็ตไม่สำเร็จ');
    }
  }

  return (
    <div className="view-stack">
      <div className="admin-banner">
        <div>
          <h2>หลังบ้าน ATGG — ศูนย์ควบคุมคำสั่งซื้อและยอดขาย</h2>
          <p>สำหรับเจ้าหน้าที่ Sales Admin และผู้บริหารดูยอดขายแยกสาขาและอัปเดตสถานะแล็บ (ต้นแบบ)</p>
        </div>
        <div className="admin-banner-actions">
          <button type="button" className="btn-icon-text" onClick={onRefresh} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
            รีเฟรช
          </button>
          <button type="button" className="btn-icon-text" onClick={handleReset}>
            <RotateCcw size={15} />
            รีเซ็ตข้อมูลสมมติ
          </button>
        </div>
      </div>

      {/* Super Admin Sub-Navigation: Dashboard vs Order Management */}
      <div className="admin-subtabs" role="tablist" aria-label="หมวดหลังบ้าน ATGG">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'dashboard'}
          className={`admin-subtab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => onChangeTab('dashboard')}
        >
          <BarChart3 size={16} />
          <span>แดชบอร์ดยอดขาย</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orders'}
          className={`admin-subtab-btn ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => onChangeTab('orders')}
        >
          <ClipboardList size={16} />
          <span>จัดการคำสั่งซื้อ ({orders.length})</span>
        </button>
      </div>

      {activeTab === 'dashboard' ? (
        <BranchSalesDashboard
          orders={orders}
          clinics={clinics}
          loading={loading}
          onRefresh={onRefresh}
          onSelectBranchOrders={handleSelectBranchFromDashboard}
        />
      ) : (
        <>
          {activeBranchName && (
            <div className="branch-filter-banner">
              <span>
                กำลังดูคำสั่งซื้อเฉพาะสาขา: <strong>{activeBranchName}</strong>
              </span>
              <button
                type="button"
                className="btn-clear-branch"
                onClick={() => setBranchFilter('all')}
              >
                <X size={13} />
                แสดงทุกสาขา
              </button>
            </div>
          )}

          <div className="kpi-grid">
            <div className="kpi-card">
              <span>ทั้งหมด</span>
              <strong>{stats.total}</strong>
            </div>
            <div className="kpi-card kpi-amber">
              <span>รอตรวจสอบ</span>
              <strong>{stats.pending}</strong>
            </div>
            <div className="kpi-card kpi-blue">
              <span>กำลังดำเนินการ</span>
              <strong>{stats.inProgress}</strong>
            </div>
            <div className="kpi-card kpi-green">
              <span>ออกผลแล้ว</span>
              <strong>{stats.done}</strong>
            </div>
          </div>

          <div className="panel-card admin-controls">
            <div className="form-row-2">
              <div className="search-box">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหารหัสคำสั่งซื้อ ชื่อคลินิก หรือชุดตรวจ"
                />
              </div>
              <div className="form-group compact">
                <label htmlFor="adminBranchFilter">กรองตามสาขา / คลินิก</label>
                <select
                  id="adminBranchFilter"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                >
                  <option value="all">ทุกสาขา / คลินิก ({orders.length} ออเดอร์)</option>
                  {clinics.map((c) => (
                    <option key={c.clinicId} value={c.clinicId}>
                      {c.name} ({orders.filter((o) => o.clinicId === c.clinicId).length})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group compact">
              <label htmlFor="adminOperator">ชื่อผู้บันทึกสถานะ</label>
              <input
                id="adminOperator"
                type="text"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
              />
            </div>

            <div className="category-scroll">
              <button
                type="button"
                className={`cat-chip ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                ทุกสถานะ ({stats.total})
              </button>
              {ALL_STATUS_OPTIONS.map((st) => {
                const count = orders.filter(
                  (o) =>
                    (branchFilter === 'all' || o.clinicId === branchFilter) && o.status === st
                ).length;
                return (
                  <button
                    key={st}
                    type="button"
                    className={`cat-chip ${statusFilter === st ? 'active' : ''}`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {ORDER_STATUS_META[st].shortLabel} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {toast && (
            <div className="toast-success">
              <CheckCircle2 size={16} />
              <span>{toast}</span>
            </div>
          )}
          {error && <div className="error-banner">{error}</div>}

          {filtered.length === 0 ? (
            <div className="empty-card">
              <Package size={32} />
              <p>ไม่พบคำสั่งซื้อในเงื่อนไขที่เลือก</p>
            </div>
          ) : (
            <div className="order-list">
              {filtered.map((order) => {
                const meta = ORDER_STATUS_META[order.status];
                const selectedStatus = draftStatus[order.id] || order.status;
                const clinicTotal = order.clinicTotal ?? order.referenceTotal;
                const payLabel = order.paymentMethod
                  ? PAYMENT_METHOD_LABELS[order.paymentMethod]
                  : PAYMENT_METHOD_LABELS.b2b_invoice_mock;

                return (
                  <article key={order.id} className="panel-card admin-order-card">
                    <div className="order-head-top">
                      <div>
                        <span className="order-id">{order.id}</span>
                        <span className="muted-small"> · {formatThaiDateTime(order.createdAt)}</span>
                      </div>
                      <span
                        className="status-pill"
                        style={{ color: meta.color, backgroundColor: meta.bg }}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="admin-clinic-box">
                      <div>
                        <Building2 size={14} /> <strong>{order.clinicName}</strong> ({order.clinicType})
                      </div>
                      <div className="muted-small">
                        ผู้สั่ง: {order.staffName} · โทร: {order.contactPhone || '-'}
                      </div>
                      <div className="muted-small">
                        <MapPin size={13} /> {order.deliveryAddress}
                      </div>
                      <div className="muted-small">ช่องทางชำระเงิน: {payLabel}</div>
                      {order.note && (
                        <div className="admin-note-pill">หมายเหตุคลินิก: {order.note}</div>
                      )}
                    </div>

                    <ul className="order-items-ul">
                      {order.items.map((it) => (
                        <li key={it.code}>
                          <span>
                            <strong>{it.code}</strong> · {it.nameTh}
                          </span>
                          <span>
                            {it.quantity} ชุด ({formatBaht(it.clinicSubtotal ?? it.subtotal)})
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="admin-subtotal">
                      รวม {order.totalKits} ชุด · ยอดหน้าร้านคลินิก{' '}
                      <strong>{formatBaht(clinicTotal)}</strong> · อ้างอิง ATGenes{' '}
                      <strong>{formatBaht(order.referenceTotal)}</strong>
                    </div>

                    <div className="admin-update-box">
                      <div className="form-group compact">
                        <label htmlFor={`st-${order.id}`}>เปลี่ยนสถานะคำสั่งซื้อ</label>
                        <select
                          id={`st-${order.id}`}
                          value={selectedStatus}
                          onChange={(e) =>
                            setDraftStatus((prev) => ({
                              ...prev,
                              [order.id]: e.target.value as OrderStatus,
                            }))
                          }
                        >
                          {ALL_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {ORDER_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group compact">
                        <label htmlFor={`note-${order.id}`}>บันทึกการอัปเดต (แสดงให้คลินิกเห็น)</label>
                        <input
                          id={`note-${order.id}`}
                          type="text"
                          value={draftNote[order.id] || ''}
                          onChange={(e) =>
                            setDraftNote((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="เช่น ยืนยันคำสั่งแล้ว จัดส่งชุดเก็บตัวอย่างรอบบ่าย"
                        />
                      </div>

                      <button
                        type="button"
                        className="btn-primary btn-full"
                        disabled={savingId === order.id}
                        onClick={() => handleSaveStatus(order)}
                      >
                        <Save size={15} />
                        {savingId === order.id ? 'กำลังบันทึก...' : 'บันทึกสถานะ'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
