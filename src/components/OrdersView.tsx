import { useState } from 'react';
import {
  ClipboardList,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  MapPin,
  FileText,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type { LabOrder } from '../types';
import { ORDERED_STATUS_FLOW, ORDER_STATUS_META } from '../data/mockClinics';
import { formatBaht, formatThaiDateTime } from '../lib/format';

interface OrdersViewProps {
  orders: LabOrder[];
  currentClinicId: string;
  loading: boolean;
  onRefresh: () => void;
}

export function OrdersView({ orders, currentClinicId, loading, onRefresh }: OrdersViewProps) {
  const [scope, setScope] = useState<'clinic' | 'all'>('clinic');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const visibleOrders =
    scope === 'clinic' ? orders.filter((o) => o.clinicId === currentClinicId) : orders;

  return (
    <div className="view-stack">
      <div className="orders-toolbar">
        <div className="segmented">
          <button
            type="button"
            className={scope === 'clinic' ? 'active' : ''}
            onClick={() => setScope('clinic')}
          >
            คลินิกนี้ ({orders.filter((o) => o.clinicId === currentClinicId).length})
          </button>
          <button
            type="button"
            className={scope === 'all' ? 'active' : ''}
            onClick={() => setScope('all')}
          >
            ทุกคลินิกสมมติ ({orders.length})
          </button>
        </div>
        <button
          type="button"
          className="btn-icon-text"
          onClick={onRefresh}
          disabled={loading}
          aria-label="รีเฟรชคำสั่งซื้อ"
        >
          <RefreshCw size={15} className={loading ? 'spin' : ''} />
          รีเฟรช
        </button>
      </div>

      {visibleOrders.length === 0 ? (
        <div className="empty-card">
          <ClipboardList size={36} />
          <h3>ยังไม่มีคำสั่งซื้อของคลินิกนี้</h3>
          <p>เมื่อคลินิกสั่งชุดตรวจจากตะกร้า รายการและสถานะจะปรากฏที่นี่</p>
        </div>
      ) : (
        <div className="order-list">
          {visibleOrders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isExpanded = expandedId === order.id;

            return (
              <article key={order.id} className="order-card">
                <div
                  className="order-card-head"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedId(isExpanded ? null : order.id);
                    }
                  }}
                >
                  <div className="order-head-top">
                    <span className="order-id">{order.id}</span>
                    <span
                      className="status-pill"
                      style={{ color: meta.color, backgroundColor: meta.bg }}
                    >
                      {meta.label}
                    </span>
                  </div>

                  <div className="order-clinic-name">{order.clinicName}</div>
                  <div className="order-meta-row">
                    <span>สั่งเมื่อ {formatThaiDateTime(order.createdAt)}</span>
                    <span>
                      {order.totalKits} ชุด · {formatBaht(order.referenceTotal)}
                    </span>
                  </div>

                  {order.status !== 'cancelled' && (
                    <div className="step-bar" aria-label="ความคืบหน้าสถานะ">
                      {ORDERED_STATUS_FLOW.map((stepKey) => {
                        const stepMeta = ORDER_STATUS_META[stepKey];
                        const reached = meta.step >= stepMeta.step;
                        return (
                          <div
                            key={stepKey}
                            className={`step-dot-wrap ${reached ? 'reached' : ''}`}
                          >
                            <div className="step-bar-seg" />
                            <span>{stepMeta.shortLabel}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="expand-hint">
                    <span>{isExpanded ? 'ซ่อนรายละเอียด' : 'ดูรายละเอียดและประวัติสถานะ'}</span>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </div>

                {isExpanded && (
                  <div className="order-card-detail">
                    <div className="status-explain">
                      <CheckCircle2 size={15} />
                      <span>{meta.description}</span>
                    </div>

                    {order.status === 'result_sent_to_doctor' && (
                      <div className="notice-banner notice-info">
                        <ShieldCheck size={16} className="notice-icon" />
                        <span>
                          รายงานผลฉบับทางการส่งจาก ATGenes ถึงแพทย์ของคลินิกโดยตรง
                          ไม่มีไฟล์ผลตรวจเก็บในแอปนี้
                        </span>
                      </div>
                    )}

                    <div className="detail-section">
                      <h4>รายการชุดตรวจ</h4>
                      <ul className="order-items-ul">
                        {order.items.map((it) => (
                          <li key={it.code}>
                            <div>
                              <strong>{it.code}</strong> · {it.nameTh}
                              {it.specimen && (
                                <div className="muted-small">สิ่งส่งตรวจ: {it.specimen}</div>
                              )}
                            </div>
                            <div className="order-item-qty">
                              {it.quantity} ชุด
                              <div className="muted-small">{formatBaht(it.subtotal)}</div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="detail-section">
                      <h4>
                        <MapPin size={14} /> ที่อยู่จัดส่งของคลินิก
                      </h4>
                      <p className="detail-text">
                        {order.deliveryAddress}
                        {order.contactPhone ? ` · โทร. ${order.contactPhone}` : ''}
                      </p>
                    </div>

                    {order.note && (
                      <div className="detail-section">
                        <h4>
                          <FileText size={14} /> หมายเหตุจากคลินิก
                        </h4>
                        <p className="detail-text">{order.note}</p>
                      </div>
                    )}

                    <div className="detail-section">
                      <h4>ประวัติการอัปเดตสถานะ</h4>
                      <ol className="timeline">
                        {[...order.statusHistory].reverse().map((log, idx) => (
                          <li key={`${log.updatedAt}-${idx}`}>
                            <div className="timeline-title">
                              <strong>{ORDER_STATUS_META[log.status].label}</strong>
                              <span>{formatThaiDateTime(log.updatedAt)}</span>
                            </div>
                            <div className="timeline-note">{log.note}</div>
                            <div className="timeline-by">โดย: {log.updatedBy}</div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
