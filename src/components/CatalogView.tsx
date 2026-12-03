import { useMemo, useState } from 'react';
import { CenterPopup, Popup, SearchBar, Tabs } from 'antd-mobile';
import {
  Building2,
  Check,
  ChevronDown,
  Copy,
  MessageCircle,
  Minus,
  Plus,
  Settings2,
  X,
} from 'lucide-react';
import type { CatalogDataset, CatalogItem, ClinicStorefront } from '../types';
import { formatBaht } from '../lib/format';
import { isPriceHeld, PRICE_HOLD_BADGE } from '../lib/priceHold';
import {
  getClinicSellingPrice,
  hasCustomClinicPrice,
  isItemEnabledForClinic,
} from '../lib/pricing';
import { useMediaQuery } from '../lib/useMediaQuery';
import { ProductThumbnail } from './ProductThumbnail';

interface CatalogViewProps {
  dataset: CatalogDataset;
  activeClinic: ClinicStorefront;
  cartQuantities: Record<string, number>;
  onAddToCart: (item: CatalogItem, delta: number) => void;
  onSelectItem: (item: CatalogItem) => void;
  onOpenClinicProfile: () => void;
  onOpenClinicAdmin: () => void;
}

const RECOMMENDED_TAB = '__recommended__';

function buildSecondaryMeta(item: CatalogItem): string {
  const parts: string[] = [];
  if (item.specimen) {
    parts.push(item.specimen);
  } else if (item.type) {
    parts.push(item.type);
  }
  if (item.testCount) {
    parts.push(`${item.testCount} รายการ`);
  }
  return parts.join(' · ') || 'ชุดตรวจแล็บ ATGenes';
}

function shortCategoryTabLabel(cat: string): string {
  if (cat === 'โรคติดเชื้อและโรคติดต่อทางเพศสัมพันธ์') return 'โรคติดเชื้อ / STD';
  if (cat === 'ชะลอวัยและเวลเนส') return 'ชะลอวัย';
  if (cat === 'ตรวจสุขภาพทั่วไป') return 'ตรวจสุขภาพ';
  return cat;
}

export function CatalogView({
  dataset,
  activeClinic,
  cartQuantities,
  onAddToCart,
  onSelectItem,
  onOpenClinicProfile,
  onOpenClinicAdmin,
}: CatalogViewProps) {
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<string>('ทั้งหมด');
  const [showLineSheet, setShowLineSheet] = useState(false);
  const [copiedLineUrl, setCopiedLineUrl] = useState(false);
  const isCenteredModal = useMediaQuery('(min-width: 640px)');

  const enabledItems = useMemo(
    () => dataset.items.filter((item) => isItemEnabledForClinic(activeClinic, item.code)),
    [dataset.items, activeClinic]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(enabledItems.map((item) => item.category)));
    return [
      { key: 'ทั้งหมด', title: 'ทั้งหมด' },
      { key: RECOMMENDED_TAB, title: 'แนะนำคลินิก' },
      ...unique.map((cat) => ({ key: cat, title: shortCategoryTabLabel(cat) })),
    ];
  }, [enabledItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enabledItems.filter((item) => {
      if (activeTab === RECOMMENDED_TAB) {
        if (item.cpoStarterGroups.length === 0) return false;
      } else if (activeTab !== 'ทั้งหมด' && item.category !== activeTab) {
        return false;
      }
      if (!q) return true;
      return (
        item.nameTh.toLowerCase().includes(q) ||
        (item.nameEn && item.nameEn.toLowerCase().includes(q)) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.includedTests && item.includedTests.toLowerCase().includes(q))
      );
    });
  }, [enabledItems, search, activeTab]);

  async function handleCopyLineOa() {
    if (!activeClinic.lineOaUrl) return;
    try {
      await navigator.clipboard.writeText(activeClinic.lineOaUrl);
      setCopiedLineUrl(true);
      setTimeout(() => setCopiedLineUrl(false), 1800);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  }

  return (
    <div className="catalog-screen">
      {/* Storefront Hero Banner (Cover + Logo + Clinic Name + LINE OA CTA) */}
      <section className="storefront-hero" aria-label="ข้อมูลหน้าร้านคลินิก">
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
            <span className="storefront-hero-badge">ATGG · ATGenes</span>
            <button
              type="button"
              className="storefront-hero-settings-btn"
              onClick={onOpenClinicAdmin}
              aria-label="ตั้งค่าหน้าร้านคลินิก"
            >
              <Settings2 size={13} strokeWidth={2} />
              <span>ตั้งค่าร้าน</span>
            </button>
          </div>
        </div>

        <div className="storefront-hero-body">
          <div className="storefront-logo-box">
            {activeClinic.logoUrl ? (
              <img src={activeClinic.logoUrl} alt={`โลโก้ ${activeClinic.name}`} />
            ) : (
              <Building2 size={22} strokeWidth={1.75} />
            )}
          </div>

          <div className="storefront-hero-info">
            <button
              type="button"
              className="storefront-clinic-switch"
              onClick={onOpenClinicProfile}
              aria-label="สลับคลินิกสมมติ"
            >
              <span className="storefront-hero-name">{activeClinic.name}</span>
              <ChevronDown size={15} strokeWidth={2} className="clinic-select-chevron" />
            </button>
            <p className="storefront-hero-sub">
              {activeClinic.tagline || activeClinic.clinicType}
            </p>
          </div>
        </div>

        <div className="storefront-hero-actions">
          {activeClinic.lineOaUrl && (
            <button
              type="button"
              className="btn-line-oa-chip"
              onClick={() => setShowLineSheet(true)}
            >
              <MessageCircle size={14} strokeWidth={2} />
              <span>แชท LINE OA คลินิก</span>
            </button>
          )}
          <div className="storefront-pay-chips">
            {activeClinic.promptPayEnabled && (
              <span className="pay-chip-tag">PromptPay QR</span>
            )}
            {activeClinic.linePayEnabled && (
              <span className="pay-chip-tag pay-chip-line">LINE Pay</span>
            )}
          </div>
        </div>
      </section>

      <div className="catalog-sticky-top">
        <div className="catalog-search-wrap">
          <SearchBar
            value={search}
            onChange={setSearch}
            onClear={() => setSearch('')}
            placeholder="ค้นหารายการตรวจ เช่น ฮอร์โมน, BRCA, ภูมิแพ้"
            style={{
              '--background': '#f4f5f7',
              '--border-radius': '8px',
              '--height': '36px',
              '--padding-left': '10px',
            }}
          />
        </div>

        <div className="catalog-tabs-wrap">
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            stretch={false}
            style={{
              '--title-font-size': '13px',
              '--active-line-height': '2px',
              '--active-title-color': '#0f766e',
              '--active-line-color': '#0f766e',
              '--content-padding': '0px',
            }}
          >
            {categories.map((cat) => (
              <Tabs.Tab title={cat.title} key={cat.key} />
            ))}
          </Tabs>
        </div>
      </div>

      <div className="catalog-subbar">
        <span>ราคาหน้าร้านคลินิก (ต้นแบบ · อ้างอิง ATGenes)</span>
        <span className="tnum">
          {filteredItems.length} / {enabledItems.length} รายการ
        </span>
      </div>

      {filteredItems.length === 0 ? (
        <div className="empty-plain">
          <p>
            {enabledItems.length === 0
              ? 'คลินิกนี้ยังไม่ได้เปิดขายรายการตรวจ'
              : 'ไม่พบรายการตรวจที่ค้นหา'}
          </p>
          {enabledItems.length === 0 ? (
            <button type="button" className="btn-solid-primary" onClick={onOpenClinicAdmin}>
              ไปเปิดรายการตรวจที่หลังบ้านคลินิก
            </button>
          ) : (
            <button
              type="button"
              className="btn-text-action"
              onClick={() => {
                setSearch('');
                setActiveTab('ทั้งหมด');
              }}
            >
              แสดงทั้งหมด
            </button>
          )}
        </div>
      ) : (
        <div className="catalog-rows" role="list">
          {filteredItems.map((item) => {
            const qty = cartQuantities[item.code] || 0;
            const held = isPriceHeld(item.code);
            const showStarterTag =
              !held && activeTab !== RECOMMENDED_TAB && item.cpoStarterGroups.length > 0;
            const sellingPrice = held ? item.price : getClinicSellingPrice(activeClinic, item);
            const isCustomPrice = !held && hasCustomClinicPrice(activeClinic, item);

            return (
              <div key={item.code} className="catalog-row" role="listitem">
                <div
                  className="catalog-row-thumb-tap"
                  onClick={() => onSelectItem(item)}
                  aria-hidden="true"
                >
                  <ProductThumbnail
                    code={item.code}
                    nameTh={item.nameTh}
                    category={item.category}
                    variant="thumb"
                  />
                </div>

                <div className="catalog-row-info">
                  <div
                    className="catalog-row-tap"
                    onClick={() => onSelectItem(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectItem(item);
                      }
                    }}
                  >
                    <h3 className="catalog-row-title">{item.nameTh}</h3>
                    <div className="catalog-row-meta">
                      <span className="catalog-row-spec">{buildSecondaryMeta(item)}</span>
                      {held ? (
                        <span className="row-tag-hold" data-testid={`price-hold-badge-${item.code}`}>
                          {PRICE_HOLD_BADGE}
                        </span>
                      ) : (
                        showStarterTag && <span className="row-tag-rec">แนะนำ</span>
                      )}
                    </div>
                  </div>

                  <div className="catalog-row-bottom">
                    <div
                      className="catalog-row-price"
                      onClick={() => onSelectItem(item)}
                    >
                      <span className="price-now tnum">{formatBaht(sellingPrice)}</span>
                      {isCustomPrice ? (
                        <span className="price-clinic-tag">ราคาคลินิก</span>
                      ) : (
                        !held &&
                        item.normalPrice &&
                        item.normalPrice > sellingPrice && (
                          <span className="price-old tnum">
                            {item.normalPrice.toLocaleString('th-TH')}
                          </span>
                        )
                      )}
                    </div>

                    <div className="catalog-row-action">
                      {held ? (
                        <button
                          type="button"
                          className="btn-plus-sm btn-plus-disabled"
                          disabled
                          aria-label={`${item.nameTh} ${PRICE_HOLD_BADGE} ยังไม่เปิดให้สั่งซื้อ`}
                          title={PRICE_HOLD_BADGE}
                        >
                          <Plus size={16} strokeWidth={2} />
                        </button>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          className="btn-plus-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToCart(item, 1);
                          }}
                          aria-label={`เพิ่ม ${item.nameTh} ลงตะกร้า`}
                        >
                          <Plus size={16} strokeWidth={2} />
                        </button>
                      ) : (
                        <div className="qty-inline">
                          <button
                            type="button"
                            className="qty-inline-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToCart(item, -1);
                            }}
                            aria-label={`ลดจำนวน ${item.nameTh}`}
                          >
                            <Minus size={14} strokeWidth={2} />
                          </button>
                          <span className="qty-inline-val tnum">{qty}</span>
                          <button
                            type="button"
                            className="qty-inline-btn qty-inline-plus"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToCart(item, 1);
                            }}
                            aria-label={`เพิ่มจำนวน ${item.nameTh}`}
                          >
                            <Plus size={14} strokeWidth={2} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Safe Prototype LINE OA Preview Sheet (never connects to real LINE) */}
      {isCenteredModal ? (
        <CenterPopup
          visible={showLineSheet}
          onMaskClick={() => setShowLineSheet(false)}
          onClose={() => setShowLineSheet(false)}
          className="line-oa-center-popup"
          bodyClassName="detail-popup-body detail-popup-centered line-oa-centered"
        >
          <div className="line-oa-sheet">
            <div className="line-oa-sheet-head">
              <div className="line-oa-sheet-title-row">
                <MessageCircle size={18} color="#06c755" />
                <h3>ติดต่อ LINE OA คลินิก (โหมดต้นแบบ)</h3>
              </div>
              <button
                type="button"
                className="sheet-close"
                onClick={() => setShowLineSheet(false)}
                aria-label="ปิด"
              >
                <X size={18} />
              </button>
            </div>
            <div className="line-oa-sheet-body">
              <div className="kv-flat-box">
                <div className="kv-flat-row">
                  <span>คลินิก</span>
                  <strong>{activeClinic.name}</strong>
                </div>
                <div className="kv-flat-row">
                  <span>LINE OA ID</span>
                  <strong>{activeClinic.lineOaHandle || '-'}</strong>
                </div>
                <div className="kv-flat-row">
                  <span>ลิงก์แชท</span>
                  <span className="line-oa-url-val">{activeClinic.lineOaUrl}</span>
                </div>
              </div>

              <div className="pdpa-strip">
                โหมดต้นแบบในเครื่อง — ปุ่มนี้แสดงตัวอย่างการเชื่อมลิงก์ LINE OA คลินิกเท่านั้น ยังไม่เปิดหรือเชื่อมต่อบัญชี LINE จริง
              </div>

              <div className="line-oa-sheet-actions">
                <button type="button" className="btn-outline-full" onClick={handleCopyLineOa}>
                  {copiedLineUrl ? <Check size={15} /> : <Copy size={15} />}
                  {copiedLineUrl ? 'คัดลอกลิงก์สมมติแล้ว' : 'คัดลอกลิงก์ LINE OA (สมมติ)'}
                </button>
                <button
                  type="button"
                  className="btn-solid-primary btn-full"
                  onClick={() => setShowLineSheet(false)}
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </CenterPopup>
      ) : (
        <Popup
          visible={showLineSheet}
          onMaskClick={() => setShowLineSheet(false)}
          onClose={() => setShowLineSheet(false)}
          position="bottom"
          bodyClassName="detail-popup-body"
        >
          <div className="line-oa-sheet">
            <div className="sheet-handle-bar">
              <span className="sheet-handle" />
            </div>
            <div className="line-oa-sheet-head">
              <div className="line-oa-sheet-title-row">
                <MessageCircle size={18} color="#06c755" />
                <h3>ติดต่อ LINE OA คลินิก (โหมดต้นแบบ)</h3>
              </div>
              <button
                type="button"
                className="sheet-close"
                onClick={() => setShowLineSheet(false)}
                aria-label="ปิด"
              >
                <X size={18} />
              </button>
            </div>
            <div className="line-oa-sheet-body">
              <div className="kv-flat-box">
                <div className="kv-flat-row">
                  <span>คลินิก</span>
                  <strong>{activeClinic.name}</strong>
                </div>
                <div className="kv-flat-row">
                  <span>LINE OA ID</span>
                  <strong>{activeClinic.lineOaHandle || '-'}</strong>
                </div>
                <div className="kv-flat-row">
                  <span>ลิงก์แชท</span>
                  <span className="line-oa-url-val">{activeClinic.lineOaUrl}</span>
                </div>
              </div>

              <div className="pdpa-strip">
                โหมดต้นแบบในเครื่อง — ปุ่มนี้แสดงตัวอย่างการเชื่อมลิงก์ LINE OA คลินิกเท่านั้น ยังไม่เปิดหรือเชื่อมต่อบัญชี LINE จริง
              </div>

              <div className="line-oa-sheet-actions">
                <button type="button" className="btn-outline-full" onClick={handleCopyLineOa}>
                  {copiedLineUrl ? <Check size={15} /> : <Copy size={15} />}
                  {copiedLineUrl ? 'คัดลอกลิงก์สมมติแล้ว' : 'คัดลอกลิงก์ LINE OA (สมมติ)'}
                </button>
                <button
                  type="button"
                  className="btn-solid-primary btn-full"
                  onClick={() => setShowLineSheet(false)}
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </Popup>
      )}
    </div>
  );
}
