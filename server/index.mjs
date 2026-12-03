import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  confirmReferralDraft,
  createReferralDraft,
  declineReferralDraft,
  evaluateAdvisorServer,
  getReferralById,
  isAdvisorEnabled,
  listReferrals,
  loadAdvisorRules,
  markReferralConverted,
  resetInMemoryReferrals,
} from './advisorCore.mjs';
import {
  appendLineLog,
  buildOrderCreatedFlex,
  buildOrderStatusUpdatedFlex,
  dispatchClinicLineNotification,
  getClinicLineEnvStatus,
  readLineLogs,
  resetLineLogs,
  resolveClinicChannelSecret,
  verifyLineSignature,
} from './lineMessaging.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const CATALOG_PATH = path.join(ROOT_DIR, 'src', 'data', 'catalog.json');
const PRICE_HOLD_CONFIG_PATH = path.join(ROOT_DIR, 'src', 'data', 'priceHoldConfig.json');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ORDERS_PATH = path.join(DATA_DIR, 'orders.json');
const CLINICS_PATH = path.join(DATA_DIR, 'clinics.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '127.0.0.1';

const VALID_STATUSES = new Set([
  'pending_review',
  'confirmed',
  'shipping_kit',
  'kit_delivered',
  'lab_processing',
  'result_sent_to_doctor',
  'cancelled',
]);

const VALID_LINE_PAY_MODES = new Set(['direct_kyc', 'gateway_omise', 'gateway_2c2p']);
const VALID_PAYMENT_METHODS = new Set(['promptpay_mock', 'linepay_mock', 'b2b_invoice_mock']);

const ALLOWED_UPLOAD_MIMES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
};

function loadCatalog() {
  const raw = fs.readFileSync(CATALOG_PATH, 'utf-8');
  return JSON.parse(raw);
}

function loadPriceHoldConfig() {
  const raw = fs.readFileSync(PRICE_HOLD_CONFIG_PATH, 'utf-8');
  const parsed = JSON.parse(raw);
  return {
    badgeLabel: String(parsed.badgeLabel || 'รอยืนยันราคา'),
    notice: String(
      parsed.notice || 'รายการนี้อยู่ระหว่างยืนยันราคากับ ATGenes จึงยังไม่เปิดให้สั่งซื้อ'
    ),
    heldCodes: new Set(Array.isArray(parsed.heldCodes) ? parsed.heldCodes : []),
  };
}

function buildSeedClinics() {
  const nowIso = '2026-12-02T09:00:00+07:00';
  return [
    {
      slug: 'lumpini-wellness',
      clinicId: 'CLN-DEMO-01',
      name: 'คลินิกความงาม ลุมพินี เวลเนส (สมมติ)',
      clinicType: 'ความงาม / ชะลอวัย',
      tagline: 'โปรแกรมตรวจสุขภาพเชิงลึก ชะลอวัย และสมดุลฮอร์โมน โดยแพทย์เฉพาะทาง (ข้อมูลสมมติ)',
      staffName: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
      staffRole: 'พยาบาลผู้ประสานงานคลินิก',
      lineUserId: 'U_MOCK_CLINIC_STAFF_01',
      contactPhone: '02-000-0101 (เบอร์สมมติ)',
      deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ แขวงลุมพินี เขตปทุมวัน กรุงเทพฯ 10330',
      logoUrl: null,
      coverUrl: null,
      lineOaUrl: 'https://line.me/R/ti/p/@demo-lumpini-wellness',
      lineOaHandle: '@demo-lumpini-wellness (สมมติ)',
      lineMessagingWebhookReady: false,
      promptPayEnabled: true,
      promptPayId: '080-000-0101',
      promptPayAccountName: 'บจก. ลุมพินี เวลเนส คลินิก (บัญชีสมมติ)',
      linePayEnabled: true,
      linePayMode: 'direct_kyc',
      linePayMerchantLabel: 'LINE Pay (Thailand) · ร้านค้าสมมติ (ยังไม่เชื่อมต่อจริง)',
      pricingOverrides: {
        'ATG-H09': { enabled: true, clinicPrice: 8900 },
        'ATG-W03': { enabled: true, clinicPrice: 2990 },
        'ATG-H01': { enabled: true, clinicPrice: 890 },
      },
      updatedAt: nowIso,
    },
    {
      slug: 'sathorn-care',
      clinicId: 'CLN-DEMO-02',
      name: 'คลินิกสูตินรีเวช สาทรแคร์ (สมมติ)',
      clinicType: 'สูตินรีเวช / มีบุตรยาก',
      tagline: 'ตรวจคัดกรองพันธุกรรม สุขภาพสตรี และเตรียมความพร้อมก่อนตั้งครรภ์ (ข้อมูลสมมติ)',
      staffName: 'คุณณัฐพล รักษาการ (สมมติ)',
      staffRole: 'เจ้าหน้าที่รับส่งสิ่งส่งตรวจ',
      lineUserId: 'U_MOCK_CLINIC_STAFF_02',
      contactPhone: '02-000-0202 (เบอร์สมมติ)',
      deliveryAddress: 'เลขที่ 99/9 อาคารสมมติ ถ.สาทรใต้ แขวงยานนาวา เขตสาทร กรุงเทพฯ 10120',
      logoUrl: null,
      coverUrl: null,
      lineOaUrl: 'https://line.me/R/ti/p/@demo-sathorn-care',
      lineOaHandle: '@demo-sathorn-care (สมมติ)',
      lineMessagingWebhookReady: false,
      promptPayEnabled: true,
      promptPayId: '0105500000202',
      promptPayAccountName: 'คลินิกสูตินรีเวช สาทรแคร์ (บัญชีสมมติ)',
      linePayEnabled: false,
      linePayMode: 'gateway_omise',
      linePayMerchantLabel: 'Omise Payment Gateway · โหมดสาธิต (ยังไม่เชื่อมต่อจริง)',
      pricingOverrides: {
        'ATG-G04': { enabled: true, clinicPrice: 19500 },
        'ATG-G05': { enabled: true, clinicPrice: 16500 },
      },
      updatedAt: nowIso,
    },
    {
      slug: 'ari-medical',
      clinicId: 'CLN-DEMO-03',
      name: 'คลินิกเวชกรรม อารีย์ เมดิคอล (สมมติ)',
      clinicType: 'เวชกรรมทั่วไป',
      tagline: 'ตรวจสุขภาพประจำปี คัดกรองโรคติดเชื้อ และภูมิแพ้ครบวงจร (ข้อมูลสมมติ)',
      staffName: 'คุณสุภาวดี สมมติกุล (สมมติ)',
      staffRole: 'ผู้จัดการคลินิก',
      lineUserId: 'U_MOCK_CLINIC_STAFF_03',
      contactPhone: '02-000-0303 (เบอร์สมมติ)',
      deliveryAddress: 'ซอยอารีย์ตัวอย่าง ถ.พหลโยธิน แขวงสามเสนใน เขตพญาไท กรุงเทพฯ 10400',
      logoUrl: null,
      coverUrl: null,
      lineOaUrl: 'https://line.me/R/ti/p/@demo-ari-medical',
      lineOaHandle: '@demo-ari-medical (สมมติ)',
      lineMessagingWebhookReady: false,
      promptPayEnabled: true,
      promptPayId: '080-000-0303',
      promptPayAccountName: 'อารีย์ เมดิคอล คลินิก (บัญชีสมมติ)',
      linePayEnabled: true,
      linePayMode: 'gateway_2c2p',
      linePayMerchantLabel: '2C2P Payment Gateway · โหมดสาธิต (ยังไม่เชื่อมต่อจริง)',
      pricingOverrides: {},
      updatedAt: nowIso,
    },
  ];
}

function ensureClinicsFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  if (!fs.existsSync(CLINICS_PATH)) {
    const seed = buildSeedClinics();
    fs.writeFileSync(CLINICS_PATH, JSON.stringify(seed, null, 2), 'utf-8');
  }
}

function readClinics() {
  ensureClinicsFile();
  return JSON.parse(fs.readFileSync(CLINICS_PATH, 'utf-8'));
}

function writeClinics(clinics) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CLINICS_PATH, JSON.stringify(clinics, null, 2), 'utf-8');
}

function formatOffsetIso(daysAgo, hour = 10, minute = 0) {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  // Format in Asia/Bangkok (+07:00) so Thai calendar days stay consistent
  const bkkMs = d.getTime() + 7 * 3_600_000;
  const bkk = new Date(bkkMs);
  const y = bkk.getUTCFullYear();
  const m = String(bkk.getUTCMonth() + 1).padStart(2, '0');
  const day = String(bkk.getUTCDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}:00+07:00`;
}

function buildSeedOrders(catalog) {
  const byCode = new Map(catalog.items.map((item) => [item.code, item]));
  const pick = (code, quantity, clinicUnitPrice = null) => {
    const found = byCode.get(code);
    if (!found) throw new Error(`Missing catalog code in seed: ${code}`);
    const effectiveClinicPrice = clinicUnitPrice ?? found.price;
    return {
      code: found.code,
      nameTh: found.nameTh,
      category: found.category,
      specimen: found.specimen,
      unitPrice: found.price,
      subtotal: found.price * quantity,
      clinicUnitPrice: effectiveClinicPrice,
      clinicSubtotal: effectiveClinicPrice * quantity,
      quantity,
    };
  };

  const makeOrder = ({
    id,
    clinicId,
    clinicSlug,
    clinicName,
    clinicType,
    staffName,
    lineUserId,
    contactPhone,
    deliveryAddress,
    note,
    paymentMethod,
    slipSimulated,
    items,
    status,
    createdAt,
    updatedAt,
    statusHistory,
  }) => ({
    id,
    clinicId,
    clinicSlug,
    clinicName,
    clinicType,
    staffName,
    lineUserId,
    contactPhone,
    deliveryAddress,
    note,
    paymentMethod,
    slipSimulated,
    items,
    totalKits: items.reduce((acc, it) => acc + it.quantity, 0),
    referenceTotal: items.reduce((acc, it) => acc + it.subtotal, 0),
    clinicTotal: items.reduce((acc, it) => acc + it.clinicSubtotal, 0),
    status,
    createdAt,
    updatedAt,
    statusHistory,
  });

  const c1 = {
    clinicId: 'CLN-DEMO-01',
    clinicSlug: 'lumpini-wellness',
    clinicName: 'คลินิกความงาม ลุมพินี เวลเนส (สมมติ)',
    clinicType: 'ความงาม / ชะลอวัย',
    staffName: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
    lineUserId: 'U_MOCK_CLINIC_STAFF_01',
    contactPhone: '02-000-0101 (เบอร์สมมติ)',
    deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ แขวงลุมพินี เขตปทุมวัน กรุงเทพฯ 10330',
  };
  const c2 = {
    clinicId: 'CLN-DEMO-02',
    clinicSlug: 'sathorn-care',
    clinicName: 'คลินิกสูตินรีเวช สาทรแคร์ (สมมติ)',
    clinicType: 'สูตินรีเวช / มีบุตรยาก',
    staffName: 'คุณณัฐพล รักษาการ (สมมติ)',
    lineUserId: 'U_MOCK_CLINIC_STAFF_02',
    contactPhone: '02-000-0202 (เบอร์สมมติ)',
    deliveryAddress: 'เลขที่ 99/9 อาคารสมมติ ถ.สาทรใต้ แขวงยานนาวา เขตสาทร กรุงเทพฯ 10120',
  };
  const c3 = {
    clinicId: 'CLN-DEMO-03',
    clinicSlug: 'ari-medical',
    clinicName: 'คลินิกเวชกรรม อารีย์ เมดิคอล (สมมติ)',
    clinicType: 'เวชกรรมทั่วไป',
    staffName: 'คุณสุภาวดี สมมติกุล (สมมติ)',
    lineUserId: 'U_MOCK_CLINIC_STAFF_03',
    contactPhone: '02-000-0303 (เบอร์สมมติ)',
    deliveryAddress: 'ซอยอารีย์ตัวอย่าง ถ.พหลโยธิน แขวงสามเสนใน เขตพญาไท กรุงเทพฯ 10400',
  };

  return [
    makeOrder({
      ...c2,
      id: 'ATGG-6912-0002',
      note: 'ขอหลอด EDTA 3 ml ตามรายการ BRCA1/2 (ข้อมูลสมมติ)',
      paymentMethod: 'b2b_invoice_mock',
      slipSimulated: false,
      items: [pick('ATG-G04', 1, 19500), pick('ATG-H01', 2, 650)],
      status: 'pending_review',
      createdAt: formatOffsetIso(0, 9, 40),
      updatedAt: formatOffsetIso(0, 9, 40),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(0, 9, 40),
          updatedBy: c2.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
      ],
    }),
    makeOrder({
      ...c1,
      id: 'ATGG-6912-0001',
      note: 'จัดส่งช่วง 10:00–12:00 น. ขอใบปะหน้าบาร์โค้ดเพิ่ม 5 ใบ (ข้อมูลสมมติ)',
      paymentMethod: 'promptpay_mock',
      slipSimulated: true,
      items: [pick('ATG-H09', 2, 8900), pick('ATG-W03', 3, 2990)],
      status: 'shipping_kit',
      createdAt: formatOffsetIso(1, 9, 15),
      updatedAt: formatOffsetIso(1, 13, 30),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(1, 9, 15),
          updatedBy: c1.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'confirmed',
          updatedAt: formatOffsetIso(1, 10, 5),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ตรวจรายการครบถ้วน ออกรหัสเคสแล้ว',
        },
        {
          status: 'shipping_kit',
          updatedAt: formatOffsetIso(1, 13, 30),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ส่งมอบชุดเก็บตัวอย่างให้แมสเซ็นเจอร์รอบบ่ายแล้ว',
        },
      ],
    }),
    makeOrder({
      ...c1,
      id: 'ATGG-6912-0004',
      note: 'รอบนัดตรวจเวชศาสตร์ชะลอวัยประจำสัปดาห์ (ข้อมูลสมมติ)',
      paymentMethod: 'promptpay_mock',
      slipSimulated: true,
      items: [pick('ATG-V02', 1, 17900), pick('ATG-W04', 2, 5500)],
      status: 'result_sent_to_doctor',
      createdAt: formatOffsetIso(2, 11, 20),
      updatedAt: formatOffsetIso(1, 16, 10),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(2, 11, 20),
          updatedBy: c1.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'confirmed',
          updatedAt: formatOffsetIso(2, 12, 0),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ยืนยันคำสั่งซื้อแล้ว',
        },
        {
          status: 'result_sent_to_doctor',
          updatedAt: formatOffsetIso(1, 16, 10),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes ส่งรายงานผลตรงถึงแพทย์คลินิกแล้ว',
        },
      ],
    }),
    makeOrder({
      ...c1,
      id: 'ATGG-6912-0006',
      note: 'ลูกค้าขอเลื่อนนัด ยกเลิกคำสั่งซื้อชั่วคราว (ข้อมูลสมมติ)',
      paymentMethod: 'promptpay_mock',
      slipSimulated: false,
      items: [pick('ATG-H10', 2, 5200)],
      status: 'cancelled',
      createdAt: formatOffsetIso(3, 14, 10),
      updatedAt: formatOffsetIso(3, 15, 0),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(3, 14, 10),
          updatedBy: c1.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'cancelled',
          updatedAt: formatOffsetIso(3, 15, 0),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ยกเลิกตามคำขอคลินิก (ข้อมูลสมมติ)',
        },
      ],
    }),
    makeOrder({
      ...c3,
      id: 'ATGG-6912-0003',
      note: 'รับชุดตรวจที่เคาน์เตอร์ชั้น 1 (ข้อมูลสมมติ)',
      paymentMethod: 'linepay_mock',
      slipSimulated: false,
      items: [pick('ATG-C01', 5), pick('ATG-A01', 2)],
      status: 'result_sent_to_doctor',
      createdAt: formatOffsetIso(4, 10, 0),
      updatedAt: formatOffsetIso(1, 16, 20),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(4, 10, 0),
          updatedBy: c3.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'confirmed',
          updatedAt: formatOffsetIso(4, 10, 45),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ยืนยันคำสั่งซื้อแล้ว',
        },
        {
          status: 'kit_delivered',
          updatedAt: formatOffsetIso(4, 15, 10),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ส่งมอบชุดตรวจให้คลินิกเรียบร้อย',
        },
        {
          status: 'lab_processing',
          updatedAt: formatOffsetIso(3, 11, 0),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes รับตัวอย่างเข้าแล็บแล้ว',
        },
        {
          status: 'result_sent_to_doctor',
          updatedAt: formatOffsetIso(1, 16, 20),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes ส่งรายงานผลตรงถึงแพทย์คลินิกแล้ว (ไม่มีไฟล์ผลเก็บใน ATGG)',
        },
      ],
    }),
    makeOrder({
      ...c2,
      id: 'ATGG-6912-0005',
      note: 'ส่งพร้อมชุดเก็บตัวอย่างรอบบ่าย (ข้อมูลสมมติ)',
      paymentMethod: 'promptpay_mock',
      slipSimulated: true,
      items: [pick('ATG-G05', 1, 16500), pick('ATG-T02', 3, 950)],
      status: 'lab_processing',
      createdAt: formatOffsetIso(5, 13, 25),
      updatedAt: formatOffsetIso(2, 10, 15),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(5, 13, 25),
          updatedBy: c2.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'lab_processing',
          updatedAt: formatOffsetIso(2, 10, 15),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes รับตัวอย่างเข้าแล็บและกำลังวิเคราะห์',
        },
      ],
    }),
    makeOrder({
      ...c3,
      id: 'ATGG-6912-0007',
      note: 'ชุดตรวจภูมิแพ้และคัดกรองทั่วไป (ข้อมูลสมมติ)',
      paymentMethod: 'promptpay_mock',
      slipSimulated: true,
      items: [pick('ATG-A02', 3, 3500), pick('ATG-S01', 2, 3200)],
      status: 'result_sent_to_doctor',
      createdAt: formatOffsetIso(11, 10, 30),
      updatedAt: formatOffsetIso(8, 15, 40),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(11, 10, 30),
          updatedBy: c3.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'result_sent_to_doctor',
          updatedAt: formatOffsetIso(8, 15, 40),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes ส่งรายงานผลตรงถึงแพทย์คลินิกแล้ว',
        },
      ],
    }),
    makeOrder({
      ...c1,
      id: 'ATGG-6912-0008',
      note: 'สต็อกชุดตรวจสมดุลฮอร์โมนประจำเดือน (ข้อมูลสมมติ)',
      paymentMethod: 'linepay_mock',
      slipSimulated: false,
      items: [pick('ATG-H09', 3, 8900), pick('ATG-H01', 4, 890)],
      status: 'result_sent_to_doctor',
      createdAt: formatOffsetIso(18, 9, 50),
      updatedAt: formatOffsetIso(14, 17, 0),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(18, 9, 50),
          updatedBy: c1.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'result_sent_to_doctor',
          updatedAt: formatOffsetIso(14, 17, 0),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes ส่งรายงานผลตรงถึงแพทย์คลินิกแล้ว',
        },
      ],
    }),
    makeOrder({
      ...c2,
      id: 'ATGG-6912-0009',
      note: 'ชุดตรวจพาหะพันธุกรรมก่อนตั้งครรภ์ (ข้อมูลสมมติ)',
      paymentMethod: 'b2b_invoice_mock',
      slipSimulated: false,
      items: [pick('ATG-G06', 1, 21900)],
      status: 'result_sent_to_doctor',
      createdAt: formatOffsetIso(36, 11, 0),
      updatedAt: formatOffsetIso(31, 16, 30),
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: formatOffsetIso(36, 11, 0),
          updatedBy: c2.staffName,
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'result_sent_to_doctor',
          updatedAt: formatOffsetIso(31, 16, 30),
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes ส่งรายงานผลตรงถึงแพทย์คลินิกแล้ว',
        },
      ],
    }),
  ];
}

function ensureOrdersFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ORDERS_PATH)) {
    const catalog = loadCatalog();
    const seed = buildSeedOrders(catalog);
    fs.writeFileSync(ORDERS_PATH, JSON.stringify(seed, null, 2), 'utf-8');
  }
}

function readOrders() {
  ensureOrdersFile();
  return JSON.parse(fs.readFileSync(ORDERS_PATH, 'utf-8'));
}

function writeOrders(orders) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ORDERS_PATH, JSON.stringify(orders, null, 2), 'utf-8');
}

function generateNextOrderId(orders) {
  const now = new Date();
  const buddhistYear2 = String((now.getFullYear() + 543) % 100).padStart(2, '0');
  const month2 = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `ATGG-${buddhistYear2}${month2}-`;
  let maxSeq = 0;
  for (const order of orders) {
    if (typeof order.id === 'string' && order.id.startsWith(prefix)) {
      const seq = Number(order.id.slice(prefix.length));
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}

function readRawBody(req, maxBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readBody(req, maxBytes = 1_000_000) {
  const raw = await readRawBody(req, maxBytes);
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON');
  }
}

function resolvePreviewOrder(clinic, orders, orderId) {
  if (orderId) {
    const exact = orders.find((o) => o.id === orderId);
    if (exact) return exact;
  }
  const clinicOrders = orders
    .filter((o) => o.clinicId === clinic.clinicId || o.clinicSlug === clinic.slug)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  if (clinicOrders.length > 0) return clinicOrders[0];

  const nowIso = new Date().toISOString();
  return {
    id: 'ATGG-DEMO-0001',
    clinicId: clinic.clinicId,
    clinicSlug: clinic.slug,
    clinicName: clinic.name,
    totalKits: 2,
    referenceTotal: 7500,
    clinicTotal: 8900,
    paymentMethod: clinic.promptPayEnabled ? 'promptpay_mock' : 'b2b_invoice_mock',
    status: 'pending_review',
    createdAt: nowIso,
    updatedAt: nowIso,
    statusHistory: [
      {
        status: 'pending_review',
        updatedAt: nowIso,
        updatedBy: 'Sales Admin ATGG (สมมติ)',
        note: 'ตัวอย่างคำสั่งซื้อจำลองสำหรับพรีวิวการ์ด LINE',
      },
    ],
  };
}

function isSafeHttpUrl(val) {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeImageRef(val) {
  if (val === null || val === '') return true;
  if (typeof val !== 'string') return false;
  if (val.startsWith('/uploads/') || val.startsWith('/product-images/')) {
    return !val.includes('..');
  }
  return isSafeHttpUrl(val);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

function serveUploadedFile(res, pathname) {
  const filename = path.basename(pathname.slice('/uploads/'.length));
  if (!filename || filename.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.writeHead(400);
    res.end('Invalid filename');
    return;
  }
  const filePath = path.join(UPLOADS_DIR, filename);
  if (!filePath.startsWith(UPLOADS_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('File not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ยังไม่ได้ build หน้าเว็บ กรุณารัน npm run build ก่อน');
    return;
  }

  let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        mode: 'local-prototype',
        advisorEnabled: isAdvisorEnabled(),
      });
    }

    // =====================================================
    // Embedded Lab Advisor APIs (Rules-only, in-memory only — NEVER writes health data to disk)
    // =====================================================
    if (pathname === '/api/advisor/status' && req.method === 'GET') {
      const rules = loadAdvisorRules();
      const priceHold = loadPriceHoldConfig();
      return sendJson(res, 200, {
        advisorEnabled: isAdvisorEnabled(),
        engineMode: 'rules-only',
        medicalReviewStatus: rules.medicalReviewStatus,
        heldCodes: Array.from(priceHold.heldCodes),
      });
    }

    if (pathname === '/api/advisor/evaluate' && req.method === 'POST') {
      const body = await readBody(req);
      const intake = body.intake && typeof body.intake === 'object' ? body.intake : {};
      if (!isAdvisorEnabled()) {
        return sendJson(res, 200, evaluateAdvisorServer(intake, null));
      }
      if (!intake.consented || !intake.age18Confirmed) {
        return sendJson(res, 400, {
          error: 'กรุณายืนยันอายุ 18 ปีขึ้นไปและความยินยอมก่อนเริ่มประเมินเบื้องต้น',
          code: 'CONSENT_REQUIRED',
        });
      }
      const clinics = readClinics();
      const matchedClinic = body.clinicSlug
        ? clinics.find((c) => c.slug === body.clinicSlug) || null
        : null;
      const result = evaluateAdvisorServer(intake, matchedClinic);
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/advisor/referrals' && req.method === 'GET') {
      const clinicSlug = url.searchParams.get('clinicSlug') || undefined;
      return sendJson(res, 200, { referrals: listReferrals(clinicSlug) });
    }

    if (pathname === '/api/advisor/referrals/reset' && req.method === 'POST') {
      resetInMemoryReferrals();
      return sendJson(res, 200, { ok: true, referrals: [] });
    }

    if (pathname === '/api/advisor/referrals' && req.method === 'POST') {
      if (!isAdvisorEnabled()) {
        return sendJson(res, 503, { error: 'ระบบช่วยเลือกชุดตรวจปิดใช้งานชั่วคราว', code: 'ADVISOR_DISABLED' });
      }
      const body = await readBody(req);
      const slug = String(body.clinicSlug || '').trim();
      const clinics = readClinics();
      const clinic = clinics.find((c) => c.slug === slug) || clinics[0];
      if (!clinic) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิก' });
      }
      const recommendations = Array.isArray(body.recommendations) ? body.recommendations : [];
      if (recommendations.length === 0) {
        return sendJson(res, 400, { error: 'ไม่มีรายการตรวจสำหรับสร้างใบแนะนำ' });
      }
      const doctorSummary = String(body.doctorSummary || '');
      if (/\b\d{13}\b/.test(doctorSummary.replace(/[-\s]/g, ''))) {
        return sendJson(res, 400, {
          error: 'ตรวจพบตัวเลข 13 หลัก ห้ามใส่เลขบัตรประชาชนหรือข้อมูลผู้ป่วยจริง',
        });
      }
      const referral = createReferralDraft({
        clinic,
        recommendations,
        budgetNote: body.budgetNote || null,
        doctorSummary,
      });
      return sendJson(res, 201, { referral });
    }

    const referralConfirmMatch = pathname.match(/^\/api\/advisor\/referrals\/([^/]+)\/confirm$/);
    if (referralConfirmMatch && req.method === 'PATCH') {
      const id = decodeURIComponent(referralConfirmMatch[1]);
      const body = await readBody(req);
      const referral = confirmReferralDraft(id, {
        reviewedBy: body.reviewedBy,
        reviewNote: body.reviewNote,
      });
      if (!referral) {
        return sendJson(res, 404, { error: 'ไม่พบใบแนะนำนี้' });
      }
      return sendJson(res, 200, { referral });
    }

    const referralDeclineMatch = pathname.match(/^\/api\/advisor\/referrals\/([^/]+)\/decline$/);
    if (referralDeclineMatch && req.method === 'PATCH') {
      const id = decodeURIComponent(referralDeclineMatch[1]);
      const body = await readBody(req);
      const referral = declineReferralDraft(id, {
        reviewedBy: body.reviewedBy,
        reviewNote: body.reviewNote,
      });
      if (!referral) {
        return sendJson(res, 404, { error: 'ไม่พบใบแนะนำนี้' });
      }
      return sendJson(res, 200, { referral });
    }

    const referralOrderMatch = pathname.match(/^\/api\/advisor\/referrals\/([^/]+)\/create-order$/);
    if (referralOrderMatch && req.method === 'POST') {
      const id = decodeURIComponent(referralOrderMatch[1]);
      const referral = getReferralById(id);
      if (!referral) {
        return sendJson(res, 404, { error: 'ไม่พบใบแนะนำนี้' });
      }
      if (referral.status !== 'confirmed') {
        return sendJson(res, 400, {
          error: 'ใบแนะนำยังไม่ได้รับการยืนยันจากแพทย์หรือเจ้าหน้าที่คลินิก ไม่สามารถสร้างคำสั่งซื้อได้',
          code: 'REFERRAL_NOT_CONFIRMED',
        });
      }

      const body = await readBody(req);
      const priceHold = loadPriceHoldConfig();
      const rules = loadAdvisorRules();
      const consultOnlySet = new Set(rules.consultOnlyCodes || []);
      const consultOnlyCatSet = new Set(
        rules.consultOnlyCategories || ['ยีนและพันธุกรรม', 'สารบ่งชี้มะเร็ง']
      );
      const catalog = loadCatalog();
      const byCode = new Map(catalog.items.map((it) => [it.code, it]));

      const requestedCodes =
        Array.isArray(body.codes) && body.codes.length > 0
          ? body.codes.map((c) => String(c))
          : referral.eligibleCodes;

      if (!Array.isArray(requestedCodes) || requestedCodes.length === 0) {
        return sendJson(res, 400, {
          error: 'ใบแนะนำนี้ไม่มีรายการที่เปิดสั่งซื้อตรงได้ (รายการทั้งหมดต้องปรึกษาแพทย์ก่อนหรือรอยืนยันราคา)',
          code: 'NO_ELIGIBLE_ITEMS',
        });
      }

      const clinics = readClinics();
      const clinic = clinics.find((c) => c.slug === referral.clinicSlug) || clinics[0];
      const overrides = clinic?.pricingOverrides || {};
      const validatedItems = [];

      for (const code of requestedCodes) {
        const found = byCode.get(code);
        if (!found) {
          return sendJson(res, 400, { error: `ไม่พบรหัสชุดตรวจ ${code}` });
        }
        if (priceHold.heldCodes.has(found.code)) {
          return sendJson(res, 400, {
            error: `รายการ ${found.code} อยู่ระหว่าง${priceHold.badgeLabel} ยังไม่เปิดให้สั่งซื้อ`,
            code: 'PRICE_HOLD',
            heldCode: found.code,
          });
        }
        if (consultOnlySet.has(found.code) || consultOnlyCatSet.has(found.category)) {
          return sendJson(res, 400, {
            error: `รายการ ${found.code} เป็นกลุ่มปรึกษาแพทย์ก่อน ไม่เปิดสร้างคำสั่งซื้ออัตโนมัติ`,
            code: 'CONSULT_ONLY',
            consultCode: found.code,
          });
        }
        const ov = overrides[found.code];
        const clinicUnitPrice =
          ov && typeof ov.clinicPrice === 'number' && ov.clinicPrice > 0
            ? ov.clinicPrice
            : found.price;

        validatedItems.push({
          code: found.code,
          nameTh: found.nameTh,
          category: found.category,
          specimen: found.specimen,
          unitPrice: found.price,
          subtotal: found.price,
          clinicUnitPrice,
          clinicSubtotal: clinicUnitPrice,
          quantity: 1,
        });
      }

      const orders = readOrders();
      const nowIso = new Date().toISOString();
      const staffName = String(body.staffName || referral.reviewedBy || clinic.staffName).trim();
      const newOrder = {
        id: generateNextOrderId(orders),
        clinicId: clinic.clinicId,
        clinicSlug: clinic.slug,
        clinicName: clinic.name,
        clinicType: clinic.clinicType,
        staffName,
        lineUserId: clinic.lineUserId,
        contactPhone: clinic.contactPhone,
        deliveryAddress: clinic.deliveryAddress,
        note: `สร้างจากใบแนะนำ ${referral.id} หลังแพทย์/เจ้าหน้าที่คลินิกยืนยันแล้ว (ข้อมูลสมมติ)`,
        paymentMethod: 'b2b_invoice_mock',
        slipSimulated: false,
        items: validatedItems,
        totalKits: validatedItems.reduce((sum, it) => sum + it.quantity, 0),
        referenceTotal: validatedItems.reduce((sum, it) => sum + it.subtotal, 0),
        clinicTotal: validatedItems.reduce((sum, it) => sum + it.clinicSubtotal, 0),
        status: 'pending_review',
        createdAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          {
            status: 'pending_review',
            updatedAt: nowIso,
            updatedBy: staffName,
            note: `สร้างคำสั่งซื้อจากใบแนะนำ ${referral.id} ที่คลินิกยืนยันแล้ว`,
          },
        ],
      };

      orders.unshift(newOrder);
      writeOrders(orders);
      const updatedReferral = markReferralConverted(referral.id, newOrder.id);
      return sendJson(res, 201, { order: newOrder, referral: updatedReferral });
    }

    if (pathname === '/api/catalog' && req.method === 'GET') {
      return sendJson(res, 200, loadCatalog());
    }

    // =====================================================
    // Clinic Storefront APIs (local mock data only)
    // =====================================================
    if (pathname === '/api/clinics' && req.method === 'GET') {
      const clinics = readClinics();
      return sendJson(res, 200, { clinics });
    }

    if (pathname === '/api/clinics/reset' && req.method === 'POST') {
      const seed = buildSeedClinics();
      writeClinics(seed);
      return sendJson(res, 200, { ok: true, clinics: seed });
    }

    const clinicUploadMatch = pathname.match(/^\/api\/clinics\/([^/]+)\/upload$/);
    if (clinicUploadMatch && req.method === 'POST') {
      const slug = decodeURIComponent(clinicUploadMatch[1]);
      const clinics = readClinics();
      const idx = clinics.findIndex((c) => c.slug === slug);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิกนี้' });
      }

      const body = await readBody(req, 5_500_000);
      const kind = body.kind === 'logo' || body.kind === 'cover' ? body.kind : null;
      if (!kind) {
        return sendJson(res, 400, { error: 'กรุณาระบุประเภทไฟล์รูป (logo หรือ cover)' });
      }

      const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
      const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
      if (!match) {
        return sendJson(res, 400, {
          error: 'รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น',
        });
      }

      const mime = match[1].toLowerCase();
      const ext = ALLOWED_UPLOAD_MIMES[mime];
      const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buffer.length === 0 || buffer.length > 3_500_000) {
        return sendJson(res, 400, { error: 'ขนาดไฟล์รูปต้องไม่เกิน 3.5 MB' });
      }

      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      const safeSlug = slug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'clinic';
      const filename = `${safeSlug}-${kind}-${Date.now()}${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), buffer);

      const publicUrl = `/uploads/${filename}`;
      if (kind === 'logo') {
        clinics[idx].logoUrl = publicUrl;
      } else {
        clinics[idx].coverUrl = publicUrl;
      }
      clinics[idx].updatedAt = new Date().toISOString();
      writeClinics(clinics);

      return sendJson(res, 201, { url: publicUrl, clinic: clinics[idx] });
    }

    const clinicSlugMatch = pathname.match(/^\/api\/clinics\/([^/]+)$/);
    if (clinicSlugMatch && req.method === 'GET') {
      const slug = decodeURIComponent(clinicSlugMatch[1]);
      const clinics = readClinics();
      const found = clinics.find((c) => c.slug === slug);
      if (!found) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิกนี้' });
      }
      return sendJson(res, 200, { clinic: found });
    }

    if (clinicSlugMatch && req.method === 'PATCH') {
      const slug = decodeURIComponent(clinicSlugMatch[1]);
      const clinics = readClinics();
      const idx = clinics.findIndex((c) => c.slug === slug);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิกนี้' });
      }

      const body = await readBody(req, 1_500_000);
      const current = clinics[idx];
      const next = { ...current };

      if (body.name !== undefined) {
        const trimmed = String(body.name).trim();
        if (!trimmed) {
          return sendJson(res, 400, { error: 'ชื่อคลินิกต้องไม่ว่าง' });
        }
        next.name = trimmed.slice(0, 120);
      }
      if (body.clinicType !== undefined) {
        next.clinicType = String(body.clinicType).trim().slice(0, 80);
      }
      if (body.tagline !== undefined) {
        next.tagline = String(body.tagline).trim().slice(0, 200);
      }
      if (body.staffName !== undefined) {
        next.staffName = String(body.staffName).trim().slice(0, 100);
      }
      if (body.staffRole !== undefined) {
        next.staffRole = String(body.staffRole).trim().slice(0, 100);
      }
      if (body.contactPhone !== undefined) {
        next.contactPhone = String(body.contactPhone).trim().slice(0, 60);
      }
      if (body.deliveryAddress !== undefined) {
        next.deliveryAddress = String(body.deliveryAddress).trim().slice(0, 300);
      }
      if (body.logoUrl !== undefined) {
        if (!isSafeImageRef(body.logoUrl)) {
          return sendJson(res, 400, { error: 'ลิงก์โลโก้ไม่ถูกต้อง' });
        }
        next.logoUrl = body.logoUrl || null;
      }
      if (body.coverUrl !== undefined) {
        if (!isSafeImageRef(body.coverUrl)) {
          return sendJson(res, 400, { error: 'ลิงก์รูปหน้าร้านไม่ถูกต้อง' });
        }
        next.coverUrl = body.coverUrl || null;
      }
      if (body.lineOaUrl !== undefined) {
        const lineUrl = String(body.lineOaUrl).trim();
        if (!isSafeHttpUrl(lineUrl)) {
          return sendJson(res, 400, { error: 'ลิงก์ LINE OA ต้องขึ้นต้นด้วย https:// หรือ http://' });
        }
        next.lineOaUrl = lineUrl.slice(0, 300);
      }
      if (body.lineOaHandle !== undefined) {
        next.lineOaHandle = String(body.lineOaHandle).trim().slice(0, 80);
      }
      if (body.lineMessagingWebhookReady !== undefined) {
        next.lineMessagingWebhookReady = Boolean(body.lineMessagingWebhookReady);
      }
      if (body.promptPayEnabled !== undefined) {
        next.promptPayEnabled = Boolean(body.promptPayEnabled);
      }
      if (body.promptPayId !== undefined) {
        const ppId = String(body.promptPayId).trim().slice(0, 24);
        if (ppId && !/^[0-9-\s]+$/.test(ppId)) {
          return sendJson(res, 400, { error: 'หมายเลข PromptPay ควรเป็นตัวเลขหรือขีดคั่นเท่านั้น' });
        }
        next.promptPayId = ppId;
      }
      if (body.promptPayAccountName !== undefined) {
        next.promptPayAccountName = String(body.promptPayAccountName).trim().slice(0, 120);
      }
      if (body.linePayEnabled !== undefined) {
        next.linePayEnabled = Boolean(body.linePayEnabled);
      }
      if (body.linePayMode !== undefined) {
        if (!VALID_LINE_PAY_MODES.has(body.linePayMode)) {
          return sendJson(res, 400, { error: 'รูปแบบการเชื่อม LINE Pay ไม่ถูกต้อง' });
        }
        next.linePayMode = body.linePayMode;
      }
      if (body.linePayMerchantLabel !== undefined) {
        next.linePayMerchantLabel = String(body.linePayMerchantLabel).trim().slice(0, 120);
      }

      if (body.pricingOverrides !== undefined) {
        if (typeof body.pricingOverrides !== 'object' || body.pricingOverrides === null || Array.isArray(body.pricingOverrides)) {
          return sendJson(res, 400, { error: 'รูปแบบราคาขายคลินิกไม่ถูกต้อง' });
        }
        const catalog = loadCatalog();
        const validCodes = new Set(catalog.items.map((item) => item.code));
        const sanitized = {};

        for (const [code, rawOverride] of Object.entries(body.pricingOverrides)) {
          if (!validCodes.has(code)) {
            return sendJson(res, 400, { error: `ไม่พบรหัสชุดตรวจ ${code} ในแค็ตตาล็อกกลาง` });
          }
          if (typeof rawOverride !== 'object' || rawOverride === null) continue;

          const enabled = rawOverride.enabled !== false;
          let clinicPrice = null;
          if (rawOverride.clinicPrice !== null && rawOverride.clinicPrice !== undefined && rawOverride.clinicPrice !== '') {
            const num = Number(rawOverride.clinicPrice);
            if (!Number.isFinite(num) || num < 1 || num > 500_000) {
              return sendJson(res, 400, {
                error: `ราคาขายของ ${code} ต้องอยู่ระหว่าง 1–500,000 บาท`,
              });
            }
            clinicPrice = Math.round(num);
          }

          // Store only non-default overrides to keep JSON compact
          if (!enabled || clinicPrice !== null) {
            sanitized[code] = { enabled, clinicPrice };
          }
        }
        next.pricingOverrides = sanitized;
      }

      next.updatedAt = new Date().toISOString();
      clinics[idx] = next;
      writeClinics(clinics);
      return sendJson(res, 200, { clinic: next });
    }

    // =====================================================
    // Orders APIs
    // =====================================================
    if (pathname === '/api/orders' && req.method === 'GET') {
      const clinicId = url.searchParams.get('clinicId');
      const orders = readOrders();
      const filtered = clinicId ? orders.filter((o) => o.clinicId === clinicId) : orders;
      filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return sendJson(res, 200, { orders: filtered });
    }

    if (pathname === '/api/orders' && req.method === 'POST') {
      const body = await readBody(req);
      const catalog = loadCatalog();
      const byCode = new Map(catalog.items.map((item) => [item.code, item]));

      if (!Array.isArray(body.items) || body.items.length === 0) {
        return sendJson(res, 400, { error: 'กรุณาเลือกชุดตรวจอย่างน้อย 1 รายการ' });
      }
      if (!body.clinicName || !String(body.clinicName).trim()) {
        return sendJson(res, 400, { error: 'กรุณาระบุชื่อคลินิก' });
      }
      if (!body.deliveryAddress || !String(body.deliveryAddress).trim()) {
        return sendJson(res, 400, { error: 'กรุณาระบุที่อยู่จัดส่งของคลินิก' });
      }

      const noteText = String(body.note || '').trim();
      // Basic guard against accidentally entering a 13-digit Thai national ID
      if (/\b\d{13}\b/.test(noteText.replace(/[-\s]/g, ''))) {
        return sendJson(res, 400, {
          error: 'ตรวจพบตัวเลข 13 หลักในหมายเหตุ ห้ามกรอกเลขบัตรประชาชนหรือข้อมูลคนไข้ในต้นแบบนี้',
        });
      }

      const clinics = readClinics();
      const matchedClinic =
        (body.clinicSlug && clinics.find((c) => c.slug === body.clinicSlug)) ||
        (body.clinicId && clinics.find((c) => c.clinicId === body.clinicId)) ||
        null;
      const overrides = matchedClinic?.pricingOverrides || {};

      const validatedItems = [];
      const priceHold = loadPriceHoldConfig();
      for (const reqItem of body.items) {
        const found = byCode.get(reqItem.code);
        const qty = Number(reqItem.quantity);
        if (!found) {
          return sendJson(res, 400, { error: `ไม่พบรหัสชุดตรวจ ${reqItem.code} ในแค็ตตาล็อก` });
        }
        if (priceHold.heldCodes.has(found.code)) {
          return sendJson(res, 400, {
            error: `รายการ ${found.code} (${found.nameTh}) อยู่ระหว่าง${priceHold.badgeLabel} ยังไม่เปิดให้สั่งซื้อ`,
            code: 'PRICE_HOLD',
            heldCode: found.code,
          });
        }
        if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
          return sendJson(res, 400, { error: `จำนวนชุดตรวจของ ${found.code} ต้องอยู่ระหว่าง 1–500` });
        }
        const ov = overrides[found.code];
        const clinicUnitPrice =
          ov && typeof ov.clinicPrice === 'number' && ov.clinicPrice > 0
            ? ov.clinicPrice
            : found.price;

        validatedItems.push({
          code: found.code,
          nameTh: found.nameTh,
          category: found.category,
          specimen: found.specimen,
          unitPrice: found.price,
          subtotal: found.price * qty,
          clinicUnitPrice,
          clinicSubtotal: clinicUnitPrice * qty,
          quantity: qty,
        });
      }

      const orders = readOrders();
      const nowIso = new Date().toISOString();
      const staffName = String(body.staffName || 'เจ้าหน้าที่คลินิก (สมมติ)').trim();
      const paymentMethod = VALID_PAYMENT_METHODS.has(body.paymentMethod)
        ? body.paymentMethod
        : 'b2b_invoice_mock';

      const newOrder = {
        id: generateNextOrderId(orders),
        clinicId: String(body.clinicId || matchedClinic?.clinicId || 'CLN-DEMO-01'),
        clinicSlug: String(body.clinicSlug || matchedClinic?.slug || 'lumpini-wellness'),
        clinicName: String(body.clinicName).trim(),
        clinicType: String(body.clinicType || matchedClinic?.clinicType || 'คลินิกทั่วไป'),
        staffName,
        lineUserId: String(body.lineUserId || matchedClinic?.lineUserId || 'U_MOCK_CLINIC_STAFF'),
        contactPhone: String(body.contactPhone || '').trim(),
        deliveryAddress: String(body.deliveryAddress).trim(),
        note: noteText,
        paymentMethod,
        slipSimulated: Boolean(body.slipSimulated),
        items: validatedItems,
        totalKits: validatedItems.reduce((sum, it) => sum + it.quantity, 0),
        referenceTotal: validatedItems.reduce((sum, it) => sum + it.subtotal, 0),
        clinicTotal: validatedItems.reduce((sum, it) => sum + it.clinicSubtotal, 0),
        status: 'pending_review',
        createdAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          {
            status: 'pending_review',
            updatedAt: nowIso,
            updatedBy: staffName,
            note: 'คลินิกส่งคำสั่งซื้อชุดตรวจผ่านต้นแบบหน้าร้านคลินิก',
          },
        ],
      };

      orders.unshift(newOrder);
      writeOrders(orders);

      let lineDispatch = null;
      if (matchedClinic?.lineMessagingWebhookReady) {
        try {
          lineDispatch = await dispatchClinicLineNotification(matchedClinic, {
            eventType: 'order_created',
            order: newOrder,
            appBaseUrl: `http://${HOST}:${PORT}`,
            triggerSource: 'auto_order_created',
          });
        } catch {
          // Do not block order creation if notification dispatch encounters an error
        }
      }

      return sendJson(res, 201, { order: newOrder, lineDispatch });
    }

    const statusMatch = pathname.match(/^\/api\/orders\/([^/]+)\/status$/);
    if (statusMatch && req.method === 'PATCH') {
      const orderId = decodeURIComponent(statusMatch[1]);
      const body = await readBody(req);
      const nextStatus = String(body.status || '');
      if (!VALID_STATUSES.has(nextStatus)) {
        return sendJson(res, 400, { error: 'สถานะไม่ถูกต้อง' });
      }

      const orders = readOrders();
      const idx = orders.findIndex((o) => o.id === orderId);
      if (idx === -1) {
        return sendJson(res, 404, { error: 'ไม่พบคำสั่งซื้อนี้' });
      }

      const nowIso = new Date().toISOString();
      const adminName = String(body.updatedBy || 'Sales Admin ATGG (สมมติ)').trim();
      const note = String(body.note || '').trim() || 'อัปเดตสถานะจากหลังบ้าน ATGG';

      orders[idx].status = nextStatus;
      orders[idx].updatedAt = nowIso;
      orders[idx].statusHistory.push({
        status: nextStatus,
        updatedAt: nowIso,
        updatedBy: adminName,
        note,
      });

      writeOrders(orders);

      let lineDispatch = null;
      const clinics = readClinics();
      const matchedClinic = clinics.find(
        (c) => c.slug === orders[idx].clinicSlug || c.clinicId === orders[idx].clinicId
      );
      if (matchedClinic?.lineMessagingWebhookReady) {
        try {
          lineDispatch = await dispatchClinicLineNotification(matchedClinic, {
            eventType: 'order_status_updated',
            order: orders[idx],
            appBaseUrl: `http://${HOST}:${PORT}`,
            triggerSource: 'auto_order_status_updated',
          });
        } catch {
          // Do not block order status updates if notification dispatch fails
        }
      }

      return sendJson(res, 200, { order: orders[idx], lineDispatch });
    }

    // =====================================================
    // LINE OA Integration APIs (Local Prototype / Mock-first)
    // =====================================================
    const lineWebhookMatch = pathname.match(/^\/api\/line\/webhook\/([^/]+)$/);
    if (lineWebhookMatch && req.method === 'POST') {
      const slug = decodeURIComponent(lineWebhookMatch[1]);
      const clinics = readClinics();
      const clinic = clinics.find((c) => c.slug === slug);
      if (!clinic) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิกสำหรับ Webhook นี้' });
      }

      const rawBody = await readRawBody(req, 1_000_000);
      const signatureHeader = req.headers['x-line-signature'];
      const isMockWebhookHeader =
        String(req.headers['x-mock-webhook'] || '').toLowerCase() === 'true';
      const channelSecret = resolveClinicChannelSecret(slug);

      let verificationMode = 'hmac_verified';
      if (channelSecret) {
        const valid = verifyLineSignature(rawBody, signatureHeader, channelSecret);
        if (!valid) {
          return sendJson(res, 401, {
            error: 'ลายเซ็น X-Line-Signature ไม่ถูกต้อง',
          });
        }
      } else if (isMockWebhookHeader && !signatureHeader) {
        verificationMode = 'mock_header';
      } else {
        return sendJson(res, 401, {
          error:
            'ปฏิเสธ Webhook: ยังไม่ได้ตั้งค่า Channel Secret ใน .env และไม่ได้ส่ง X-Mock-Webhook: true สำหรับโหมดทดสอบในเครื่อง',
        });
      }

      let payload = {};
      if (rawBody.trim()) {
        try {
          payload = JSON.parse(rawBody);
        } catch {
          return sendJson(res, 400, { error: 'รูปแบบ Webhook JSON ไม่ถูกต้อง' });
        }
      }

      const rawEvents = Array.isArray(payload.events) ? payload.events : [];
      const summarizedEvents = rawEvents.slice(0, 20).map((ev) => ({
        type: String(ev?.type || 'unknown'),
        messageType: ev?.message?.type ? String(ev.message.type) : null,
        postbackData:
          typeof ev?.postback?.data === 'string' ? ev.postback.data.slice(0, 80) : null,
        sourceType: ev?.source?.type ? String(ev.source.type) : 'user',
        timestamp: ev?.timestamp || Date.now(),
      }));

      const eventTypesLabel =
        summarizedEvents.length > 0
          ? summarizedEvents.map((e) => e.type).join(', ')
          : 'verify_empty';

      const log = appendLineLog({
        direction: 'inbound',
        mode: verificationMode === 'mock_header' ? 'mock' : 'verified',
        deliveryStatus: 'received',
        eventType: 'webhook',
        clinicSlug: slug,
        clinicName: clinic.name,
        orderId: null,
        orderStatus: null,
        targetPreview: `/api/line/webhook/${slug}`,
        summary: `รับ Webhook (${summarizedEvents.length} event: ${eventTypesLabel})`,
        events: summarizedEvents,
        verificationMode,
        triggerSource: verificationMode === 'mock_header' ? 'mock_webhook_test' : 'line_webhook',
      });

      return sendJson(res, 200, {
        ok: true,
        clinicSlug: slug,
        verificationMode,
        receivedCount: summarizedEvents.length,
        events: summarizedEvents,
        log,
      });
    }

    if (pathname === '/api/line/preview' && req.method === 'POST') {
      const body = await readBody(req);
      const slug = String(body.clinicSlug || '').trim();
      const clinics = readClinics();
      const clinic = clinics.find((c) => c.slug === slug);
      if (!clinic) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิกนี้' });
      }

      const eventType =
        body.eventType === 'order_status_updated' ? 'order_status_updated' : 'order_created';
      const orders = readOrders();
      const order = resolvePreviewOrder(clinic, orders, body.orderId);
      const appBaseUrl = `http://${HOST}:${PORT}`;

      const built =
        eventType === 'order_status_updated'
          ? buildOrderStatusUpdatedFlex(order, clinic, appBaseUrl)
          : buildOrderCreatedFlex(order, clinic, appBaseUrl);

      return sendJson(res, 200, {
        clinicSlug: slug,
        eventType,
        orderId: order.id,
        orderStatus: order.status,
        targetPreview: clinic.lineOaHandle || `@demo-${slug} (จำลองในเครื่อง)`,
        altText: built.altText,
        fallbackText: built.fallbackText,
        flexMessage: built.flexMessage,
        envStatus: getClinicLineEnvStatus(slug),
      });
    }

    if (pathname === '/api/line/test-dispatch' && req.method === 'POST') {
      const body = await readBody(req);
      const slug = String(body.clinicSlug || '').trim();
      const clinics = readClinics();
      const clinic = clinics.find((c) => c.slug === slug);
      if (!clinic) {
        return sendJson(res, 404, { error: 'ไม่พบร้านคลินิกนี้' });
      }

      const eventType =
        body.eventType === 'order_status_updated' ? 'order_status_updated' : 'order_created';
      const orders = readOrders();
      const order = resolvePreviewOrder(clinic, orders, body.orderId);
      const appBaseUrl = `http://${HOST}:${PORT}`;

      // Dry-run locally only (forceMock: true guarantees zero outbound network calls)
      const dispatch = await dispatchClinicLineNotification(clinic, {
        eventType,
        order,
        appBaseUrl,
        forceMock: true,
        triggerSource: 'manual_test_dispatch',
      });

      return sendJson(res, 200, {
        dispatch,
        logs: readLineLogs(slug).slice(0, 15),
      });
    }

    if (pathname === '/api/line/logs' && req.method === 'GET') {
      const clinicSlug = url.searchParams.get('clinicSlug') || undefined;
      const logs = readLineLogs(clinicSlug).slice(0, 20);
      const envStatus = clinicSlug ? getClinicLineEnvStatus(clinicSlug) : null;
      return sendJson(res, 200, { logs, envStatus });
    }

    if (pathname === '/api/line/logs/reset' && req.method === 'POST') {
      resetLineLogs();
      return sendJson(res, 200, { ok: true, logs: [] });
    }

    if (pathname === '/api/reset' && req.method === 'POST') {
      const catalog = loadCatalog();
      const seed = buildSeedOrders(catalog);
      writeOrders(seed);
      return sendJson(res, 200, { ok: true, orders: seed });
    }

    if (pathname.startsWith('/uploads/') && req.method === 'GET') {
      return serveUploadedFile(res, pathname);
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route not found' });
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

ensureClinicsFile();
ensureOrdersFile();
server.listen(PORT, HOST, () => {
  console.log(`ATGG Lab Order Prototype running at http://${HOST}:${PORT}`);
});
