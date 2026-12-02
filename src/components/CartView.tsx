import { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  MessageSquare,
  ArrowRight,
} from 'lucide-react';
import type { CartEntry, LabOrder, LiffSession, MockClinicProfile } from '../types';
import { formatBaht } from '../lib/format';
import { createOrder } from '../lib/api';
import { sendOrderSummaryToLine } from '../lib/liffAdapter';

interface CartViewProps {
  cart: CartEntry[];
  clinic: MockClinicProfile;
  liffSession: LiffSession;
  onUpdateQty: (code: string, delta: number) => void;
  onRemove: (code: string) => void;
  onOrderCreated: (order: LabOrder) => void;
  onGoToCatalog: () => void;
  onGoToOrders: () => void;
}

export function CartView({
  cart,
  clinic,
  liffSession,
  onUpdateQty,
  onRemove,
  onOrderCreated,
  onGoToCatalog,
  onGoToOrders,
}: CartViewProps) {
  const [clinicName, setClinicName] = useState(clinic.clinicName);
  const [staffName, setStaffName] = useState(clinic.staffName);
  const [contactPhone, setContactPhone] = useState(clinic.contactPhone);
  const [deliveryAddress, setDeliveryAddress] = useState(clinic.deliveryAddress);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<LabOrder | null>(null);
  const [linePreview, setLinePreview] = useState<{ text: string; reason: string } | null>(null);

  useEffect(() => {
    setClinicName(clinic.clinicName);
    setStaffName(clinic.staffName);
    setContactPhone(clinic.contactPhone);
    setDeliveryAddress(clinic.deliveryAddress);
  }, [clinic]);

  const totalKits = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const referenceTotal = cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) return;

    setSubmitting(true);
    try {
      const created = await createOrder({
        clinicId: clinic.clinicId,
        clinicName,
        clinicType: clinic.clinicType,
        staffName,
        lineUserId: liffSession.userId,
        contactPhone,
        deliveryAddress,
        note,
        items: cart.map((entry) => ({ code: entry.item.code, quantity: entry.quantity })),
      });
      setSubmittedOrder(created);
      setNote('');
      setLinePreview(null);
      onOrderCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งคำสั่งซื้อไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSimulateLineMessage() {
    if (!submittedOrder) return;
    const res = await sendOrderSummaryToLine(
      liffSession,
      submittedOrder.id,
      submittedOrder.clinicName,
      submittedOrder.totalKits
    );
    setLinePreview({ text: res.preview, reason: res.reason });
  }

  if (submittedOrder) {
    return (
      <div className="view-stack">
        <div className="success-card">
          <CheckCircle2 size={44} className="success-icon" />
          <h2>ส่งคำสั่งซื้อชุดตรวจเรียบร้อย</h2>
          <p className="success-code">รหัสคำสั่งซื้อ: {submittedOrder.id}</p>
          <p className="success-desc">
            บันทึกในระบบต้นแบบแล้ว เจ้าหน้าที่ Sales Admin ของ ATGG สามารถดูและอัปเดตสถานะได้ในหน้า
            &ldquo;หลังบ้าน ATGG&rdquo;
          </p>

          <div className="summary-box">
            <div className="summary-row">
              <span>คลินิก</span>
              <strong>{submittedOrder.clinicName}</strong>
            </div>
            <div className="summary-row">
              <span>จำนวนรวม</span>
              <strong>{submittedOrder.totalKits} ชุด</strong>
            </div>
            <div className="summary-row">
              <span>ยอดอ้างอิงราคาปลีก</span>
              <strong>{formatBaht(submittedOrder.referenceTotal)}</strong>
            </div>
            <div className="summary-row">
              <span>การชำระเงิน</span>
              <span className="badge-muted">ยังไม่เรียกเก็บเงิน (ต้นแบบ)</span>
            </div>
          </div>

          <button
            type="button"
            className="btn-line"
            onClick={handleSimulateLineMessage}
          >
            <MessageSquare size={17} />
            ทดสอบข้อความยืนยันเข้าแชท LINE (LIFF)
          </button>

          {linePreview && (
            <div className="line-preview-box">
              <div className="line-preview-reason">{linePreview.reason}</div>
              <pre>{linePreview.text}</pre>
            </div>
          )}

          <div className="success-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setSubmittedOrder(null);
                onGoToOrders();
              }}
            >
              ติดตามสถานะคำสั่งซื้อ
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSubmittedOrder(null);
                onGoToCatalog();
              }}
            >
              กลับหน้าแค็ตตาล็อก
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="view-stack">
        <div className="empty-card">
          <ShoppingBag size={36} />
          <h3>ตะกร้าชุดตรวจยังว่างอยู่</h3>
          <p>เลือกชุดตรวจแล็บจากหน้าแค็ตตาล็อกเพื่อสร้างคำสั่งซื้อสำหรับคลินิก</p>
          <button type="button" className="btn-primary" onClick={onGoToCatalog}>
            ไปหน้าแค็ตตาล็อกชุดตรวจ
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="view-stack" onSubmit={handleSubmit}>
      <section className="panel-card">
        <div className="panel-head">
          <h3>รายการชุดตรวจที่เลือก ({cart.length} รายการ · {totalKits} ชุด)</h3>
        </div>

        <div className="cart-list">
          {cart.map(({ item, quantity }) => (
            <div key={item.code} className="cart-item">
              <div className="cart-item-info">
                <div className="badge-code">{item.code}</div>
                <div className="cart-item-name">{item.nameTh}</div>
                <div className="cart-item-price">
                  {formatBaht(item.price)} × {quantity} ={' '}
                  <strong>{formatBaht(item.price * quantity)}</strong>
                </div>
              </div>
              <div className="cart-item-controls">
                <div className="stepper">
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => onUpdateQty(item.code, -1)}
                    aria-label="ลดจำนวน"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="stepper-val">{quantity}</span>
                  <button
                    type="button"
                    className="stepper-btn"
                    onClick={() => onUpdateQty(item.code, 1)}
                    aria-label="เพิ่มจำนวน"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-trash"
                  onClick={() => onRemove(item.code)}
                  aria-label="ลบรายการ"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="cart-total-box">
          <div className="summary-row">
            <span>จำนวนชุดตรวจรวม</span>
            <strong>{totalKits} ชุด</strong>
          </div>
          <div className="summary-row total-highlight">
            <span>ยอดรวมอ้างอิง (ราคาปลีก)</span>
            <strong>{formatBaht(referenceTotal)}</strong>
          </div>
          <p className="muted-small">
            * ต้นแบบยังไม่มีระบบชำระเงินจริง และยังไม่ได้คำนวณราคาส่งสำหรับคลินิก
          </p>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-head">
          <h3>ข้อมูลจัดส่งชุดตรวจของคลินิก</h3>
          <span className="badge-muted">ข้อมูลสมมติ</span>
        </div>

        <div className="notice-banner notice-warn">
          <ShieldAlert size={18} className="notice-icon" />
          <div>
            <strong>ห้ามกรอกข้อมูลคนไข้</strong> — ไม่ใส่ชื่อคนไข้ เลขบัตรประชาชน วันเกิด หรืออาการ
            ในฟอร์มนี้ (ตามนโยบาย PDPA ของต้นแบบ)
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="clinicName">ชื่อคลินิก *</label>
          <input
            id="clinicName"
            type="text"
            required
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
          />
        </div>

        <div className="form-row-2">
          <div className="form-group">
            <label htmlFor="staffName">เจ้าหน้าที่ผู้สั่ง *</label>
            <input
              id="staffName"
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="contactPhone">เบอร์ติดต่อคลินิก</label>
            <input
              id="contactPhone"
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="deliveryAddress">ที่อยู่จัดส่งชุดตรวจ / จุดรับสิ่งส่งตรวจของคลินิก *</label>
          <textarea
            id="deliveryAddress"
            rows={3}
            required
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="ระบุชื่อคลินิก อาคาร ชั้น ถนน เขต/อำเภอ จังหวัด และรหัสไปรษณีย์"
          />
        </div>

        <div className="form-group">
          <label htmlFor="orderNote">หมายเหตุถึง ATGG (ถ้ามี)</label>
          <textarea
            id="orderNote"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="เช่น ช่วงเวลารับพัสดุที่สะดวก หรือจำนวนบาร์โค้ดที่ต้องการ (ห้ามใส่ข้อมูลคนไข้)"
          />
        </div>

        {error && <div className="error-banner">{error}</div>}

        <button type="submit" className="btn-primary btn-full" disabled={submitting}>
          {submitting ? 'กำลังบันทึกคำสั่งซื้อ...' : 'ยืนยันคำสั่งซื้อชุดตรวจ (ต้นแบบ)'}
        </button>
      </section>
    </form>
  );
}
