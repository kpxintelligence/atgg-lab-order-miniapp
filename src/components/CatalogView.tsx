import { useMemo, useState } from 'react';
import { Search, Plus, Minus, FlaskConical, Info, Sparkles, X } from 'lucide-react';
import type { CatalogDataset, CatalogItem } from '../types';
import { formatBaht } from '../lib/format';
import { ProductThumbnail } from './ProductThumbnail';

interface CatalogViewProps {
  dataset: CatalogDataset;
  cartQuantities: Record<string, number>;
  onAddToCart: (item: CatalogItem, delta: number) => void;
  onSelectItem: (item: CatalogItem) => void;
}

export function CatalogView({
  dataset,
  cartQuantities,
  onAddToCart,
  onSelectItem,
}: CatalogViewProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ทั้งหมด');
  const [onlyCpoStarter, setOnlyCpoStarter] = useState(false);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(dataset.items.map((item) => item.category)));
    return ['ทั้งหมด', ...unique];
  }, [dataset.items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.items.filter((item) => {
      if (onlyCpoStarter && item.cpoStarterGroups.length === 0) return false;
      if (selectedCategory !== 'ทั้งหมด' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.nameTh.toLowerCase().includes(q) ||
        (item.nameEn && item.nameEn.toLowerCase().includes(q)) ||
        item.code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.includedTests && item.includedTests.toLowerCase().includes(q))
      );
    });
  }, [dataset.items, search, selectedCategory, onlyCpoStarter]);

  const cpoCount = useMemo(
    () => dataset.items.filter((item) => item.cpoStarterGroups.length > 0).length,
    [dataset.items]
  );

  return (
    <div className="view-stack">
      <div className="notice-banner notice-info">
        <Info size={16} className="notice-icon" />
        <div>
          <strong>ราคาขายปลีกอ้างอิงจาก ATGenes</strong> ({dataset.extractedAsOf}) — ยังไม่ใช่ราคาส่งสำหรับคลินิก
          และยังไม่มีการชำระเงินจริงในต้นแบบนี้
        </div>
      </div>

      <div className="search-box">
        <Search size={18} className="search-icon" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาชื่อรายการตรวจ รหัส หรือรายการย่อย (เช่น ฮอร์โมน, BRCA)"
          aria-label="ค้นหารายการตรวจ"
        />
        {search && (
          <button
            type="button"
            className="icon-clear"
            onClick={() => setSearch('')}
            aria-label="ล้างคำค้นหา"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="filter-row">
        <button
          type="button"
          className={`toggle-pill ${onlyCpoStarter ? 'active-starter' : ''}`}
          onClick={() => setOnlyCpoStarter((v) => !v)}
        >
          <Sparkles size={14} />
          ชุดแนะนำคลินิก ({cpoCount})
        </button>
        <span className="result-count">พบ {filteredItems.length} รายการ</span>
      </div>

      <div className="category-scroll" role="tablist" aria-label="หมวดชุดตรวจ">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            role="tab"
            aria-selected={selectedCategory === cat}
            className={`cat-chip ${selectedCategory === cat ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {filteredItems.length === 0 ? (
        <div className="empty-card">
          <FlaskConical size={32} />
          <p>ไม่พบรายการตรวจที่ตรงกับเงื่อนไข</p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setSearch('');
              setSelectedCategory('ทั้งหมด');
              setOnlyCpoStarter(false);
            }}
          >
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      ) : (
        <div className="catalog-list">
          {filteredItems.map((item) => {
            const qty = cartQuantities[item.code] || 0;
            return (
              <article key={item.code} className="catalog-card">
                <div
                  className="catalog-card-body"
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
                  <div className="catalog-card-row">
                    <ProductThumbnail
                      code={item.code}
                      nameTh={item.nameTh}
                      category={item.category}
                      variant="thumb"
                    />
                    <div className="catalog-card-content">
                      <div className="card-badges">
                        <span className="badge-code">{item.code}</span>
                        <span className="badge-cat">{item.category}</span>
                        {item.cpoStarterGroups.length > 0 && (
                          <span className="badge-starter">แนะนำคลินิก</span>
                        )}
                        {item.cpoExclusionNote && (
                          <span className="badge-muted">นอกชุดเริ่มต้น</span>
                        )}
                      </div>

                      <h3 className="card-title">{item.nameTh}</h3>
                      {item.nameEn && <p className="card-subtitle">{item.nameEn}</p>}

                      <div className="card-meta">
                        {item.type && <span>{item.type}</span>}
                        {item.testCount && <span>• {item.testCount} รายการ</span>}
                        {item.specimen && <span>• {item.specimen}</span>}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="catalog-card-footer">
                  <div className="price-block" onClick={() => onSelectItem(item)}>
                    <div className="price-main">{formatBaht(item.price)}</div>
                    <div className="price-sub">
                      {item.normalPrice && item.normalPrice > item.price ? (
                        <span className="price-strike">{formatBaht(item.normalPrice)}</span>
                      ) : null}
                      <span>{item.priceUnit || 'ราคาอ้างอิง'}</span>
                    </div>
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      className="btn-add"
                      onClick={() => onAddToCart(item, 1)}
                    >
                      <Plus size={16} />
                      ใส่ตะกร้า
                    </button>
                  ) : (
                    <div className="stepper">
                      <button
                        type="button"
                        className="stepper-btn"
                        onClick={() => onAddToCart(item, -1)}
                        aria-label="ลดจำนวน"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="stepper-val">{qty}</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        onClick={() => onAddToCart(item, 1)}
                        aria-label="เพิ่มจำนวน"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
