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

export type PaymentMethodMock = 'promptpay_mock' | 'linepay_mock' | 'b2b_invoice_mock';
export type LinePayMode = 'direct_kyc' | 'gateway_omise' | 'gateway_2c2p';

export interface ClinicPricingOverride {
  enabled: boolean;
  clinicPrice: number | null;
}

export interface ClinicStorefront {
  slug: string;
  clinicId: string;
  name: string;
  clinicType: string;
  tagline: string;
  staffName: string;
  staffRole: string;
  lineUserId: string;
  contactPhone: string;
  deliveryAddress: string;
  logoUrl: string | null;
  coverUrl: string | null;
  lineOaUrl: string;
  lineOaHandle: string;
  lineMessagingWebhookReady: boolean;
  promptPayEnabled: boolean;
  promptPayId: string;
  promptPayAccountName: string;
  linePayEnabled: boolean;
  linePayMode: LinePayMode;
  linePayMerchantLabel: string;
  pricingOverrides: Record<string, ClinicPricingOverride>;
  updatedAt: string;
}

export interface OrderItem {
  code: string;
  nameTh: string;
  category: string;
  specimen: string | null;
  unitPrice: number;
  subtotal: number;
  clinicUnitPrice?: number;
  clinicSubtotal?: number;
  quantity: number;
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
  clinicSlug?: string;
  clinicName: string;
  clinicType: string;
  staffName: string;
  lineUserId: string;
  contactPhone: string;
  deliveryAddress: string;
  note: string;
  paymentMethod?: PaymentMethodMock;
  slipSimulated?: boolean;
  items: OrderItem[];
  totalKits: number;
  referenceTotal: number;
  clinicTotal?: number;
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

export type LineFlexEventType = 'order_created' | 'order_status_updated';

export interface LineEnvStatus {
  envKey: string;
  secretEnvName: string;
  tokenEnvName: string;
  targetEnvName: string;
  hasSecret: boolean;
  hasToken: boolean;
  hasTargetId: boolean;
  liveSendEnabled: boolean;
}

export interface LineFlexPreviewResponse {
  clinicSlug: string;
  eventType: LineFlexEventType;
  orderId: string;
  orderStatus: OrderStatus | string;
  targetPreview: string;
  altText: string;
  fallbackText: string;
  flexMessage: Record<string, unknown>;
  envStatus: LineEnvStatus;
}

export interface LineDispatchLogEntry {
  id: string;
  createdAt: string;
  direction: 'outbound' | 'inbound';
  mode: 'mock' | 'live' | 'verified';
  deliveryStatus: string;
  eventType: string;
  clinicSlug: string;
  clinicName: string;
  orderId: string | null;
  orderStatus: string | null;
  targetPreview: string;
  summary: string;
  triggerSource?: string;
}
