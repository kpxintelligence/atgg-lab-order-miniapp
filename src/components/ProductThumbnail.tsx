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
    bg: 'linear-gradient(135deg, #fce7f3 0%, #fbcfe8 100%)',
    accent: '#9d174d',
    shortLabel: 'ฮอร์โมน',
    Icon: Activity,
  },
  ตรวจสุขภาพทั่วไป: {
    bg: 'linear-gradient(135deg, #ccfbf1 0%, #99f6e4 100%)',
    accent: '#115e59',
    shortLabel: 'สุขภาพทั่วไป',
    Icon: HeartPulse,
  },
  สารบ่งชี้มะเร็ง: {
    bg: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)',
    accent: '#991b1b',
    shortLabel: 'บ่งชี้มะเร็ง',
    Icon: ShieldPlus,
  },
  วิตามินและแร่ธาตุ: {
    bg: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
    accent: '#92400e',
    shortLabel: 'วิตามิน-แร่ธาตุ',
    Icon: Pill,
  },
  ชะลอวัยและเวลเนส: {
    bg: 'linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%)',
    accent: '#5b21b6',
    shortLabel: 'ชะลอวัย',
    Icon: Sparkles,
  },
  ยีนและพันธุกรรม: {
    bg: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
    accent: '#1e40af',
    shortLabel: 'พันธุกรรม',
    Icon: Dna,
  },
  ภูมิแพ้: {
    bg: 'linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%)',
    accent: '#075985',
    shortLabel: 'ภูมิแพ้',
    Icon: Wind,
  },
  โรคติดเชื้อและโรคติดต่อทางเพศสัมพันธ์: {
    bg: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)',
    accent: '#9a3412',
    shortLabel: 'โรคติดเชื้อ/STD',
    Icon: ShieldAlert,
  },
  'โควิด-19': {
    bg: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)',
    accent: '#334155',
    shortLabel: 'โควิด-19',
    Icon: FlaskConical,
  },
};

const DEFAULT_VISUAL: CategoryVisual = {
  bg: 'linear-gradient(135deg, #e6f6f4 0%, #ccebe7 100%)',
  accent: '#0f766e',
  shortLabel: 'ชุดตรวจแล็บ',
  Icon: FlaskConical,
};

interface ProductThumbnailProps {
  code: string;
  nameTh: string;
  category: string;
  variant: 'thumb' | 'hero';
}

export function ProductThumbnail({ code, nameTh, category, variant }: ProductThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const src = getProductImagePath(code);
  const visual = CATEGORY_VISUALS[category] ?? DEFAULT_VISUAL;
  const Icon = visual.Icon;

  if (src && !failed) {
    if (variant === 'thumb') {
      return (
        <div className="product-thumb-wrap">
          <img
            src={src}
            alt={nameTh}
            className="product-thumb-img"
            loading="lazy"
            onError={() => setFailed(true)}
          />
        </div>
      );
    }

    return (
      <figure className="product-hero-figure">
        <div className="product-hero-wrap">
          <img
            src={src}
            alt={nameTh}
            className="product-hero-img"
            onError={() => setFailed(true)}
          />
        </div>
        <figcaption className="product-hero-caption">
          รูปประกอบจาก ATGenes ราคาบนรูปเป็นราคาขายปลีก
        </figcaption>
      </figure>
    );
  }

  if (variant === 'thumb') {
    return (
      <div
        className="product-thumb-wrap product-placeholder-thumb"
        style={{ background: visual.bg, color: visual.accent }}
        aria-label={`ภาพแทนหมวด ${category}`}
      >
        <Icon size={24} strokeWidth={2} />
        <span>{visual.shortLabel}</span>
      </div>
    );
  }

  return (
    <figure className="product-hero-figure">
      <div
        className="product-hero-wrap product-placeholder-hero"
        style={{ background: visual.bg, color: visual.accent }}
        aria-label={`ภาพแทนหมวด ${category}`}
      >
        <Icon size={44} strokeWidth={1.8} />
        <div className="placeholder-hero-title">{category}</div>
        <div className="placeholder-hero-code">{code}</div>
      </div>
      <figcaption className="product-hero-caption">
        ยังไม่มีรูปสินค้าจาก ATGenes — แสดงภาพแทนตามหมวดรายการตรวจ
      </figcaption>
    </figure>
  );
}
