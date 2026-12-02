export interface CatalogItem {
  code: string;
  nameTh: string;
  nameEn: string | null;
  price: number;
  normalPrice: number | null;
  webPrice: number | null;
  lineShopPrice: number | null;
  priceSource: string;
  status: string;
  category: string;
  type: string | null;
  priceUnit: string | null;
  includedTests: string | null;
  testCount: number | null;
  specimen: string | null;
  turnaroundTime: string | null;
  labMenuCode: string | null;
  notes: string | null;
  announcedDate: string | null;
  cpoStarterGroups: string[];
  cpoExclusionNote: string | null;
}

export interface CatalogDataset {
  sourceFile: string;
  extractedAsOf: string;
  priceDisclaimer: string;
  totalActiveItems: number;
  excludedByStatus: Record<string, number>;
  items: CatalogItem[];
}

export type OrderStatus =
  | 'pending_review'
  | 'confirmed'
  | 'shipping_kit'
  | 'kit_delivered'
  | 'lab_processing'
  | 'result_sent_to_doctor'
  | 'cancelled';

export interface OrderItem {
  code: string;
  nameTh: string;
  category: string;
  specimen: string | null;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface StatusLogEntry {
  status: OrderStatus;
  updatedAt: string;
  updatedBy: string;
  note: string;
}

export interface LabOrder {
  id: string;
  clinicId: string;
  clinicName: string;
  clinicType: string;
  staffName: string;
  lineUserId: string;
  contactPhone: string;
  deliveryAddress: string;
  note: string;
  items: OrderItem[];
  totalKits: number;
  referenceTotal: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusLogEntry[];
}

export interface MockClinicProfile {
  clinicId: string;
  clinicName: string;
  clinicType: string;
  staffName: string;
  staffRole: string;
  lineUserId: string;
  contactPhone: string;
  deliveryAddress: string;
}

export interface CartEntry {
  item: CatalogItem;
  quantity: number;
}

export interface LiffSession {
  mode: 'mock' | 'liff';
  isInClient: boolean;
  isLoggedIn: boolean;
  os: 'ios' | 'android' | 'web';
  liffId: string | null;
  userId: string;
  displayName: string;
  statusMessage?: string;
  error?: string;
}
