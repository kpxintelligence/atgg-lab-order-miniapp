import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  Package,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  Stethoscope,
  Store,
  Tag,
  Trash2,
  Upload,
  Webhook,
} from 'lucide-react';
import type { AdvisorReferralDraft } from '../advisor/types';
import type {
  CatalogDataset,
  ClinicPricingOverride,
  ClinicStorefront,
  LabOrder,
  LineDispatchLogEntry,
  LineEnvStatus,
  LineFlexEventType,
  LineFlexPreviewResponse,
  LinePayMode,
} from '../types';
import {
  LINE_PAY_MODE_LABELS,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
} from '../data/mockClinics';
import {
  confirmAdvisorReferral,
  createOrderFromReferral,
  declineAdvisorReferral,
  fetchAdvisorReferrals,
  fetchLineLogs,
  fetchLinePreview,
  resetDemoClinics,
  triggerLineTestDispatch,
  triggerMockLineWebhook,
  updateClinicStorefront,
  uploadClinicImage,
} from '../lib/api';
import { formatBaht, formatThaiDateTime } from '../lib/format';
import { isPriceHeld, PRICE_HOLD_BADGE, PRICE_HOLD_NOTICE } from '../lib/priceHold';
import { computeSalesAnalytics } from '../lib/salesAnalytics';
import { LineFlexPreviewCard } from './LineFlexPreviewCard';
import { ProductThumbnail } from './ProductThumbnail';
import { PromptPayQrMock } from './PromptPayQrMock';

export type ClinicAdminTab = 'brand' | 'pricing' | 'referrals' | 'channels' | 'orders';

interface ClinicAdminViewProps {
  clinics: ClinicStorefront[];
  activeClinic: ClinicStorefront;
  dataset: CatalogDataset;
  orders: LabOrder[];
  initialSectionTab?: ClinicAdminTab;
  onSelectClinic: (clinic: ClinicStorefront) => void;
  onClinicUpdated: (updated: ClinicStorefront) => void;
  onClinicsReplaced: (list: ClinicStorefront[]) => void;
  onOrderCreatedFromReferral?: (order: LabOrder) => void;
  onLoadReferralToCart?: (codes: string[]) => void;
  onPreviewStorefront: () => void;
  onOpenSuperAdmin: () => void;
  onOpenDashboard: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      }
    };
    reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
    reader.readAsDataURL(file);
  });
}

export function ClinicAdminView({
  clinics,
  activeClinic,
  dataset,
  orders,
  initialSectionTab = 'brand',
  onSelectClinic,
  onClinicUpdated,
  onClinicsReplaced,
  onOrderCreatedFromReferral,
  onLoadReferralToCart,
  onPreviewStorefront,
  onOpenSuperAdmin,
  onOpenDashboard,
}: ClinicAdminViewProps) {
  const [sectionTab, setSectionTab] = useState<ClinicAdminTab>(initialSectionTab);
  const [referrals, setReferrals] = useState<AdvisorReferralDraft[]>([]);
  const [referralsLoading, setReferralsLoading] = useState(false);
  const [referralBusyId, setReferralBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSectionTab) {
      setSectionTab(initialSectionTab);
    }
  }, [initialSectionTab]);

  const loadReferrals = useCallback(async () => {
    setReferralsLoading(true);
    try {
      const list = await fetchAdvisorReferrals(activeClinic.slug);
      setReferrals(list);
    } catch {
      // keep existing referrals
    } finally {
      setReferralsLoading(false);
    }
  }, [activeClinic.slug]);

  useEffect(() => {
    loadReferrals();
  }, [loadReferrals]);

  // Brand draft state
  const [name, setName] = useState(activeClinic.name);
  const [clinicType, setClinicType] = useState(activeClinic.clinicType);
  const [tagline, setTagline] = useState(activeClinic.tagline);
  const [staffName, setStaffName] = useState(activeClinic.staffName);
  const [contactPhone, setContactPhone] = useState(activeClinic.contactPhone);
  const [deliveryAddress, setDeliveryAddress] = useState(activeClinic.deliveryAddress);

  // Channels & Payment draft state
  const [lineOaHandle, setLineOaHandle] = useState(activeClinic.lineOaHandle);
  const [lineOaUrl, setLineOaUrl] = useState(activeClinic.lineOaUrl);
  const [lineMessagingWebhookReady, setLineMessagingWebhookReady] = useState(
    activeClinic.lineMessagingWebhookReady
  );
  const [promptPayEnabled, setPromptPayEnabled] = useState(activeClinic.promptPayEnabled);
  const [promptPayId, setPromptPayId] = useState(activeClinic.promptPayId);
  const [promptPayAccountName, setPromptPayAccountName] = useState(
    activeClinic.promptPayAccountName
  );
  const [linePayEnabled, setLinePayEnabled] = useState(activeClinic.linePayEnabled);
  const [linePayMode, setLinePayMode] = useState<LinePayMode>(activeClinic.linePayMode);
  const [linePayMerchantLabel, setLinePayMerchantLabel] = useState(
    activeClinic.linePayMerchantLabel
  );

  // Pricing draft state
  const [overridesDraft, setOverridesDraft] = useState<Record<string, ClinicPricingOverride>>(
    activeClinic.pricingOverrides
  );
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('ทั้งหมด');
  const [pricingDirty, setPricingDirty] = useState(false);

  // UI feedback
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<'logo' | 'cover' | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // LINE OA Flex Preview & Mock Log state
  const [flexEventType, setFlexEventType] = useState<LineFlexEventType>('order_created');
  const [previewOrderId, setPreviewOrderId] = useState<string>('');
  const [flexPreview, setFlexPreview] = useState<LineFlexPreviewResponse | null>(null);
  const [flexLoading, setFlexLoading] = useState(false);
  const [lineLogs, setLineLogs] = useState<LineDispatchLogEntry[]>([]);
  const [lineEnvStatus, setLineEnvStatus] = useState<LineEnvStatus | null>(null);
  const [testingLineAction, setTestingLineAction] = useState<'dispatch' | 'webhook' | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setName(activeClinic.name);
    setClinicType(activeClinic.clinicType);
    setTagline(activeClinic.tagline);
    setStaffName(activeClinic.staffName);
    setContactPhone(activeClinic.contactPhone);
    setDeliveryAddress(activeClinic.deliveryAddress);

    setLineOaHandle(activeClinic.lineOaHandle);
    setLineOaUrl(activeClinic.lineOaUrl);
    setLineMessagingWebhookReady(activeClinic.lineMessagingWebhookReady);
    setPromptPayEnabled(activeClinic.promptPayEnabled);
    setPromptPayId(activeClinic.promptPayId);
    setPromptPayAccountName(activeClinic.promptPayAccountName);
    setLinePayEnabled(activeClinic.linePayEnabled);
    setLinePayMode(activeClinic.linePayMode);
    setLinePayMerchantLabel(activeClinic.linePayMerchantLabel);

    setOverridesDraft(activeClinic.pricingOverrides || {});
    const inputs: Record<string, string> = {};
    for (const [code, ov] of Object.entries(activeClinic.pricingOverrides || {})) {
      if (ov.clinicPrice !== null && ov.clinicPrice !== undefined) {
        inputs[code] = String(ov.clinicPrice);
      }
    }
    setPriceInputs(inputs);
    setPricingDirty(false);
    setError(null);
  }, [activeClinic]);

  const storefrontUrl = `${window.location.origin}/?clinic=${encodeURIComponent(activeClinic.slug)}`;
  const localPreviewUrl = `http://localhost:3456/?clinic=${encodeURIComponent(activeClinic.slug)}`;
  const configuredLiffId = (import.meta.env.VITE_LIFF_ID as string | undefined)?.trim();
  const liffRichMenuUrl = `https://liff.line.me/${configuredLiffId || '<VITE_LIFF_ID>'}?clinic=${encodeURIComponent(activeClinic.slug)}`;
  const webhookUrlTemplate = `https://<your-https-domain>/api/line/webhook/${encodeURIComponent(activeClinic.slug)}`;
  const clinicEnvKey = activeClinic.slug
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const loadLinePreviewAndLogs = useCallback(async () => {
    setFlexLoading(true);
    try {
      const [previewRes, logsRes] = await Promise.all([
        fetchLinePreview(activeClinic.slug, flexEventType, previewOrderId || undefined),
        fetchLineLogs(activeClinic.slug),
      ]);
      setFlexPreview(previewRes);
      setLineLogs(logsRes.logs);
      setLineEnvStatus(logsRes.envStatus || previewRes.envStatus);
    } catch {
      // ignore if server temporarily unreachable
    } finally {
      setFlexLoading(false);
    }
  }, [activeClinic.slug, flexEventType, previewOrderId]);

  useEffect(() => {
    setPreviewOrderId('');
  }, [activeClinic.slug]);

  useEffect(() => {
    if (sectionTab === 'channels') {
      loadLinePreviewAndLogs();
    }
  }, [sectionTab, loadLinePreviewAndLogs]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(dataset.items.map((item) => item.category)));
    return ['ทั้งหมด', ...unique];
  }, [dataset.items]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return dataset.items.filter((item) => {
      if (catalogCategory !== 'ทั้งหมด' && item.category !== catalogCategory) return false;
      if (!q) return true;
      return (
        item.nameTh.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [dataset.items, catalogSearch, catalogCategory]);

  const pricingSummary = useMemo(() => {
    let enabledCount = 0;
    let customPriceCount = 0;
    for (const item of dataset.items) {
      if (isPriceHeld(item.code)) continue;
      const ov = overridesDraft[item.code];
      const enabled = ov ? ov.enabled !== false : true;
      if (enabled) enabledCount += 1;
      if (ov && typeof ov.clinicPrice === 'number' && ov.clinicPrice !== item.price) {
        customPriceCount += 1;
      }
    }
    return { total: dataset.items.length, enabledCount, customPriceCount };
  }, [dataset.items, overridesDraft]);

  const clinicOrders = useMemo(
    () => orders.filter((o) => o.clinicId === activeClinic.clinicId),
    [orders, activeClinic.clinicId]
  );

  const branchSales = useMemo(
    () =>
      computeSalesAnalytics(orders, [activeClinic], {
        dateRange: 'all',
        clinicId: activeClinic.clinicId,
        includeCancelled: false,
      }),
    [orders, activeClinic]
  );

  function showToast(msg: string) {
    setToast(msg);
    setError(null);
  }

  async function handleCopyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      showToast(`คัดลอก: ${text}`);
    }
  }

  async function handleTestLineDispatch() {
    setTestingLineAction('dispatch');
    setError(null);
    setToast(null);
    try {
      const res = await triggerLineTestDispatch(
        activeClinic.slug,
        flexEventType,
        previewOrderId || undefined
      );
      setLineLogs(res.logs);
      showToast('บันทึกการยิงแจ้งเตือนจำลอง (ในเครื่อง) ลงประวัติ log แล้ว — ไม่ได้ส่งออก LINE จริง');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ทดสอบส่งแจ้งเตือนจำลองไม่สำเร็จ');
    } finally {
      setTestingLineAction(null);
    }
  }

  async function handleTestMockWebhook() {
    setTestingLineAction('webhook');
    setError(null);
    setToast(null);
    try {
      const res = await triggerMockLineWebhook(activeClinic.slug);
      setLineLogs((prev) => [res.log, ...prev].slice(0, 20));
      showToast(`ทดสอบรับ Webhook จำลองสำเร็จ (${res.receivedCount} events: follow, postback)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ทดสอบรับ Webhook จำลองไม่สำเร็จ');
    } finally {
      setTestingLineAction(null);
    }
  }

  async function handleSaveBrand(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const updated = await updateClinicStorefront(activeClinic.slug, {
        name,
        clinicType,
        tagline,
        staffName,
        contactPhone,
        deliveryAddress,
      });
      onClinicUpdated(updated);
      showToast('บันทึกข้อมูลร้านคลินิกเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกข้อมูลร้านไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleImageUpload(kind: 'logo' | 'cover', file: File | undefined) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('กรุณาเลือกไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น');
      return;
    }
    if (file.size > 3_500_000) {
      setError('ขนาดไฟล์รูปภาพต้องไม่เกิน 3.5 MB');
      return;
    }

    setUploadingKind(kind);
    setError(null);
    setToast(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const result = await uploadClinicImage(activeClinic.slug, kind, dataUrl, file.name);
      onClinicUpdated(result.clinic);
      showToast(
        kind === 'logo'
          ? 'อัปโหลดโลโก้คลินิกเก็บในเครื่องเรียบร้อยแล้ว'
          : 'อัปโหลดรูปหน้าร้านเก็บในเครื่องเรียบร้อยแล้ว'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setUploadingKind(null);
      if (kind === 'logo' && logoInputRef.current) logoInputRef.current.value = '';
      if (kind === 'cover' && coverInputRef.current) coverInputRef.current.value = '';
    }
  }

  async function handleRemoveImage(kind: 'logo' | 'cover') {
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const updated = await updateClinicStorefront(
        activeClinic.slug,
        kind === 'logo' ? { logoUrl: null } : { coverUrl: null }
      );
      onClinicUpdated(updated);
      showToast(kind === 'logo' ? 'ลบโลโก้ออกแล้ว' : 'ลบรูปหน้าร้านออกแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบรูปไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  function handleToggleItemEnabled(code: string) {
    setOverridesDraft((prev) => {
      const curr = prev[code];
      const nextEnabled = curr ? curr.enabled === false : false;
      const nextPrice = curr?.clinicPrice ?? null;
      const copy = { ...prev };
      if (nextEnabled && nextPrice === null) {
        delete copy[code];
      } else {
        copy[code] = { enabled: nextEnabled, clinicPrice: nextPrice };
      }
      return copy;
    });
    setPricingDirty(true);
  }

  function handlePriceInputChange(code: string, value: string) {
    const cleaned = value.replace(/[^0-9]/g, '');
    setPriceInputs((prev) => ({ ...prev, [code]: cleaned }));

    setOverridesDraft((prev) => {
      const curr = prev[code];
      const enabled = curr ? curr.enabled !== false : true;
      const parsed = cleaned === '' ? null : Number(cleaned);
      const copy = { ...prev };
      if (enabled && (parsed === null || !Number.isFinite(parsed))) {
        delete copy[code];
      } else {
        copy[code] = {
          enabled,
          clinicPrice: parsed && Number.isFinite(parsed) ? parsed : null,
        };
      }
      return copy;
    });
    setPricingDirty(true);
  }

  function handleClearItemPrice(code: string) {
    setPriceInputs((prev) => {
      const next = { ...prev };
      delete next[code];
      return next;
    });
    setOverridesDraft((prev) => {
      const curr = prev[code];
      const enabled = curr ? curr.enabled !== false : true;
      const copy = { ...prev };
      if (enabled) {
        delete copy[code];
      } else {
        copy[code] = { enabled: false, clinicPrice: null };
      }
      return copy;
    });
    setPricingDirty(true);
  }

  function handleEnableAllItems() {
    setOverridesDraft((prev) => {
      const next: Record<string, ClinicPricingOverride> = {};
      for (const [code, ov] of Object.entries(prev)) {
        if (ov.clinicPrice !== null) {
          next[code] = { enabled: true, clinicPrice: ov.clinicPrice };
        }
      }
      return next;
    });
    setPricingDirty(true);
  }

  function handleResetAllPricesToReference() {
    setPriceInputs({});
    setOverridesDraft((prev) => {
      const next: Record<string, ClinicPricingOverride> = {};
      for (const [code, ov] of Object.entries(prev)) {
        if (ov.enabled === false) {
          next[code] = { enabled: false, clinicPrice: null };
        }
      }
      return next;
    });
    setPricingDirty(true);
  }

  async function handleSavePricing() {
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const updated = await updateClinicStorefront(activeClinic.slug, {
        pricingOverrides: overridesDraft,
      });
      onClinicUpdated(updated);
      setPricingDirty(false);
      showToast('บันทึกรายการตรวจและราคาขายหน้าร้านเรียบร้อยแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกราคาขายไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveChannels(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const updated = await updateClinicStorefront(activeClinic.slug, {
        lineOaHandle,
        lineOaUrl,
        lineMessagingWebhookReady,
        promptPayEnabled,
        promptPayId,
        promptPayAccountName,
        linePayEnabled,
        linePayMode,
        linePayMerchantLabel,
      });
      onClinicUpdated(updated);
      showToast('บันทึกการตั้งค่า LINE OA และช่องทางรับชำระเงิน (สมมติ) แล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกช่องทางติดต่อและรับเงินไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleResetAllClinics() {
    if (!window.confirm('รีเซ็ตข้อมูลร้านคลินิกทั้งหมดกลับเป็นชุดข้อมูลสมมติตั้งต้นใช่หรือไม่?')) {
      return;
    }
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const seeded = await resetDemoClinics();
      onClinicsReplaced(seeded);
      showToast('รีเซ็ตข้อมูลร้านคลินิกกลับเป็นค่าตั้งต้นแล้ว');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'รีเซ็ตข้อมูลร้านไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="view-stack clinic-admin-root">
      {/* Header Banner */}
      <div className="admin-banner">
        <div className="clinic-admin-title-block">
          <div className="clinic-admin-eyebrow">
            <Store size={14} />
            <span>หลังบ้านคลินิก (Multi-tenant Storefront · ต้นแบบในเครื่อง)</span>
          </div>
          <h2>จัดการหน้าร้านคลินิก</h2>
          <p>ปรับแต่งแบรนด์ รูปหน้าร้าน เปิด-ปิดรายการตรวจ ตั้งราคาขาย และตั้งค่ารับเงินสมมติ</p>
        </div>

        <div className="admin-banner-actions">
          <button
            type="button"
            className="btn-primary btn-compact"
            onClick={onPreviewStorefront}
          >
            <Eye size={15} />
            พรีวิวหน้าร้าน
          </button>
          <button
            type="button"
            className="btn-icon-text"
            onClick={handleResetAllClinics}
            disabled={saving}
          >
            <RotateCcw size={14} />
            รีเซ็ตร้านสมมติ
          </button>
        </div>
      </div>

      {/* Clinic Switcher & Share Link Card */}
      <div className="panel-card clinic-switcher-panel">
        <div className="form-row-2">
          <div className="form-group">
            <label htmlFor="clinicAdminSelect">เลือกร้านคลินิกที่กำลังจัดการ</label>
            <select
              id="clinicAdminSelect"
              value={activeClinic.slug}
              onChange={(e) => {
                const found = clinics.find((c) => c.slug === e.target.value);
                if (found) onSelectClinic(found);
              }}
            >
              {clinics.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name} (/{c.slug})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>ลิงก์หน้าร้าน (สำหรับวางใน Rich Menu ของ LINE OA คลินิก)</label>
            <div className="share-url-row">
              <code className="share-url-code">/?clinic={activeClinic.slug}</code>
              <button
                type="button"
                className="btn-icon-text"
                onClick={() => handleCopyText('storefront', storefrontUrl)}
              >
                {copiedKey === 'storefront' ? <Check size={14} /> : <Copy size={14} />}
                {copiedKey === 'storefront' ? 'คัดลอกแล้ว' : 'คัดลอก'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Branch Sales Summary Card (Own Branch KPIs + Top Tests) */}
      <div className="panel-card clinic-sales-summary-card">
        <div className="card-head-row">
          <div className="card-title-icon">
            <BarChart3 size={16} color="#0f766e" />
            <div>
              <h3 className="card-title">สรุปยอดขายของสาขานี้ (ข้อมูลสมมติ)</h3>
              <p className="muted-small">
                ไม่รวมออเดอร์ที่ยกเลิก
                {branchSales.kpis.cancelledInScope > 0
                  ? ` (ยกเลิก ${branchSales.kpis.cancelledInScope} รายการ)`
                  : ''}{' '}
                · อัปเดตอัตโนมัติตามคำสั่งซื้อ
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon-text"
            onClick={onOpenDashboard}
          >
            <BarChart3 size={14} />
            ดูแดชบอร์ดทุกสาขา
          </button>
        </div>

        <div className="clinic-sales-kpi-grid tnum">
          <div className="clinic-sales-kpi clinic-sales-kpi-accent">
            <span>ยอดขายหน้าร้าน</span>
            <strong>{formatBaht(branchSales.kpis.clinicRevenue)}</strong>
          </div>
          <div className="clinic-sales-kpi">
            <span>อ้างอิง ATGenes</span>
            <strong>{formatBaht(branchSales.kpis.referenceRevenue)}</strong>
          </div>
          <div className="clinic-sales-kpi">
            <span>ส่วนต่างประมาณการ</span>
            <strong
              className={
                branchSales.kpis.estimatedSpread >= 0 ? 'val-positive' : 'val-negative'
              }
            >
              {branchSales.kpis.estimatedSpread >= 0 ? '+' : ''}
              {formatBaht(branchSales.kpis.estimatedSpread)}
            </strong>
          </div>
          <div className="clinic-sales-kpi">
            <span>ออเดอร์ / ชุดตรวจ</span>
            <strong>
              {branchSales.kpis.orderCount} / {branchSales.kpis.totalKits} ชุด
            </strong>
          </div>
        </div>

        {branchSales.topTests.length > 0 && (
          <div className="clinic-sales-top-block">
            <div className="dash-sub-heading">รายการตรวจขายดีของสาขานี้</div>
            <div className="clinic-sales-top-list">
              {branchSales.topTests.slice(0, 3).map((item, idx) => (
                <div key={item.code} className="clinic-sales-top-row">
                  <span className="clinic-sales-top-name">
                    <span className="rank-num tnum">{idx + 1}.</span> {item.nameTh}
                  </span>
                  <span className="clinic-sales-top-meta tnum">
                    {item.totalKits} ชุด · <strong>{formatBaht(item.clinicRevenue)}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Section Navigation */}
      <div className="clinic-admin-tabs" role="tablist" aria-label="หมวดตั้งค่าหลังบ้านคลินิก">
        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'brand'}
          className={`clinic-admin-tab ${sectionTab === 'brand' ? 'active' : ''}`}
          onClick={() => setSectionTab('brand')}
        >
          <Building2 size={15} />
          <span>ข้อมูลร้านและรูปภาพ</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'pricing'}
          className={`clinic-admin-tab ${sectionTab === 'pricing' ? 'active' : ''}`}
          onClick={() => setSectionTab('pricing')}
        >
          <Tag size={15} />
          <span>รายการและราคาขาย</span>
          {pricingDirty && <span className="unsaved-dot" title="มีการแก้ไขที่ยังไม่บันทึก" />}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'referrals'}
          className={`clinic-admin-tab ${sectionTab === 'referrals' ? 'active' : ''}`}
          onClick={() => {
            setSectionTab('referrals');
            loadReferrals();
          }}
          data-testid="clinic-admin-tab-referrals"
        >
          <Stethoscope size={15} />
          <span>ใบแนะนำ ({referrals.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'channels'}
          className={`clinic-admin-tab ${sectionTab === 'channels' ? 'active' : ''}`}
          onClick={() => setSectionTab('channels')}
        >
          <CreditCard size={15} />
          <span>LINE OA & รับเงิน</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={sectionTab === 'orders'}
          className={`clinic-admin-tab ${sectionTab === 'orders' ? 'active' : ''}`}
          onClick={() => setSectionTab('orders')}
        >
          <ClipboardList size={15} />
          <span>ออเดอร์ ({clinicOrders.length})</span>
        </button>
      </div>

      {toast && (
        <div className="toast-success" role="status">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}
      {error && <div className="error-banner">{error}</div>}

      {/* =================================================
          TAB 1: BRAND & IMAGES
         ================================================= */}
      {sectionTab === 'brand' && (
        <form className="clinic-brand-desktop-grid" onSubmit={handleSaveBrand}>
          {/* Live Storefront Hero Mini Preview (Right sticky column on desktop) */}
          <div className="clinic-brand-col-preview">
            <div className="panel-card">
              <div className="card-head-row">
                <div>
                  <h3 className="card-title">ตัวอย่างหัวหน้าร้านคลินิก</h3>
                  <p className="muted-small">อัปเดตตามชื่อ โลโก้ และรูปหน้าร้านที่ตั้งค่า</p>
                </div>
                <button
                  type="button"
                  className="btn-icon-text"
                  onClick={onPreviewStorefront}
                >
                  <ExternalLink size={14} />
                  เปิดดูเต็มจอ
                </button>
              </div>

              <div className="storefront-preview-frame">
                <div
                  className="storefront-hero-cover"
                  style={
                    activeClinic.coverUrl
                      ? { backgroundImage: `url(${activeClinic.coverUrl})` }
                      : undefined
                  }
                >
                  <div className="storefront-hero-scrim" />
                  <div className="storefront-hero-top-actions">
                    <span className="storefront-hero-badge">หน้าร้านคลินิก · ต้นแบบ</span>
                  </div>
                </div>
                <div className="storefront-hero-body">
                  <div className="storefront-logo-box">
                    {activeClinic.logoUrl ? (
                      <img src={activeClinic.logoUrl} alt={`โลโก้ ${name}`} />
                    ) : (
                      <Building2 size={22} strokeWidth={1.75} />
                    )}
                  </div>
                  <div className="storefront-hero-info">
                    <div className="storefront-hero-name">{name || activeClinic.name}</div>
                    <div className="storefront-hero-sub">{tagline || clinicType}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="clinic-brand-col-form view-stack">
            {/* Image Upload Controls */}
            <div className="panel-card">
            <h3 className="card-title">อัปโหลดรูปหน้าร้านและโลโก้ (เก็บในเครื่องเท่านั้น)</h3>
            <p className="muted-small">
              รองรับ PNG, JPG, WebP ขนาดไม่เกิน 3.5 MB · ไฟล์เก็บในโฟลเดอร์เครื่อง local (<code>data/uploads/</code>) ไม่ถูกส่งขึ้นออนไลน์หรือ git
            </p>

            <div className="upload-grid-2">
              <div className="upload-slot">
                <div className="upload-slot-label">
                  <ImageIcon size={15} />
                  <span>รูปหน้าร้าน (Cover / Banner)</span>
                </div>
                <div className="upload-preview-box upload-preview-cover">
                  {activeClinic.coverUrl ? (
                    <img src={activeClinic.coverUrl} alt="รูปหน้าร้านคลินิก" />
                  ) : (
                    <span className="upload-placeholder-text">ยังไม่ได้อัปโหลดรูปหน้าร้าน</span>
                  )}
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only-input"
                  onChange={(e) => handleImageUpload('cover', e.target.files?.[0])}
                />
                <div className="upload-actions">
                  <button
                    type="button"
                    className="btn-icon-text"
                    disabled={uploadingKind === 'cover'}
                    onClick={() => coverInputRef.current?.click()}
                  >
                    <Upload size={14} />
                    {uploadingKind === 'cover' ? 'กำลังอัปโหลด...' : 'เลือกรูปหน้าร้าน'}
                  </button>
                  {activeClinic.coverUrl && (
                    <button
                      type="button"
                      className="btn-icon-text btn-danger-ghost"
                      disabled={saving}
                      onClick={() => handleRemoveImage('cover')}
                    >
                      <Trash2 size={14} />
                      ลบ
                    </button>
                  )}
                </div>
              </div>

              <div className="upload-slot">
                <div className="upload-slot-label">
                  <Building2 size={15} />
                  <span>โลโก้คลินิก (สี่เหลี่ยมจัตุรัส)</span>
                </div>
                <div className="upload-preview-box upload-preview-logo">
                  {activeClinic.logoUrl ? (
                    <img src={activeClinic.logoUrl} alt="โลโก้คลินิก" />
                  ) : (
                    <span className="upload-placeholder-text">ยังไม่ได้อัปโหลดโลโก้</span>
                  )}
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only-input"
                  onChange={(e) => handleImageUpload('logo', e.target.files?.[0])}
                />
                <div className="upload-actions">
                  <button
                    type="button"
                    className="btn-icon-text"
                    disabled={uploadingKind === 'logo'}
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <Upload size={14} />
                    {uploadingKind === 'logo' ? 'กำลังอัปโหลด...' : 'เลือกโลโก้'}
                  </button>
                  {activeClinic.logoUrl && (
                    <button
                      type="button"
                      className="btn-icon-text btn-danger-ghost"
                      disabled={saving}
                      onClick={() => handleRemoveImage('logo')}
                    >
                      <Trash2 size={14} />
                      ลบ
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Clinic Profile Form */}
          <div className="panel-card">
            <h3 className="card-title">ข้อมูลพื้นฐานและที่อยู่คลินิก</h3>

            <div className="form-group">
              <label htmlFor="caClinicName">ชื่อคลินิกที่แสดงบนหน้าร้าน *</label>
              <input
                id="caClinicName"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="caClinicType">ประเภทคลินิก</label>
                <input
                  id="caClinicType"
                  type="text"
                  value={clinicType}
                  onChange={(e) => setClinicType(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="caStaffName">ผู้ดูแล / เจ้าหน้าที่ประสานงาน</label>
                <input
                  id="caStaffName"
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="caTagline">คำโปรยแนะนำหน้าร้าน</label>
              <input
                id="caTagline"
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="เช่น โปรแกรมตรวจสุขภาพเชิงลึกโดยแพทย์เฉพาะทาง"
              />
            </div>

            <div className="form-group">
              <label htmlFor="caPhone">เบอร์ติดต่อคลินิก (สมมติ)</label>
              <input
                id="caPhone"
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="caAddress">ที่อยู่คลินิก / จุดรับส่งชุดตรวจ</label>
              <textarea
                id="caAddress"
                rows={3}
                className="admin-textarea"
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
              />
            </div>

            <button type="submit" className="btn-primary btn-full" disabled={saving}>
              <Save size={15} />
              {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลร้านคลินิก'}
            </button>
          </div>
          </div>
        </form>
      )}

      {/* =================================================
          TAB 2: CATALOG TOGGLES & CUSTOM PRICING
         ================================================= */}
      {sectionTab === 'pricing' && (
        <div className="view-stack">
          <div className="panel-card">
            <div className="card-head-row">
              <div>
                <h3 className="card-title">จัดการรายการตรวจและราคาขายหน้าร้าน</h3>
                <p className="muted-small">
                  เปิดขาย <strong className="tnum">{pricingSummary.enabledCount}/{pricingSummary.total}</strong> รายการ ·
                  ตั้งราคาเอง <strong className="tnum">{pricingSummary.customPriceCount}</strong> รายการ
                </p>
              </div>
              <button
                type="button"
                className="btn-primary btn-compact"
                disabled={saving}
                onClick={handleSavePricing}
              >
                <Save size={14} />
                {saving ? 'กำลังบันทึก...' : pricingDirty ? 'บันทึกราคา*' : 'บันทึกราคา'}
              </button>
            </div>

            <div className="pricing-integrity-note">
              ราคาอ้างอิงจาก ATGG (<code>catalog.json</code>) จะไม่ถูกแก้ไข — ราคาขายคลินิกที่ตั้งในหน้านี้เก็บแยกเฉพาะร้านนี้ในเครื่องเท่านั้น
            </div>

            <div className="search-box">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="ค้นหารหัสหรือชื่อชุดตรวจ เช่น ATG-H09, ฮอร์โมน, BRCA"
              />
            </div>

            <div className="category-scroll">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`cat-chip ${catalogCategory === cat ? 'active' : ''}`}
                  onClick={() => setCatalogCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="pricing-bulk-actions">
              <button type="button" className="btn-icon-text" onClick={handleEnableAllItems}>
                เปิดขายทุกรายการ
              </button>
              <button
                type="button"
                className="btn-icon-text"
                onClick={handleResetAllPricesToReference}
              >
                ใช้ราคาอ้างอิง ATGG ทั้งหมด
              </button>
            </div>
          </div>

          <div className="pricing-list">
            {filteredCatalog.map((item) => {
              const held = isPriceHeld(item.code);
              const ov = overridesDraft[item.code];
              const isEnabled = !held && (ov ? ov.enabled !== false : true);
              const inputStr = held ? '' : (priceInputs[item.code] ?? '');
              const effectivePrice =
                !held && ov && typeof ov.clinicPrice === 'number' && ov.clinicPrice > 0
                  ? ov.clinicPrice
                  : item.price;
              const diff = effectivePrice - item.price;
              const diffPct = item.price > 0 ? Math.round((diff / item.price) * 100) : 0;

              return (
                <div
                  key={item.code}
                  className={`panel-card pricing-row-card ${isEnabled ? '' : 'is-disabled'}`}
                >
                  <div className="pricing-row-top">
                    <ProductThumbnail
                      code={item.code}
                      nameTh={item.nameTh}
                      category={item.category}
                      variant="mini"
                    />
                    <div className="pricing-row-info">
                      <div className="pricing-row-code">
                        <span>{item.code}</span> · <span>{item.category}</span>
                      </div>
                      <div className="pricing-row-name">{item.nameTh}</div>
                      <div className="pricing-row-ref tnum">
                        ราคาอ้างอิง ATGG: <strong>{formatBaht(item.price)}</strong>
                      </div>
                    </div>

                    {held ? (
                      <span className="row-tag-hold">{PRICE_HOLD_BADGE}</span>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        className={`toggle-pill ${isEnabled ? 'on' : 'off'}`}
                        onClick={() => handleToggleItemEnabled(item.code)}
                      >
                        <span className="toggle-pill-knob" />
                        <span className="toggle-pill-label">{isEnabled ? 'เปิดขาย' : 'ปิด'}</span>
                      </button>
                    )}
                  </div>

                  {held ? (
                    <div className="pricing-row-hold-note">{PRICE_HOLD_NOTICE}</div>
                  ) : (
                    <div className="pricing-row-editor">
                      <div className="pricing-input-group">
                        <label htmlFor={`price-${item.code}`}>ราคาขายหน้าร้านคลินิก (บาท)</label>
                        <div className="pricing-input-wrap">
                          <input
                            id={`price-${item.code}`}
                            type="text"
                            inputMode="numeric"
                            value={inputStr}
                            disabled={!isEnabled}
                            placeholder={`${item.price} (ราคาอ้างอิง)`}
                            onChange={(e) => handlePriceInputChange(item.code, e.target.value)}
                          />
                          {inputStr !== '' && (
                            <button
                              type="button"
                              className="btn-clear-price"
                              onClick={() => handleClearItemPrice(item.code)}
                              title="กลับไปใช้ราคาอ้างอิง"
                            >
                              รีเซ็ต
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="pricing-diff-box tnum">
                        {diff === 0 ? (
                          <span className="diff-neutral">ใช้ราคาอ้างอิง ATGG</span>
                        ) : diff > 0 ? (
                          <span className="diff-positive">
                            +{formatBaht(diff)} (+{diffPct}%)
                          </span>
                        ) : (
                          <span className="diff-negative">
                            {formatBaht(diff)} ({diffPct}%)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pricing-bottom-save">
            <button
              type="button"
              className="btn-primary btn-full"
              disabled={saving}
              onClick={handleSavePricing}
            >
              <Save size={15} />
              {saving ? 'กำลังบันทึก...' : 'บันทึกรายการตรวจและราคาขายทั้งหมด'}
            </button>
          </div>
        </div>
      )}

      {/* =================================================
          TAB 2b: ADVISOR REFERRALS (ใบแนะนำรอลูกค้า/คลินิกยืนยัน)
         ================================================= */}
      {sectionTab === 'referrals' && (
        <div className="view-stack" data-testid="clinic-admin-referrals-panel">
          <div className="panel-card">
            <div className="card-head-row">
              <div>
                <h3 className="card-title">ใบแนะนำชุดตรวจจากลูกค้า ({referrals.length})</h3>
                <p className="muted-small">
                  เก็บเฉพาะในหน่วยความจำ (ไม่เขียนข้อมูลสุขภาพลงดิสก์) · แพทย์หรือเจ้าหน้าที่ต้องกดยืนยันก่อนจึงจะส่งเข้าตะกร้าหรือสร้างคำสั่งซื้อได้
                </p>
              </div>
              <button
                type="button"
                className="btn-icon-text"
                onClick={loadReferrals}
                disabled={referralsLoading}
              >
                <RotateCcw size={14} />
                รีเฟรช
              </button>
            </div>
          </div>

          {referrals.length === 0 ? (
            <div className="empty-card">
              <Stethoscope size={30} />
              <p>ยังไม่มีใบแนะนำที่ลูกค้าส่งเข้ามาสำหรับคลินิกนี้</p>
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={onPreviewStorefront}
              >
                ไปหน้าหน้าร้านเพื่อลองใช้ "ช่วยเลือกชุดตรวจ"
              </button>
            </div>
          ) : (
            <div className="order-list">
              {referrals.map((ref) => {
                const isBusy = referralBusyId === ref.id;
                const statusLabel =
                  ref.status === 'pending_clinic_review'
                    ? 'รอคลินิกพิจารณา'
                    : ref.status === 'confirmed'
                      ? 'แพทย์/เจ้าหน้าที่ยืนยันแล้ว'
                      : ref.status === 'converted_to_order'
                        ? `สร้างออเดอร์แล้ว (${ref.convertedOrderId || ''})`
                        : 'ปฏิเสธ/นัดพบแพทย์';
                return (
                  <article
                    key={ref.id}
                    className="panel-card referral-card"
                    data-testid={`referral-card-${ref.id}`}
                  >
                    <div className="order-head-top">
                      <div>
                        <span className="order-id tnum">{ref.id}</span>
                        <span className="muted-small"> · {formatThaiDateTime(ref.createdAt)}</span>
                      </div>
                      <span
                        className={`advisor-single-badge ${
                          ref.status === 'pending_clinic_review' ? 'badge-hold' : ''
                        }`}
                        data-testid={`referral-status-${ref.id}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    <ul className="order-items-ul">
                      {ref.recommendations.map((rec) => (
                        <li key={rec.code}>
                          <span>
                            <strong>{rec.code}</strong> · {rec.nameTh}
                          </span>
                          <span>
                            {rec.priceHold
                              ? 'รอยืนยันราคา (งดสั่ง)'
                              : rec.requiresDoctorConsultOnly
                                ? 'ปรึกษาแพทย์ก่อน (ไม่สร้างออเดอร์)'
                                : rec.displayPrice !== null
                                  ? formatBaht(rec.displayPrice)
                                  : '-'}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {ref.doctorSummary && (
                      <details className="referral-summary-details">
                        <summary>ดูสรุปข้อมูลเบื้องต้นสำหรับแพทย์</summary>
                        <pre className="advisor-summary-pre">{ref.doctorSummary}</pre>
                      </details>
                    )}

                    {ref.reviewedBy && (
                      <div className="muted-small">
                        ผู้พิจารณา: <strong>{ref.reviewedBy}</strong>
                        {ref.reviewNote ? ` · ${ref.reviewNote}` : ''}
                      </div>
                    )}

                    {ref.status === 'pending_clinic_review' && (
                      <div className="referral-actions">
                        <button
                          type="button"
                          className="btn-primary btn-compact"
                          disabled={isBusy}
                          data-testid={`btn-confirm-referral-${ref.id}`}
                          onClick={async () => {
                            setReferralBusyId(ref.id);
                            setError(null);
                            try {
                              const updated = await confirmAdvisorReferral(
                                ref.id,
                                activeClinic.staffName,
                                'แพทย์/เจ้าหน้าที่คลินิกตรวจสอบและยืนยันใบแนะนำแล้ว'
                              );
                              setReferrals((prev) =>
                                prev.map((r) => (r.id === updated.id ? updated : r))
                              );
                              showToast(`ยืนยันใบแนะนำ ${updated.id} เรียบร้อยแล้ว`);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'ยืนยันไม่สำเร็จ');
                            } finally {
                              setReferralBusyId(null);
                            }
                          }}
                        >
                          <Check size={14} />
                          แพทย์/เจ้าหน้าที่ยืนยันใบแนะนำ
                        </button>
                        <button
                          type="button"
                          className="btn-icon-text"
                          disabled={isBusy}
                          onClick={async () => {
                            setReferralBusyId(ref.id);
                            setError(null);
                            try {
                              const updated = await declineAdvisorReferral(
                                ref.id,
                                activeClinic.staffName,
                                'แนะนำให้นัดพบแพทย์ที่คลินิกก่อน'
                              );
                              setReferrals((prev) =>
                                prev.map((r) => (r.id === updated.id ? updated : r))
                              );
                              showToast(`อัปเดตสถานะใบแนะนำ ${updated.id} แล้ว`);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ');
                            } finally {
                              setReferralBusyId(null);
                            }
                          }}
                        >
                          นัดปรึกษาแพทย์ก่อน
                        </button>
                      </div>
                    )}

                    {ref.status === 'confirmed' && (
                      <div className="referral-actions">
                        {ref.eligibleCodes.length > 0 ? (
                          <>
                            {onLoadReferralToCart && (
                              <button
                                type="button"
                                className="btn-icon-text"
                                disabled={isBusy}
                                data-testid={`btn-referral-to-cart-${ref.id}`}
                                onClick={() => onLoadReferralToCart(ref.eligibleCodes)}
                              >
                                <ShoppingCart size={14} />
                                ส่งเข้าตะกร้า ({ref.eligibleCodes.length} รายการ)
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-primary btn-compact"
                              disabled={isBusy}
                              data-testid={`btn-referral-create-order-${ref.id}`}
                              onClick={async () => {
                                setReferralBusyId(ref.id);
                                setError(null);
                                try {
                                  const res = await createOrderFromReferral(
                                    ref.id,
                                    activeClinic.staffName
                                  );
                                  setReferrals((prev) =>
                                    prev.map((r) =>
                                      r.id === res.referral.id ? res.referral : r
                                    )
                                  );
                                  onOrderCreatedFromReferral?.(res.order);
                                  showToast(
                                    `สร้างคำสั่งซื้อ ${res.order.id} จากใบแนะนำ ${ref.id} แล้ว`
                                  );
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : 'สร้างคำสั่งซื้อไม่สำเร็จ'
                                  );
                                } finally {
                                  setReferralBusyId(null);
                                }
                              }}
                            >
                              <CheckCircle2 size={14} />
                              สร้างคำสั่งซื้อ ({ref.eligibleCodes.length} รายการ)
                            </button>
                          </>
                        ) : (
                          <div className="pricing-row-hold-note">
                            รายการทั้งหมดในใบแนะนำนี้เป็นกลุ่ม "ปรึกษาแพทย์ก่อน" หรือ "รอยืนยันราคา" จึงไม่สร้างตะกร้า/คำสั่งซื้ออัตโนมัติ
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================
          TAB 3: LINE OA & PAYMENT CHANNELS (MOCK)
         ================================================= */}
      {sectionTab === 'channels' && (
        <form className="clinic-channels-desktop-grid" onSubmit={handleSaveChannels}>
          <div className="clinic-channels-col-left view-stack">
            {/* LINE OA Card */}
            <div className="panel-card">
            <div className="card-head-row">
              <div className="card-title-icon">
                <MessageCircle size={17} color="#06c755" />
                <h3 className="card-title">เชื่อมต่อ LINE OA ของคลินิก (ข้อมูลสมมติ)</h3>
              </div>
              <span className="mock-badge">ยังไม่เชื่อมบัญชี LINE จริง</span>
            </div>

            <p className="muted-small">
              คลินิกสามารถนำลิงก์หน้าร้าน <code>/?clinic={activeClinic.slug}</code> ไปวางใน Rich Menu ของ LINE OA คลินิก และแสดงปุ่มแชท LINE OA บนหน้าร้าน
            </p>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="caLineHandle">ชื่อ / ID LINE OA คลินิก (สมมติ)</label>
                <input
                  id="caLineHandle"
                  type="text"
                  value={lineOaHandle}
                  onChange={(e) => setLineOaHandle(e.target.value)}
                  placeholder="@demo-clinic"
                />
              </div>
              <div className="form-group">
                <label htmlFor="caLineUrl">ลิงก์เพิ่มเพื่อน / แชท LINE OA (สมมติ)</label>
                <input
                  id="caLineUrl"
                  type="url"
                  value={lineOaUrl}
                  onChange={(e) => setLineOaUrl(e.target.value)}
                  placeholder="https://line.me/R/ti/p/@demo-clinic"
                />
              </div>
            </div>

            <div className="channel-toggle-row">
              <div>
                <div className="channel-toggle-title">
                  เปิดจำลองแจ้งเตือน LINE Messaging API อัตโนมัติเมื่อมีออเดอร์/เปลี่ยนสถานะ
                </div>
                <div className="muted-small">
                  เมื่อเปิดใช้งาน การสั่งซื้อใหม่หรืออัปเดตสถานะของคลินิกนี้จะบันทึก Flex Message จำลองเข้า log ในเครื่องอัตโนมัติ (ไม่ส่งออกบัญชี LINE จริง)
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={lineMessagingWebhookReady}
                className={`toggle-pill ${lineMessagingWebhookReady ? 'on' : 'off'}`}
                onClick={() => setLineMessagingWebhookReady((v) => !v)}
              >
                <span className="toggle-pill-knob" />
                <span className="toggle-pill-label">
                  {lineMessagingWebhookReady ? 'เปิด (จำลอง)' : 'ปิดอยู่'}
                </span>
              </button>
            </div>
          </div>

          {/* Rich Menu Link Generator Card */}
          <div className="panel-card">
            <div className="card-head-row">
              <div className="card-title-icon">
                <Link2 size={16} color="#0f766e" />
                <h3 className="card-title">ตัวสร้างลิงก์ติด Rich Menu ของ LINE OA</h3>
              </div>
              <span className="mock-badge">1 LINE MINI App · แยกหน้าร้านด้วย slug</span>
            </div>

            <div className="form-group">
              <label>ลิงก์พรีวิวในเครื่อง (Local Prototype)</label>
              <div className="share-url-row">
                <code className="share-url-code">{localPreviewUrl}</code>
                <button
                  type="button"
                  className="btn-icon-text"
                  onClick={() => handleCopyText('local_rich', localPreviewUrl)}
                >
                  {copiedKey === 'local_rich' ? <Check size={14} /> : <Copy size={14} />}
                  {copiedKey === 'local_rich' ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label>ลิงก์รูปแบบ LIFF สำหรับใช้จริงเมื่อขึ้นระบบ</label>
              <div className="share-url-row">
                <code className="share-url-code">{liffRichMenuUrl}</code>
                <button
                  type="button"
                  className="btn-icon-text"
                  onClick={() => handleCopyText('liff_rich', liffRichMenuUrl)}
                >
                  {copiedKey === 'liff_rich' ? <Check size={14} /> : <Copy size={14} />}
                  {copiedKey === 'liff_rich' ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
            </div>

            <div className="rich-menu-steps">
              <div className="dash-sub-heading">ขั้นตอนวางลิงก์ใน LINE Official Account Manager</div>
              <ol className="rich-menu-ol">
                <li>เปิด <strong>LINE Official Account Manager</strong> → เมนู <strong>Rich Menu</strong> แล้วเลือกปุ่มที่ต้องการให้คนไข้/คลินิกกดเข้าหน้าร้าน</li>
                <li>ตั้งค่า Action Type เป็น <strong>ลิงก์ (URI)</strong> แล้ววางลิงก์ LIFF ด้านบน (ระบุ <code>?clinic={activeClinic.slug}</code>)</li>
                <li>บันทึกและเปิดใช้งาน — แอปจะดึงชื่อร้าน รูปหน้าร้าน และราคาขายของคลินิกนี้โดยอัตโนมัติ</li>
              </ol>
            </div>
          </div>

          {/* Webhook & Messaging API .env Security Checklist */}
          <div className="panel-card">
            <div className="card-head-row">
              <div className="card-title-icon">
                <Webhook size={16} color="#0f766e" />
                <h3 className="card-title">ตั้งค่า Webhook & เช็กลิสต์ Messaging API (.env)</h3>
              </div>
              <span className="env-safe-badge">
                <ShieldCheck size={13} />
                ไม่เก็บ Secret ในเบราว์เซอร์
              </span>
            </div>

            <div className="form-group">
              <label>Webhook URL ประจำคลินิก (รองรับตรวจลายเซ็น X-Line-Signature แบบ HMAC-SHA256)</label>
              <div className="share-url-row">
                <code className="share-url-code">{webhookUrlTemplate}</code>
                <button
                  type="button"
                  className="btn-icon-text"
                  onClick={() => handleCopyText('webhook_url', webhookUrlTemplate)}
                >
                  {copiedKey === 'webhook_url' ? <Check size={14} /> : <Copy size={14} />}
                  {copiedKey === 'webhook_url' ? 'คัดลอกแล้ว' : 'คัดลอก'}
                </button>
              </div>
            </div>

            <div className="env-checklist">
              <div className="env-check-row">
                <code>{lineEnvStatus?.secretEnvName || `LINE_OA_CHANNEL_SECRET_${clinicEnvKey}`}</code>
                <span className={`env-status-pill ${lineEnvStatus?.hasSecret ? 'ready' : 'mock'}`}>
                  {lineEnvStatus?.hasSecret ? 'ตั้งค่าใน .env แล้ว' : 'โหมดจำลอง (ยังไม่ตั้งค่า)'}
                </span>
              </div>
              <div className="env-check-row">
                <code>{lineEnvStatus?.tokenEnvName || `LINE_OA_ACCESS_TOKEN_${clinicEnvKey}`}</code>
                <span className={`env-status-pill ${lineEnvStatus?.hasToken ? 'ready' : 'mock'}`}>
                  {lineEnvStatus?.hasToken ? 'ตั้งค่าใน .env แล้ว' : 'โหมดจำลอง (ยังไม่ตั้งค่า)'}
                </span>
              </div>
              <div className="env-check-row">
                <code>{lineEnvStatus?.targetEnvName || `LINE_OA_TARGET_ID_${clinicEnvKey}`}</code>
                <span className={`env-status-pill ${lineEnvStatus?.hasTargetId ? 'ready' : 'mock'}`}>
                  {lineEnvStatus?.hasTargetId ? 'ตั้งค่าใน .env แล้ว' : 'โหมดจำลอง (ยังไม่ตั้งค่า)'}
                </span>
              </div>
              <div className="env-check-row">
                <code>LINE_LIVE_SEND_ENABLED</code>
                <span className={`env-status-pill ${lineEnvStatus?.liveSendEnabled ? 'ready' : 'mock'}`}>
                  {lineEnvStatus?.liveSendEnabled ? 'เปิดส่งจริง' : 'false (ล็อกโหมดจำลองในเครื่อง)'}
                </span>
              </div>
            </div>

            <p className="dash-footnote">
              เพื่อความปลอดภัยสูงสุด ไม่มีช่องกรอก Channel Secret หรือ Access Token ในหน้าเว็บ — เมื่อขึ้นเซิร์ฟเวอร์จริงให้ตั้งค่าในไฟล์ <code>.env</code> ฝั่งเซิร์ฟเวอร์เท่านั้น (ดูตัวอย่างใน <code>.env.example</code>)
            </p>
          </div>

          {/* PromptPay Card */}
          <div className="panel-card">
            <div className="card-head-row">
              <div className="card-title-icon">
                <CreditCard size={17} color="#113566" />
                <h3 className="card-title">PromptPay QR รับเงินเข้าคลินิก (ข้อมูลสมมติ)</h3>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={promptPayEnabled}
                className={`toggle-pill ${promptPayEnabled ? 'on' : 'off'}`}
                onClick={() => setPromptPayEnabled((v) => !v)}
              >
                <span className="toggle-pill-knob" />
                <span className="toggle-pill-label">{promptPayEnabled ? 'เปิดใช้งาน' : 'ปิด'}</span>
              </button>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="caPromptPayId">เบอร์โทร / เลขนิติบุคคล PromptPay (สมมติ)</label>
                <input
                  id="caPromptPayId"
                  type="text"
                  value={promptPayId}
                  onChange={(e) => setPromptPayId(e.target.value)}
                  placeholder="เช่น 080-000-0101 หรือ 0105500000000"
                />
              </div>
              <div className="form-group">
                <label htmlFor="caPromptPayAcct">ชื่อบัญชีรับเงินที่แสดงใต้ QR (สมมติ)</label>
                <input
                  id="caPromptPayAcct"
                  type="text"
                  value={promptPayAccountName}
                  onChange={(e) => setPromptPayAccountName(e.target.value)}
                  placeholder="เช่น คลินิก... (บัญชีสมมติ)"
                />
              </div>
            </div>
          </div>

          {/* LINE Pay Thailand Card */}
          <div className="panel-card">
            <div className="card-head-row">
              <div className="card-title-icon">
                <CreditCard size={17} color="#06c755" />
                <h3 className="card-title">LINE Pay (Thailand) — ข้อมูลสมมติ</h3>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={linePayEnabled}
                className={`toggle-pill ${linePayEnabled ? 'on' : 'off'}`}
                onClick={() => setLinePayEnabled((v) => !v)}
              >
                <span className="toggle-pill-knob" />
                <span className="toggle-pill-label">{linePayEnabled ? 'เปิดใช้งาน' : 'ปิด'}</span>
              </button>
            </div>

            <p className="muted-small">
              LINE Pay ในไทยอยู่ภายใต้ LINE Pay (Thailand) — เมื่อขึ้นใช้งานจริงคลินิกต้องยืนยันร้านค้า (KYC) หรือต่อผ่านตัวกลางรับชำระเงิน (Omise / 2C2P)
            </p>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="caLinePayMode">รูปแบบการเชื่อมต่อ (สำหรับวางแผน)</label>
                <select
                  id="caLinePayMode"
                  value={linePayMode}
                  onChange={(e) => setLinePayMode(e.target.value as LinePayMode)}
                >
                  {(Object.keys(LINE_PAY_MODE_LABELS) as LinePayMode[]).map((modeKey) => (
                    <option key={modeKey} value={modeKey}>
                      {LINE_PAY_MODE_LABELS[modeKey]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="caLinePayLabel">ชื่อร้านค้า / หมายเหตุแสดงตอนชำระเงิน (สมมติ)</label>
                <input
                  id="caLinePayLabel"
                  type="text"
                  value={linePayMerchantLabel}
                  onChange={(e) => setLinePayMerchantLabel(e.target.value)}
                />
              </div>
            </div>
          </div>

          <button type="submit" className="btn-primary btn-full" disabled={saving}>
            <Save size={15} />
            {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า LINE OA และช่องทางรับเงิน'}
          </button>
          </div>

          <div className="clinic-channels-col-right view-stack">
            {/* Flex Message Preview + Dry-Run Test + Recent 5 Logs */}
            <div className="panel-card">
            <div className="card-head-row">
              <div className="card-title-icon">
                <MessageCircle size={16} color="#06c755" />
                <h3 className="card-title">พรีวิวการ์ดแจ้งเตือน LINE (Flex Message) & ทดสอบในเครื่อง</h3>
              </div>
              <span className="mock-badge">PDPA-safe · ไม่มีข้อมูลคนไข้</span>
            </div>

            <div className="line-preview-controls">
              <div className="dash-seg-group" role="tablist" aria-label="เลือกประเภทการ์ด Flex">
                <button
                  type="button"
                  role="tab"
                  aria-selected={flexEventType === 'order_created'}
                  className={`dash-seg-btn ${flexEventType === 'order_created' ? 'active' : ''}`}
                  onClick={() => setFlexEventType('order_created')}
                >
                  คำสั่งซื้อใหม่
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={flexEventType === 'order_status_updated'}
                  className={`dash-seg-btn ${flexEventType === 'order_status_updated' ? 'active' : ''}`}
                  onClick={() => setFlexEventType('order_status_updated')}
                >
                  อัปเดตสถานะ
                </button>
              </div>

              {clinicOrders.length > 0 && (
                <select
                  aria-label="เลือกคำสั่งซื้อตัวอย่างสำหรับพรีวิวการ์ด LINE"
                  className="dash-select line-order-select"
                  value={previewOrderId}
                  onChange={(e) => setPreviewOrderId(e.target.value)}
                >
                  <option value="">ออเดอร์ล่าสุดของคลินิกนี้</option>
                  {clinicOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} · {ORDER_STATUS_META[o.status].shortLabel}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {flexLoading && !flexPreview ? (
              <p className="muted-small">กำลังโหลดพรีวิวการ์ด LINE Flex...</p>
            ) : flexPreview ? (
              <LineFlexPreviewCard
                preview={flexPreview}
                clinicHandle={lineOaHandle || activeClinic.lineOaHandle}
              />
            ) : null}

            <div className="line-test-actions">
              <button
                type="button"
                className="btn-primary btn-compact"
                disabled={testingLineAction !== null}
                onClick={handleTestLineDispatch}
              >
                <Send size={14} />
                {testingLineAction === 'dispatch'
                  ? 'กำลังบันทึก...'
                  : 'ทดสอบยิงแจ้งเตือนจำลอง (ในเครื่อง)'}
              </button>
              <button
                type="button"
                className="btn-icon-text"
                disabled={testingLineAction !== null}
                onClick={handleTestMockWebhook}
              >
                <Webhook size={14} />
                {testingLineAction === 'webhook'
                  ? 'กำลังทดสอบ...'
                  : 'ทดสอบรับ Webhook จำลอง'}
              </button>
            </div>

            <div className="line-logs-section">
              <div className="line-logs-head">
                <span className="dash-sub-heading">
                  ประวัติแจ้งเตือนจำลอง & Webhook ล่าสุด (แสดง 5 รายการล่าสุด)
                </span>
                <span className="muted-small tnum">{lineLogs.length} รายการ</span>
              </div>

              {lineLogs.length === 0 ? (
                <div className="line-logs-empty">
                  ยังไม่มีประวัติการทดสอบของคลินิกนี้ — กดปุ่มทดสอบด้านบนเพื่อสร้าง log จำลองในเครื่อง
                </div>
              ) : (
                <div className="line-logs-list">
                  {lineLogs.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="line-log-row">
                      <div className="line-log-top">
                        <div className="line-log-badges">
                          <span
                            className={`line-dir-pill ${
                              entry.direction === 'inbound' ? 'dir-in' : 'dir-out'
                            }`}
                          >
                            {entry.direction === 'inbound' ? 'Webhook เข้า' : 'แจ้งเตือนออก'}
                          </span>
                          <span className="line-mode-pill">
                            {entry.deliveryStatus === 'simulated'
                              ? 'จำลอง (simulated)'
                              : entry.deliveryStatus === 'received'
                                ? 'รับแล้ว (200)'
                                : entry.deliveryStatus}
                          </span>
                        </div>
                        <span className="line-log-time tnum">
                          {formatThaiDateTime(entry.createdAt)}
                        </span>
                      </div>
                      <div className="line-log-summary">{entry.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live PromptPay QR Preview on Right Column */}
          {promptPayEnabled && (
            <div className="panel-card">
              <div className="card-head-row">
                <div className="card-title-icon">
                  <CreditCard size={16} color="#113566" />
                  <h3 className="card-title">ตัวอย่าง PromptPay QR หน้าร้าน</h3>
                </div>
                <span className="mock-badge">ตัวอย่างยอด 2,990 บาท</span>
              </div>
              <div className="qr-preview-wrap">
                <PromptPayQrMock
                  promptPayId={promptPayId}
                  accountName={promptPayAccountName || name}
                  amount={2990}
                  compact
                />
              </div>
            </div>
          )}
          </div>
        </form>
      )}

      {/* =================================================
          TAB 4: CLINIC STOREFRONT ORDERS
         ================================================= */}
      {sectionTab === 'orders' && (
        <div className="view-stack">
          <div className="panel-card">
            <div className="card-head-row">
              <div>
                <h3 className="card-title">คำสั่งซื้อของ {activeClinic.name}</h3>
                <p className="muted-small">
                  แสดงยอดขายหน้าร้านคลินิกคู่กับยอดอ้างอิง ATGG เพื่อส่งต่อสั่งชุดตรวจ
                </p>
              </div>
              <button
                type="button"
                className="btn-icon-text"
                onClick={onOpenSuperAdmin}
              >
                <ExternalLink size={14} />
                ดูฝั่งหลังบ้าน ATGG
              </button>
            </div>
          </div>

          {clinicOrders.length === 0 ? (
            <div className="empty-card">
              <Package size={32} />
              <p>ยังไม่มีคำสั่งซื้อของร้านคลินิกนี้</p>
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={onPreviewStorefront}
              >
                ไปหน้าหน้าร้านเพื่อลองสั่งซื้อ
              </button>
            </div>
          ) : (
            <div className="order-list">
              {clinicOrders.map((order) => {
                const meta = ORDER_STATUS_META[order.status];
                const clinicTotal = order.clinicTotal ?? order.referenceTotal;
                const paymentLabel = order.paymentMethod
                  ? PAYMENT_METHOD_LABELS[order.paymentMethod]
                  : PAYMENT_METHOD_LABELS.b2b_invoice_mock;

                return (
                  <article key={order.id} className="panel-card">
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

                    <div className="clinic-order-payment-row">
                      <span>ช่องทางชำระเงิน: <strong>{paymentLabel}</strong></span>
                      {order.slipSimulated && (
                        <span className="slip-sim-pill">แนบสลิปจำลองแล้ว</span>
                      )}
                    </div>

                    <ul className="order-items-ul">
                      {order.items.map((it) => {
                        const lineClinicTotal = it.clinicSubtotal ?? it.subtotal;
                        return (
                          <li key={it.code}>
                            <span>
                              <strong>{it.code}</strong> · {it.nameTh}
                            </span>
                            <span>
                              {it.quantity} ชุด · {formatBaht(lineClinicTotal)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>

                    <div className="clinic-order-totals tnum">
                      <div>
                        <span>ยอดอ้างอิง ATGG:</span>{' '}
                        <strong>{formatBaht(order.referenceTotal)}</strong>
                      </div>
                      <div className="clinic-order-total-main">
                        <span>ยอดหน้าร้านคลินิก:</span>{' '}
                        <strong>{formatBaht(clinicTotal)}</strong>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
