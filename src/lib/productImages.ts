import rawProductImages from '../data/productImages.json';

export interface ProductImageEntry {
  image: string | null;
  source?: string;
  sourceUrl?: string;
  width?: number;
  height?: number;
  note?: string;
}

interface ProductImagesManifest {
  collectedOn: string;
  note: string;
  items: Record<string, ProductImageEntry>;
}

const manifest = rawProductImages as ProductImagesManifest;

export function getProductImageEntry(code: string): ProductImageEntry | null {
  return manifest.items[code] ?? null;
}

export function getProductImagePath(code: string): string | null {
  return manifest.items[code]?.image ?? null;
}
