import { useState } from 'react';
import { Tabs } from 'antd-mobile';
import { ChevronDown, ChevronUp, ClipboardList, RefreshCw } from 'lucide-react';
import type { LabOrder } from '../types';
import { ORDERED_STATUS_FLOW, ORDER_STATUS_META, PAYMENT_METHOD_LABELS } from '../data/mockClinics';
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

  const clinicCount = orders.filter((o) => o.clinicId === currentClinicId).length;
  const visibleOrders =
    scope === 'clinic' ? orders.filter((o) => o.clinicId === currentClinicId) : orders;

  return (
    <div className="page-screen">
      <div className="screen-header">
        <h1 className="screen-title">คำสั่งซื้อ</h1>
        <button
          type="button"
          className="btn-header-ghost"
          onClick={onRefresh}
          disabled={loading}
          aria-label="รีเฟรชคำสั่งซื้อ"
        >
          <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'spin' : ''} />
          รีเฟรช
        </button>
      </div>

      <div className="orders-tabs-wrap">
        <Tabs
          activeKey={scope}
          onChange={(k) => setScope(k as 'clinic' | 'all')}
          style={{
            '--title-font-size': '13px',
            '--active-line-height': '2px',
            '--active-title-color': '#0f766e',
            '--active-line-color': '#0f766e',
            '--content-padding': '0px',
          }}
        >
          <Tabs.Tab title={`คลินิกนี้ (${clinicCount})`} key="clinic" />
          <Tabs.Tab title={`ทุกคลินิกสมมติ (${orders.length})`} key="all" />
        </Tabs>
      </div>

      {visibleOrders.length === 0 ? (
        <div className="empty-plain">
          <ClipboardList size={32} strokeWidth={1.5} className="empty-icon" />
          <p>ยังไม่มีคำสั่งซื้อของคลินิกนี้</p>
        </div>
      ) : (
        <div className="order-rows">
          {visibleOrders.map((order) => {
            const meta = ORDER_STATUS_META[order.status];
            const isExpanded = expandedId === order.id;

            return (
              <article key={order.id} className="order-row-item">
                <div
                  className="order-row-head"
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
                  <div className="order-row-top">
                    <span className="order-row-id tnum">{order.id}</span>
                    <span className="order-status-text" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                  </div>

                  <div className="order-row-clinic">{order.clinicName}</div>

                  <div className="order-row-meta tnum">
                    <span>{formatThaiDateTime(order.createdAt)}</span>
                    <span>
                      {order.totalKits} ชุด ·{' '}
                      <strong>{formatBaht(order.clinicTotal ?? order.referenceTotal)}</strong>
                    </span>
                  </div>

                  {order.status !== 'cancelled' && (
                    <div className="progress-track" aria-label="ความคืบหน้าสถานะ">
                      {ORDERED_STATUS_FLOW.map((stepKey) => {
                        const stepMeta = ORDER_STATUS_META[stepKey];
                        const reached = meta.step >= stepMeta.step;
                        return (
                          <div
                            key={stepKey}
                            className={`progress-seg ${reached ? 'reached' : ''}`}
                          />
                        );
                      })}
                    </div>
                  )}

                  <div className="order-row-expand">
                    <span>{isExpanded ? 'ซ่อนรายละเอียด' : 'ดูรายการและประวัติสถานะ'}</span>
                    {isExpanded ? (
                      <ChevronUp size={15} strokeWidth={1.75} />
                    ) : (
                      <ChevronDown size={15} strokeWidth={1.75} />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="order-row-detail">
                    <p className="order-detail-status-desc">{meta.description}</p>

                    {order.status === 'result_sent_to_doctor' && (
                      <div className="pdpa-strip">
                        ATGenes ส่งรายงานผลถึงแพทย์คลินิกโดยตรง ไม่มีไฟล์ผลตรวจเก็บในแอปนี้
                      </div>
                    )}

                    <div className="order-detail-block">
                      <div className="order-detail-label">รายการชุดตรวจ</div>
                      <ul className="order-detail-items">
                        {order.items.map((it) => (
                          <li key={it.code}>
                            <span>
                              {it.nameTh} <em className="muted-code">({it.code})</em>
                            </span>
                            <span className="tnum order-detail-qty">
                              {it.quantity} ชุด · {formatBaht(it.subtotal)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {order.paymentMethod && (
                      <div className="order-detail-block">
                        <div className="order-detail-label">ช่องทางชำระเงิน</div>
                        <p className="order-detail-text">
                          {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                          {order.slipSimulated ? ' · แนบสลิปจำลองแล้ว' : ''}
                          {order.clinicTotal !== undefined &&
                            order.clinicTotal !== order.referenceTotal && (
                              <> (อ้างอิง ATGG {formatBaht(order.referenceTotal)})</>
                            )}
                        </p>
                      </div>
                    )}

                    <div className="order-detail-block">
                      <div className="order-detail-label">ที่อยู่จัดส่ง</div>
                      <p className="order-detail-text">
                        {order.deliveryAddress}
                        {order.contactPhone ? ` · โทร. ${order.contactPhone}` : ''}
                      </p>
                    </div>

                    {order.note && (
                      <div className="order-detail-block">
                        <div className="order-detail-label">หมายเหตุ</div>
                        <p className="order-detail-text">{order.note}</p>
                      </div>
                    )}

                    <div className="order-detail-block">
                      <div className="order-detail-label">ประวัติสถานะ</div>
                      <ol className="flat-timeline">
                        {[...order.statusHistory].reverse().map((log, idx) => (
                          <li key={`${log.updatedAt}-${idx}`}>
                            <div className="flat-timeline-top">
                              <strong>{ORDER_STATUS_META[log.status].label}</strong>
                              <span className="tnum">{formatThaiDateTime(log.updatedAt)}</span>
                            </div>
                            <div className="flat-timeline-note">{log.note}</div>
                            <div className="flat-timeline-by">{log.updatedBy}</div>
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
