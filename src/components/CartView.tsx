import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import type {
  CartEntry,
  ClinicStorefront,
  LabOrder,
  LiffSession,
  PaymentMethodMock,
} from '../types';
import { LINE_PAY_MODE_LABELS, PAYMENT_METHOD_LABELS } from '../data/mockClinics';
import { formatBaht } from '../lib/format';
import { createOrder } from '../lib/api';
import { sendOrderSummaryToLine } from '../lib/liffAdapter';
import { isPriceHeld, PRICE_HOLD_BADGE } from '../lib/priceHold';
import { getClinicSellingPrice } from '../lib/pricing';
import { ProductThumbnail } from './ProductThumbnail';
import { PromptPayQrMock } from './PromptPayQrMock';

interface CartViewProps {
  cart: CartEntry[];
  clinic: ClinicStorefront;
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
  const [clinicName, setClinicName] = useState(clinic.name);
  const [staffName, setStaffName] = useState(clinic.staffName);
  const [contactPhone, setContactPhone] = useState(clinic.contactPhone);
  const [deliveryAddress, setDeliveryAddress] = useState(clinic.deliveryAddress);
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodMock>(() =>
    clinic.promptPayEnabled
      ? 'promptpay_mock'
      : clinic.linePayEnabled
        ? 'linepay_mock'
        : 'b2b_invoice_mock'
  );
  const [slipSimulated, setSlipSimulated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<LabOrder | null>(null);
  const [linePreview, setLinePreview] = useState<{ text: string; reason: string } | null>(null);

  useEffect(() => {
    setClinicName(clinic.name);
    setStaffName(clinic.staffName);
    setContactPhone(clinic.contactPhone);
    setDeliveryAddress(clinic.deliveryAddress);
    setPaymentMethod(
      clinic.promptPayEnabled
        ? 'promptpay_mock'
        : clinic.linePayEnabled
          ? 'linepay_mock'
          : 'b2b_invoice_mock'
    );
    setSlipSimulated(false);
  }, [clinic]);

  const totalKits = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const referenceTotal = cart.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const clinicTotal = cart.reduce(
    (sum, entry) => sum + getClinicSellingPrice(clinic, entry.item) * entry.quantity,
    0
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) return;
    const heldEntry = cart.find((entry) => isPriceHeld(entry.item.code));
    if (heldEntry) {
      setError(
        `รายการ ${heldEntry.item.code} อยู่ระหว่าง${PRICE_HOLD_BADGE} ยังไม่เปิดให้สั่งซื้อ`
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createOrder({
        clinicId: clinic.clinicId,
        clinicSlug: clinic.slug,
        clinicName,
        clinicType: clinic.clinicType,
        staffName,
        lineUserId: liffSession.userId,
        contactPhone,
        deliveryAddress,
        note,
        paymentMethod,
        slipSimulated: paymentMethod === 'promptpay_mock' ? slipSimulated : false,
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
    const orderClinicTotal = submittedOrder.clinicTotal ?? submittedOrder.referenceTotal;
    const orderPayLabel = submittedOrder.paymentMethod
      ? PAYMENT_METHOD_LABELS[submittedOrder.paymentMethod]
      : PAYMENT_METHOD_LABELS.b2b_invoice_mock;

    return (
      <div className="page-screen">
        <div className="screen-header">
          <h1 className="screen-title">ยืนยันคำสั่งซื้อแล้ว</h1>
        </div>

        <div className="confirm-wrap">
          <CheckCircle2 size={40} strokeWidth={1.75} className="confirm-icon" />
          <h2 className="confirm-heading">ส่งคำสั่งซื้อชุดตรวจเรียบร้อย</h2>
          <div className="confirm-code tnum">{submittedOrder.id}</div>
          <p className="confirm-sub">
            บันทึกคำสั่งซื้อแล้ว สามารถตรวจสอบได้ทั้งฝั่งหลังบ้านคลินิกและหลังบ้าน ATGG
          </p>

          <div className="kv-flat-box">
            <div className="kv-flat-row">
              <span>คลินิก</span>
              <strong>{submittedOrder.clinicName}</strong>
            </div>
            <div className="kv-flat-row">
              <span>จำนวนรวม</span>
              <strong className="tnum">{submittedOrder.totalKits} ชุด</strong>
            </div>
            <div className="kv-flat-row">
              <span>ยอดหน้าร้านคลินิก</span>
              <strong className="tnum">{formatBaht(orderClinicTotal)}</strong>
            </div>
            <div className="kv-flat-row">
              <span>ยอดอ้างอิง ATGG</span>
              <span className="tnum">{formatBaht(submittedOrder.referenceTotal)}</span>
            </div>
            <div className="kv-flat-row">
              <span>ช่องทางชำระเงิน</span>
              <span>{orderPayLabel}</span>
            </div>
          </div>

          {submittedOrder.paymentMethod === 'promptpay_mock' && clinic.promptPayEnabled && (
            <div className="confirm-qr-box">
              <PromptPayQrMock
                promptPayId={clinic.promptPayId}
                accountName={clinic.promptPayAccountName || clinic.name}
                amount={orderClinicTotal}
                compact
              />
            </div>
          )}

          <button
            type="button"
            className="btn-outline-full"
            onClick={handleSimulateLineMessage}
          >
            ดูตัวอย่างข้อความยืนยันเข้าแชท LINE
          </button>

          {linePreview && (
            <div className="line-preview-flat">
              <div className="line-preview-note">{linePreview.reason}</div>
              <pre>{linePreview.text}</pre>
            </div>
          )}

          <div className="confirm-actions">
            <button
              type="button"
              className="btn-solid-primary btn-full"
              onClick={() => {
                setSubmittedOrder(null);
                onGoToOrders();
              }}
            >
              ติดตามสถานะคำสั่งซื้อ
            </button>
            <button
              type="button"
              className="btn-text-action"
              onClick={() => {
                setSubmittedOrder(null);
                onGoToCatalog();
              }}
            >
              กลับหน้าหน้าร้านคลินิก
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="page-screen">
        <div className="screen-header">
          <h1 className="screen-title">ตะกร้าชุดตรวจ</h1>
        </div>
        <div className="empty-plain">
          <ShoppingBag size={32} strokeWidth={1.5} className="empty-icon" />
          <p>ยังไม่มีชุดตรวจในตะกร้า</p>
          <button type="button" className="btn-solid-primary" onClick={onGoToCatalog}>
            เลือกชุดตรวจ
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="page-screen" onSubmit={handleSubmit}>
      <div className="screen-header">
        <h1 className="screen-title">ตะกร้าชุดตรวจ</h1>
        <span className="screen-header-meta tnum">
          {cart.length} รายการ · {totalKits} ชุด
        </span>
      </div>

      <div className="cart-layout-grid">
        <div className="cart-col-left">
          <section className="flat-section cart-card-desktop">
            <div className="cart-rows">
          {cart.map(({ item, quantity }) => {
            const unitSelling = getClinicSellingPrice(clinic, item);
            return (
              <div key={item.code} className="cart-row">
                <ProductThumbnail
                  code={item.code}
                  nameTh={item.nameTh}
                  category={item.category}
                  variant="mini"
                />
                <div className="cart-row-main">
                  <div className="cart-row-name">{item.nameTh}</div>
                  <div className="cart-row-sub tnum">
                    {formatBaht(unitSelling)} × {quantity} ={' '}
                    <strong>{formatBaht(unitSelling * quantity)}</strong>
                  </div>
                  <div className="cart-row-controls">
                    <div className="qty-inline">
                      <button
                        type="button"
                        className="qty-inline-btn"
                        onClick={() => onUpdateQty(item.code, -1)}
                        aria-label={`ลดจำนวน ${item.nameTh}`}
                      >
                        <Minus size={13} strokeWidth={2} />
                      </button>
                      <span className="qty-inline-val tnum">{quantity}</span>
                      <button
                        type="button"
                        className="qty-inline-btn qty-inline-plus"
                        onClick={() => onUpdateQty(item.code, 1)}
                        aria-label={`เพิ่มจำนวน ${item.nameTh}`}
                      >
                        <Plus size={13} strokeWidth={2} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn-remove-ghost"
                      onClick={() => onRemove(item.code)}
                      aria-label={`ลบ ${item.nameTh}`}
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                      ลบ
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="cart-summary-flat">
          <div className="kv-flat-row">
            <span>จำนวนชุดตรวจรวม</span>
            <strong className="tnum">{totalKits} ชุด</strong>
          </div>
          <div className="kv-flat-row kv-total">
            <span>ยอดรวมหน้าร้านคลินิก</span>
            <strong className="tnum">{formatBaht(clinicTotal)}</strong>
          </div>
          {clinicTotal !== referenceTotal && (
            <div className="kv-flat-row cart-ref-row">
              <span>ยอดอ้างอิงราคาปลีก ATGG</span>
              <span className="tnum">{formatBaht(referenceTotal)}</span>
            </div>
          )}
          <p className="cart-disclaimer">
            ราคาขายปลีกอ้างอิงจาก ATGenes (28 พ.ย. 2569) ยังไม่ใช่ราคาส่งสำหรับคลินิก
            และไม่มีการตัดเงินจริงในต้นแบบนี้
          </p>
        </div>
      </section>
        </div>

        <div className="cart-col-right">
          <div className="section-gap cart-mobile-gap" />

          {/* Payment Channel Mock Section */}
          <section className="flat-section form-section cart-card-desktop">
        <div className="section-label-row">
          <h2 className="section-heading">ช่องทางชำระเงินหน้าร้าน</h2>
          <span className="section-hint">ตัวอย่างสมมติ</span>
        </div>

        <div className="pay-method-list" role="radiogroup" aria-label="เลือกช่องทางชำระเงินสมมติ">
          {clinic.promptPayEnabled && (
            <button
              type="button"
              role="radio"
              aria-checked={paymentMethod === 'promptpay_mock'}
              className={`pay-method-option ${paymentMethod === 'promptpay_mock' ? 'selected' : ''}`}
              onClick={() => setPaymentMethod('promptpay_mock')}
            >
              <QrCode size={18} className="pay-method-icon" />
              <div className="pay-method-text">
                <strong>PromptPay QR เข้าคลินิก (ต้นแบบ)</strong>
                <span>PromptPay ID: {clinic.promptPayId || 'ยังไม่ได้กรอก'}</span>
              </div>
            </button>
          )}

          {clinic.linePayEnabled && (
            <button
              type="button"
              role="radio"
              aria-checked={paymentMethod === 'linepay_mock'}
              className={`pay-method-option ${paymentMethod === 'linepay_mock' ? 'selected' : ''}`}
              onClick={() => setPaymentMethod('linepay_mock')}
            >
              <CreditCard size={18} className="pay-method-icon pay-icon-line" />
              <div className="pay-method-text">
                <strong>LINE Pay (Thailand) — ต้นแบบ</strong>
                <span>{LINE_PAY_MODE_LABELS[clinic.linePayMode]}</span>
              </div>
            </button>
          )}

          <button
            type="button"
            role="radio"
            aria-checked={paymentMethod === 'b2b_invoice_mock'}
            className={`pay-method-option ${paymentMethod === 'b2b_invoice_mock' ? 'selected' : ''}`}
            onClick={() => setPaymentMethod('b2b_invoice_mock')}
          >
            <ShoppingBag size={18} className="pay-method-icon" />
            <div className="pay-method-text">
              <strong>ส่งคำสั่งซื้อชุดตรวจตรง ATGG (ยังไม่ชำระเงิน)</strong>
              <span>สำหรับการสั่งซื้อ B2B ระหว่างคลินิกและ ATGG</span>
            </div>
          </button>
        </div>

        {paymentMethod === 'promptpay_mock' && clinic.promptPayEnabled && (
          <div className="checkout-pay-detail">
            <PromptPayQrMock
              promptPayId={clinic.promptPayId}
              accountName={clinic.promptPayAccountName || clinic.name}
              amount={clinicTotal}
            />
            <label className="mock-slip-check">
              <input
                type="checkbox"
                checked={slipSimulated}
                onChange={(e) => setSlipSimulated(e.target.checked)}
              />
              <span>จำลองว่าแนบสลิปโอนเงินแล้ว (ไม่เก็บไฟล์สลิปจริงในต้นแบบ)</span>
            </label>
          </div>
        )}

        {paymentMethod === 'linepay_mock' && clinic.linePayEnabled && (
          <div className="linepay-mock-box">
            <div className="linepay-mock-head">
              <span className="linepay-brand-pill">LINE Pay</span>
              <span className="mock-badge">ต้นแบบ · ยังไม่เชื่อมต่อจริง</span>
            </div>
            <p className="linepay-mock-desc">
              <strong>{clinic.linePayMerchantLabel || 'LINE Pay (Thailand) Sandbox'}</strong>
              <br />
              รูปแบบที่วางแผนไว้: {LINE_PAY_MODE_LABELS[clinic.linePayMode]}
            </p>
            <div className="linepay-mock-total tnum">
              ยอดจำลองที่แสดง: <strong>{formatBaht(clinicTotal)}</strong> (ไม่มีการตัดเงินจริง)
            </div>
          </div>
        )}
      </section>

      <div className="section-gap cart-mobile-gap" />

      <section className="flat-section form-section cart-card-desktop">
        <div className="section-label-row">
          <h2 className="section-heading">ข้อมูลจัดส่งของคลินิก</h2>
          <span className="section-hint">ข้อมูลสมมติ</span>
        </div>

        <div className="pdpa-strip">
          ห้ามกรอกชื่อ-นามสกุล เลขบัตรประชาชน วันเกิด หรือข้อมูลสุขภาพคนไข้ในฟอร์มนี้
        </div>

        <div className="field-block">
          <label htmlFor="clinicName">ชื่อคลินิก</label>
          <input
            id="clinicName"
            type="text"
            required
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
          />
        </div>

        <div className="field-grid-2">
          <div className="field-block">
            <label htmlFor="staffName">เจ้าหน้าที่ผู้สั่ง</label>
            <input
              id="staffName"
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
            />
          </div>
          <div className="field-block">
            <label htmlFor="contactPhone">เบอร์ติดต่อคลินิก</label>
            <input
              id="contactPhone"
              type="text"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </div>
        </div>

        <div className="field-block">
          <label htmlFor="deliveryAddress">ที่อยู่จัดส่งชุดตรวจ / จุดรับสิ่งส่งตรวจ</label>
          <textarea
            id="deliveryAddress"
            rows={3}
            required
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="ระบุชื่อคลินิก อาคาร ชั้น ถนน เขต/อำเภอ จังหวัด และรหัสไปรษณีย์"
          />
        </div>

        <div className="field-block">
          <label htmlFor="orderNote">หมายเหตุถึง ATGG (ถ้ามี)</label>
          <textarea
            id="orderNote"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="เช่น ช่วงเวลารับชุดตรวจที่สะดวก (ห้ามใส่ข้อมูลคนไข้)"
          />
        </div>

        {error && <div className="inline-error">{error}</div>}

        <div className="form-submit-wrap">
          <button type="submit" className="btn-solid-primary btn-full" disabled={submitting}>
            {submitting ? 'กำลังบันทึกคำสั่งซื้อ...' : 'ยืนยันคำสั่งซื้อชุดตรวจ (ต้นแบบ)'}
          </button>
        </div>
      </section>
        </div>
      </div>
    </form>
  );
}
