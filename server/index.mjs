import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const CATALOG_PATH = path.join(ROOT_DIR, 'src', 'data', 'catalog.json');
const PRICE_HOLD_CONFIG_PATH = path.join(ROOT_DIR, 'src', 'data', 'priceHoldConfig.json');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ORDERS_PATH = path.join(DATA_DIR, 'orders.json');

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

function buildSeedOrders(catalog) {
  const byCode = new Map(catalog.items.map((item) => [item.code, item]));
  const pick = (code, quantity) => {
    const found = byCode.get(code);
    if (!found) throw new Error(`Missing catalog code in seed: ${code}`);
    return {
      code: found.code,
      nameTh: found.nameTh,
      category: found.category,
      specimen: found.specimen,
      unitPrice: found.price,
      quantity,
      subtotal: found.price * quantity,
    };
  };

  const order1Items = [pick('ATG-H09', 2), pick('ATG-W03', 3)];
  const order2Items = [pick('ATG-G04', 1), pick('ATG-H01', 2)];
  const order3Items = [pick('ATG-C01', 5), pick('ATG-A01', 2)];

  const sumKits = (items) => items.reduce((acc, it) => acc + it.quantity, 0);
  const sumRef = (items) => items.reduce((acc, it) => acc + it.subtotal, 0);

  return [
    {
      id: 'ATGG-6912-0001',
      clinicId: 'CLN-DEMO-01',
      clinicName: 'คลินิกความงาม ลุมพินี เวลเนส (สมมติ)',
      clinicType: 'ความงาม / ชะลอวัย',
      staffName: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
      lineUserId: 'U_MOCK_CLINIC_STAFF_01',
      contactPhone: '02-000-0101 (เบอร์สมมติ)',
      deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ แขวงลุมพินี เขตปทุมวัน กรุงเทพฯ 10330',
      note: 'จัดส่งช่วง 10:00–12:00 น. ขอใบปะหน้าบาร์โค้ดเพิ่ม 5 ใบ (ข้อมูลสมมติ)',
      items: order1Items,
      totalKits: sumKits(order1Items),
      referenceTotal: sumRef(order1Items),
      status: 'shipping_kit',
      createdAt: '2026-12-01T09:15:00+07:00',
      updatedAt: '2026-12-01T13:30:00+07:00',
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: '2026-12-01T09:15:00+07:00',
          updatedBy: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'confirmed',
          updatedAt: '2026-12-01T10:05:00+07:00',
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ตรวจรายการครบถ้วน ออกรหัสเคสแล้ว',
        },
        {
          status: 'shipping_kit',
          updatedAt: '2026-12-01T13:30:00+07:00',
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ส่งมอบชุดเก็บตัวอย่างให้แมสเซ็นเจอร์รอบบ่ายแล้ว',
        },
      ],
    },
    {
      id: 'ATGG-6912-0002',
      clinicId: 'CLN-DEMO-02',
      clinicName: 'คลินิกสูตินรีเวช สาทรแคร์ (สมมติ)',
      clinicType: 'สูตินรีเวช / มีบุตรยาก',
      staffName: 'คุณณัฐพล รักษาการ (สมมติ)',
      lineUserId: 'U_MOCK_CLINIC_STAFF_02',
      contactPhone: '02-000-0202 (เบอร์สมมติ)',
      deliveryAddress: 'เลขที่ 99/9 อาคารสมมติ ถ.สาทรใต้ แขวงยานนาวา เขตสาทร กรุงเทพฯ 10120',
      note: 'ขอหลอด EDTA 3 ml ตามรายการ BRCA1/2 (ข้อมูลสมมติ)',
      items: order2Items,
      totalKits: sumKits(order2Items),
      referenceTotal: sumRef(order2Items),
      status: 'pending_review',
      createdAt: '2026-12-02T09:40:00+07:00',
      updatedAt: '2026-12-02T09:40:00+07:00',
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: '2026-12-02T09:40:00+07:00',
          updatedBy: 'คุณณัฐพล รักษาการ (สมมติ)',
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
      ],
    },
    {
      id: 'ATGG-6912-0003',
      clinicId: 'CLN-DEMO-03',
      clinicName: 'คลินิกเวชกรรม อารีย์ เมดิคอล (สมมติ)',
      clinicType: 'เวชกรรมทั่วไป',
      staffName: 'คุณสุภาวดี สมมติกุล (สมมติ)',
      lineUserId: 'U_MOCK_CLINIC_STAFF_03',
      contactPhone: '02-000-0303 (เบอร์สมมติ)',
      deliveryAddress: 'ซอยอารีย์ตัวอย่าง ถ.พหลโยธิน แขวงสามเสนใน เขตพญาไท กรุงเทพฯ 10400',
      note: 'รับชุดตรวจที่เคาน์เตอร์ชั้น 1 (ข้อมูลสมมติ)',
      items: order3Items,
      totalKits: sumKits(order3Items),
      referenceTotal: sumRef(order3Items),
      status: 'result_sent_to_doctor',
      createdAt: '2026-11-28T10:00:00+07:00',
      updatedAt: '2026-12-01T16:20:00+07:00',
      statusHistory: [
        {
          status: 'pending_review',
          updatedAt: '2026-11-28T10:00:00+07:00',
          updatedBy: 'คุณสุภาวดี สมมติกุล (สมมติ)',
          note: 'คลินิกส่งคำสั่งซื้อชุดตรวจ (ข้อมูลสมมติ)',
        },
        {
          status: 'confirmed',
          updatedAt: '2026-11-28T10:45:00+07:00',
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ยืนยันคำสั่งซื้อแล้ว',
        },
        {
          status: 'kit_delivered',
          updatedAt: '2026-11-28T15:10:00+07:00',
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ส่งมอบชุดตรวจให้คลินิกเรียบร้อย',
        },
        {
          status: 'lab_processing',
          updatedAt: '2026-11-29T11:00:00+07:00',
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes รับตัวอย่างเข้าแล็บแล้ว',
        },
        {
          status: 'result_sent_to_doctor',
          updatedAt: '2026-12-01T16:20:00+07:00',
          updatedBy: 'Sales Admin ATGG (สมมติ)',
          note: 'ATGenes ส่งรายงานผลตรงถึงแพทย์คลินิกแล้ว (ไม่มีไฟล์ผลเก็บใน ATGG)',
        },
      ],
    },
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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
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
      return sendJson(res, 200, { ok: true, mode: 'local-prototype' });
    }

    if (pathname === '/api/catalog' && req.method === 'GET') {
      return sendJson(res, 200, loadCatalog());
    }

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
        validatedItems.push({
          code: found.code,
          nameTh: found.nameTh,
          category: found.category,
          specimen: found.specimen,
          unitPrice: found.price,
          quantity: qty,
          subtotal: found.price * qty,
        });
      }

      const orders = readOrders();
      const nowIso = new Date().toISOString();
      const staffName = String(body.staffName || 'เจ้าหน้าที่คลินิก (สมมติ)').trim();
      const newOrder = {
        id: generateNextOrderId(orders),
        clinicId: String(body.clinicId || 'CLN-DEMO-01'),
        clinicName: String(body.clinicName).trim(),
        clinicType: String(body.clinicType || 'คลินิกทั่วไป'),
        staffName,
        lineUserId: String(body.lineUserId || 'U_MOCK_CLINIC_STAFF'),
        contactPhone: String(body.contactPhone || '').trim(),
        deliveryAddress: String(body.deliveryAddress).trim(),
        note: noteText,
        items: validatedItems,
        totalKits: validatedItems.reduce((sum, it) => sum + it.quantity, 0),
        referenceTotal: validatedItems.reduce((sum, it) => sum + it.subtotal, 0),
        status: 'pending_review',
        createdAt: nowIso,
        updatedAt: nowIso,
        statusHistory: [
          {
            status: 'pending_review',
            updatedAt: nowIso,
            updatedBy: staffName,
            note: 'คลินิกส่งคำสั่งซื้อชุดตรวจผ่านต้นแบบ LINE MINI App',
          },
        ],
      };

      orders.unshift(newOrder);
      writeOrders(orders);
      return sendJson(res, 201, { order: newOrder });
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
      return sendJson(res, 200, { order: orders[idx] });
    }

    if (pathname === '/api/reset' && req.method === 'POST') {
      const catalog = loadCatalog();
      const seed = buildSeedOrders(catalog);
      writeOrders(seed);
      return sendJson(res, 200, { ok: true, orders: seed });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route not found' });
    }

    return serveStatic(req, res, pathname);
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

ensureOrdersFile();
server.listen(PORT, HOST, () => {
  console.log(`ATGG Lab Order Prototype running at http://${HOST}:${PORT}`);
});
