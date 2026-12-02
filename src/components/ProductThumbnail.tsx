import { useState } from 'react';
import {
  Activity,
  Dna,
  FlaskConical,
  HeartPulse,
  Pill,
  ShieldAlert,
  ShieldPlus,
  Sparkles,
  Wind,
} from 'lucide-react';
import { getProductImagePath } from '../lib/productImages';

interface CategoryVisual {
  bg: string;
  accent: string;
  shortLabel: string;
  Icon: typeof FlaskConical;
}

const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  ฮอร์โมน: {
    bg: '#f7f3f5',
    accent: '#6b4c5a',
    shortLabel: 'ฮอร์โมน',
    Icon: Activity,
  },
  ตรวจสุขภาพทั่วไป: {
    bg: '#f2f6f5',
    accent: '#355c57',
    shortLabel: 'สุขภาพ',
    Icon: HeartPulse,
  },
  สารบ่งชี้มะเร็ง: {
    bg: '#f8f3f3',
    accent: '#7a4444',
    shortLabel: 'มะเร็ง',
    Icon: ShieldPlus,
  },
  วิตามินและแร่ธาตุ: {
    bg: '#f8f6f0',
    accent: '#745e36',
    shortLabel: 'วิตามิน',
    Icon: Pill,
  },
  ชะลอวัยและเวลเนส: {
    bg: '#f5f4f8',
    accent: '#564c73',
    shortLabel: 'ชะลอวัย',
    Icon: Sparkles,
  },
  ยีนและพันธุกรรม: {
    bg: '#f2f5f8',
    accent: '#395575',
    shortLabel: 'ยีน',
    Icon: Dna,
  },
  ภูมิแพ้: {
    bg: '#f2f6f8',
    accent: '#3b5d6b',
    shortLabel: 'ภูมิแพ้',
    Icon: Wind,
  },
  โรคติดเชื้อและโรคติดต่อทางเพศสัมพันธ์: {
    bg: '#f8f4f1',
    accent: '#754f3a',
    shortLabel: 'ติดเชื้อ',
    Icon: ShieldAlert,
  },
  'โควิด-19': {
    bg: '#f4f5f6',
    accent: '#4f565e',
    shortLabel: 'โควิด',
    Icon: FlaskConical,
  },
};

const DEFAULT_VISUAL: CategoryVisual = {
  bg: '#f4f5f6',
  accent: '#4f565e',
  shortLabel: 'แล็บ',
  Icon: FlaskConical,
};

interface ProductThumbnailProps {
  code: string;
  nameTh: string;
  category: string;
  variant: 'thumb' | 'mini' | 'hero';
}

export function ProductThumbnail({ code, nameTh, category, variant }: ProductThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const src = getProductImagePath(code);
  const visual = CATEGORY_VISUALS[category] ?? DEFAULT_VISUAL;
  const Icon = visual.Icon;

  if (src && !failed) {
    if (variant === 'thumb' || variant === 'mini') {
      return (
        <div className={variant === 'mini' ? 'prod-mini-wrap' : 'prod-thumb-wrap'}>
          <img
            src={src}
            alt={nameTh}
            className="prod-thumb-img"
            loading="lazy"
            onError={() => setFailed(true)}
          />
        </div>
      );
    }

    return (
      <figure className="prod-hero-figure">
        <div className="prod-hero-wrap">
          <img
            src={src}
            alt={nameTh}
            className="prod-hero-img"
            onError={() => setFailed(true)}
          />
        </div>
        <figcaption className="prod-hero-caption">
          รูปประกอบจาก ATGenes ราคาบนรูปเป็นราคาขายปลีก
        </figcaption>
      </figure>
    );
  }

  if (variant === 'thumb' || variant === 'mini') {
    return (
      <div
        className={`${variant === 'mini' ? 'prod-mini-wrap' : 'prod-thumb-wrap'} prod-placeholder-thumb`}
        style={{ backgroundColor: visual.bg, color: visual.accent }}
        aria-label={`ภาพแทนหมวด ${category}`}
      >
        <Icon size={variant === 'mini' ? 18 : 20} strokeWidth={1.75} />
        {variant === 'thumb' && <span>{visual.shortLabel}</span>}
      </div>
    );
  }

  return (
    <figure className="prod-hero-figure">
      <div
        className="prod-hero-wrap prod-placeholder-hero"
        style={{ backgroundColor: visual.bg, color: visual.accent }}
        aria-label={`ภาพแทนหมวด ${category}`}
      >
        <Icon size={36} strokeWidth={1.75} />
        <div className="placeholder-hero-title">{category}</div>
        <div className="placeholder-hero-code">{code}</div>
      </div>
      <figcaption className="prod-hero-caption">
        ยังไม่มีรูปสินค้าจาก ATGenes — แสดงภาพแทนตามหมวดรายการตรวจ
      </figcaption>
    </figure>
  );
}
