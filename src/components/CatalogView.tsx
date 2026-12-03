import { useMemo, useState } from 'react';
import { SearchBar, Tabs } from 'antd-mobile';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import type { CatalogDataset, CatalogItem, MockClinicProfile } from '../types';
import { formatBaht } from '../lib/format';
import { isPriceHeld, PRICE_HOLD_BADGE } from '../lib/priceHold';
import { ProductThumbnail } from './ProductThumbnail';

interface CatalogViewProps {
  dataset: CatalogDataset;
  activeClinic: MockClinicProfile;
  cartQuantities: Record<string, number>;
  onAddToCart: (item: CatalogItem, delta: number) => void;
  onSelectItem: (item: CatalogItem) => void;
  onOpenClinicProfile: () => void;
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
}: CatalogViewProps) {
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<string>('ทั้งหมด');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(dataset.items.map((item) => item.category)));
    return [
      { key: 'ทั้งหมด', title: 'ทั้งหมด' },
      { key: RECOMMENDED_TAB, title: 'แนะนำคลินิก' },
      ...unique.map((cat) => ({ key: cat, title: shortCategoryTabLabel(cat) })),
    ];
  }, [dataset.items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.items.filter((item) => {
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
  }, [dataset.items, search, activeTab]);

  return (
    <div className="catalog-screen">
      <div className="catalog-sticky-top">
        <div className="clinic-topbar">
          <button
            type="button"
            className="clinic-select-btn"
            onClick={onOpenClinicProfile}
            aria-label="เปลี่ยนคลินิกที่สั่งซื้อ"
          >
            <span className="clinic-select-name">{activeClinic.clinicName}</span>
            <ChevronDown size={15} strokeWidth={1.75} className="clinic-select-chevron" />
          </button>
          <span className="topbar-lab-label">ATGG · ATGenes</span>
        </div>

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
        <span>ราคาขายปลีกอ้างอิง ยังไม่ใช่ราคาส่ง</span>
        <span className="tnum">{filteredItems.length} รายการ</span>
      </div>

      {filteredItems.length === 0 ? (
        <div className="empty-plain">
          <p>ไม่พบรายการตรวจที่ค้นหา</p>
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
        </div>
      ) : (
        <div className="catalog-rows" role="list">
          {filteredItems.map((item) => {
            const qty = cartQuantities[item.code] || 0;
            const held = isPriceHeld(item.code);
            const showStarterTag =
              !held && activeTab !== RECOMMENDED_TAB && item.cpoStarterGroups.length > 0;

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
                      <span className="price-now tnum">{formatBaht(item.price)}</span>
                      {item.normalPrice && item.normalPrice > item.price && (
                        <span className="price-old tnum">
                          {item.normalPrice.toLocaleString('th-TH')}
                        </span>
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
    </div>
  );
}
