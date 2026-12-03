import { useEffect, useState } from 'react';
import { CenterPopup, List, Popup, Stepper } from 'antd-mobile';
import { X } from 'lucide-react';
import type { CatalogItem, ClinicStorefront } from '../types';
import { formatBaht } from '../lib/format';
import { isPriceHeld, PRICE_HOLD_BADGE, PRICE_HOLD_NOTICE } from '../lib/priceHold';
import { getClinicSellingPrice, hasCustomClinicPrice } from '../lib/pricing';
import { useMediaQuery } from '../lib/useMediaQuery';
import { ProductThumbnail } from './ProductThumbnail';

interface ItemDetailModalProps {
  item: CatalogItem | null;
  activeClinic: ClinicStorefront;
  currentCartQty: number;
  onClose: () => void;
  onAdd: (item: CatalogItem, qty: number) => void;
}

export function ItemDetailModal({
  item,
  activeClinic,
  currentCartQty,
  onClose,
  onAdd,
}: ItemDetailModalProps) {
  const [qty, setQty] = useState(1);
  const isCenteredModal = useMediaQuery('(min-width: 640px)');

  useEffect(() => {
    setQty(1);
  }, [item?.code]);

  const held = item ? isPriceHeld(item.code) : false;
  const sellingPrice = item ? (held ? item.price : getClinicSellingPrice(activeClinic, item)) : 0;
  const isCustomPrice = item ? !held && hasCustomClinicPrice(activeClinic, item) : false;

  const modalContent = item ? (
    <div className="sheet-shell">
      <div className="sheet-handle-bar">
        <span className="sheet-handle" />
      </div>

      <div className="sheet-head">
        <div className="sheet-head-text">
          <div className="sheet-code-row">
            <span>รหัส {item.code}</span>
            <span>·</span>
            <span>{item.category}</span>
            {item.labMenuCode && (
              <>
                <span>·</span>
                <span>แล็บ {item.labMenuCode}</span>
              </>
            )}
          </div>
          <h2 className="sheet-title">{item.nameTh}</h2>
          {item.nameEn && <p className="sheet-en">{item.nameEn}</p>}
        </div>
        <button type="button" className="sheet-close" onClick={onClose} aria-label="ปิด">
          <X size={18} strokeWidth={1.75} />
        </button>
      </div>

      <div className="sheet-body">
        <div className="detail-modal-grid">
          <div className="detail-modal-media">
            <ProductThumbnail
              code={item.code}
              nameTh={item.nameTh}
              category={item.category}
              variant="hero"
            />

            <div className="sheet-price-strip">
              <div className="sheet-price-row">
                <span className="sheet-price-main tnum">{formatBaht(sellingPrice)}</span>
                {held ? (
                  <span className="row-tag-hold">{PRICE_HOLD_BADGE}</span>
                ) : isCustomPrice ? (
                  <span className="price-clinic-tag">ราคาขายคลินิก</span>
                ) : (
                  !held &&
                  item.normalPrice &&
                  item.normalPrice > sellingPrice && (
                    <span className="price-old tnum">{formatBaht(item.normalPrice)}</span>
                  )
                )}
              </div>
              <div className="sheet-price-note tnum">
                {held
                  ? PRICE_HOLD_NOTICE
                  : isCustomPrice
                    ? `ราคาขายหน้าร้านของ ${activeClinic.name} · ราคาอ้างอิง ATGG ${formatBaht(item.price)} (${item.priceSource})`
                    : `ราคาขายปลีกอ้างอิง (${item.priceSource}) ยังไม่ใช่ราคาส่งสำหรับคลินิก`}
              </div>
            </div>
          </div>

          <div className="detail-modal-info">
            <div className="sheet-spec-list">
              <List
                style={{
                  '--font-size': '13px',
                  '--border-top': '1px solid #eceef0',
                  '--border-bottom': '1px solid #eceef0',
                  '--border-inner': '1px solid #eceef0',
                  '--padding-left': '0px',
                  '--padding-right': '0px',
                }}
              >
                <List.Item extra={item.specimen || 'รอ ATGenes ยืนยัน'}>สิ่งส่งตรวจ</List.Item>
                <List.Item extra={item.turnaroundTime || 'รอ ATGenes ยืนยัน'}>
                  ระยะเวลารายงานผล
                </List.Item>
                <List.Item extra={`${item.type || '-'} · ${item.priceUnit || 'ราคาเดียว'}`}>
                  รูปแบบรายการ
                </List.Item>
                {item.cpoStarterGroups.length > 0 && (
                  <List.Item extra={item.cpoStarterGroups.join(', ')}>ชุดแนะนำคลินิก</List.Item>
                )}
              </List>
            </div>

            <div className="sheet-block">
              <div className="sheet-block-label">
                รายการตรวจที่รวม{item.testCount ? ` (${item.testCount} รายการ)` : ''}
              </div>
              <p className="sheet-block-text">
                {item.includedTests || 'ไม่ระบุรายการย่อยในไฟล์ราคา'}
              </p>
            </div>

            {item.notes && (
              <div className="sheet-block">
                <div className="sheet-block-label">หมายเหตุจากไฟล์ราคา</div>
                <p className="sheet-block-text">{item.notes}</p>
              </div>
            )}

            {item.cpoExclusionNote && (
              <div className="sheet-block">
                <div className="sheet-block-label">หมายเหตุแผนผลิตภัณฑ์</div>
                <p className="sheet-block-text">{item.cpoExclusionNote}</p>
              </div>
            )}

            <div className="sheet-footnote">
              ผู้ขายชุดตรวจ: ATGG · ห้องปฏิบัติการ: ATGenes · อ้างอิงราคา ณ 28 พ.ย. 2569
            </div>
          </div>
        </div>
      </div>

      <div className="sheet-footer-wrap">
        {held ? (
          <div className="sheet-footer">
            <button
              type="button"
              className="btn-solid-primary btn-hold-disabled flex-1"
              disabled
            >
              {PRICE_HOLD_BADGE} · ยังไม่เปิดให้สั่งซื้อ
            </button>
          </div>
        ) : (
          <>
            {currentCartQty > 0 && (
              <div className="sheet-cart-note tnum">มีรายการนี้ในตะกร้าแล้ว {currentCartQty} ชุด</div>
            )}
            <div className="sheet-footer">
              <Stepper
                min={1}
                max={200}
                value={qty}
                onChange={(val) => setQty(val)}
                style={{
                  '--border': '1px solid #dfe2e6',
                  '--border-radius': '8px',
                  '--height': '42px',
                  '--input-width': '38px',
                  '--button-width': '34px',
                  '--button-background-color': '#ffffff',
                  '--input-background-color': '#ffffff',
                }}
              />
              <button
                type="button"
                className="btn-solid-primary flex-1 tnum"
                onClick={() => {
                  onAdd(item, qty);
                  onClose();
                }}
              >
                เพิ่มลงตะกร้า · {formatBaht(sellingPrice * qty)}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  ) : null;

  if (isCenteredModal) {
    return (
      <CenterPopup
        visible={Boolean(item)}
        onMaskClick={onClose}
        onClose={onClose}
        className="detail-center-popup"
        bodyClassName="detail-popup-body detail-popup-centered"
      >
        {modalContent}
      </CenterPopup>
    );
  }

  return (
    <Popup
      visible={Boolean(item)}
      onMaskClick={onClose}
      onClose={onClose}
      position="bottom"
      bodyClassName="detail-popup-body"
    >
      {modalContent}
    </Popup>
  );
}
