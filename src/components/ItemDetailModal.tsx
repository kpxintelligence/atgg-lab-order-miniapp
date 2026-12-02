import { useState } from 'react';
import { X, Plus, Minus, TestTube2, Clock, FileText, Tag, AlertCircle } from 'lucide-react';
import type { CatalogItem } from '../types';
import { formatBaht } from '../lib/format';
import { ProductThumbnail } from './ProductThumbnail';

interface ItemDetailModalProps {
  item: CatalogItem;
  currentCartQty: number;
  onClose: () => void;
  onAdd: (item: CatalogItem, qty: number) => void;
}

export function ItemDetailModal({ item, currentCartQty, onClose, onAdd }: ItemDetailModalProps) {
  const [qty, setQty] = useState(1);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="card-badges">
              <span className="badge-code">{item.code}</span>
              <span className="badge-cat">{item.category}</span>
              {item.labMenuCode && (
                <span className="badge-muted">รหัสแล็บอ้างอิง: {item.labMenuCode}</span>
              )}
            </div>
            <h2 className="modal-title">{item.nameTh}</h2>
            {item.nameEn && <p className="card-subtitle">{item.nameEn}</p>}
          </div>
          <button type="button" className="icon-close" onClick={onClose} aria-label="ปิดหน้าต่าง">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <ProductThumbnail
            code={item.code}
            nameTh={item.nameTh}
            category={item.category}
            variant="hero"
          />

          <div className="detail-price-box">
            <div>
              <div className="detail-price-label">
                ราคาอ้างอิงขายปลีก ({item.priceSource})
              </div>
              <div className="detail-price-row">
                <span className="detail-price-main">{formatBaht(item.price)}</span>
                {item.normalPrice && item.normalPrice > item.price && (
                  <span className="price-strike">{formatBaht(item.normalPrice)}</span>
                )}
              </div>
              <div className="detail-price-unit">
                ลักษณะราคา: {item.priceUnit || 'ราคาเดียว'} · ประเภท: {item.type || '-'}
              </div>
            </div>
            <div className="detail-price-note">
              ยังไม่ใช่ราคาส่งสำหรับคลินิก (รอ ATGenes ยืนยันราคาส่ง)
            </div>
          </div>

          {item.cpoStarterGroups.length > 0 && (
            <div className="detail-highlight">
              <Tag size={15} />
              <span>
                <strong>ชุดแนะนำตามแผน CPO:</strong> {item.cpoStarterGroups.join(' · ')}
              </span>
            </div>
          )}

          {item.cpoExclusionNote && (
            <div className="notice-banner notice-warn">
              <AlertCircle size={16} className="notice-icon" />
              <span>{item.cpoExclusionNote} (แสดงไว้ครบตามไฟล์ราคา ATGenes)</span>
            </div>
          )}

          <div className="detail-grid">
            <div className="detail-item">
              <div className="detail-item-label">
                <TestTube2 size={15} /> สิ่งส่งตรวจ
              </div>
              <div className="detail-item-val">
                {item.specimen || 'รอ ATGenes ยืนยันชนิดสิ่งส่งตรวจ'}
              </div>
            </div>
            <div className="detail-item">
              <div className="detail-item-label">
                <Clock size={15} /> ระยะเวลารายงานผล
              </div>
              <div className="detail-item-val">
                {item.turnaroundTime || 'รอ ATGenes ยืนยันระยะเวลาออกผล'}
              </div>
            </div>
          </div>

          <div className="detail-section">
            <h4>
              <FileText size={15} /> รายการตรวจที่รวม{' '}
              {item.testCount ? `(${item.testCount} รายการ)` : ''}
            </h4>
            <p className="detail-text">{item.includedTests || 'ไม่ระบุรายการย่อยในไฟล์ราคา'}</p>
          </div>

          {item.notes && (
            <div className="detail-section">
              <h4>หมายเหตุจากไฟล์ราคา ATGenes</h4>
              <p className="detail-text">{item.notes}</p>
            </div>
          )}

          <div className="detail-footnote">
            ผู้ขาย: ATGG · ห้องปฏิบัติการผู้ตรวจ: ATGenes (ISO 15189) · ข้อมูลราคา ณ 28 พ.ย. 2569
            {item.announcedDate ? ` (ประกาศล่าสุด ${item.announcedDate})` : ''}
          </div>
        </div>

        <div className="modal-footer">
          <div className="stepper stepper-lg">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label="ลดจำนวน"
            >
              <Minus size={16} />
            </button>
            <span className="stepper-val">{qty} ชุด</span>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => setQty((q) => Math.min(200, q + 1))}
              aria-label="เพิ่มจำนวน"
            >
              <Plus size={16} />
            </button>
          </div>

          <button
            type="button"
            className="btn-primary flex-1"
            onClick={() => {
              onAdd(item, qty);
              onClose();
            }}
          >
            เพิ่มลงตะกร้า · {formatBaht(item.price * qty)}
          </button>
        </div>
        {currentCartQty > 0 && (
          <div className="modal-cart-hint">มีรายการนี้ในตะกร้าแล้ว {currentCartQty} ชุด</div>
        )}
      </div>
    </div>
  );
}
