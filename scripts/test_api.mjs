import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3456';

async function run() {
  // 1. Health & HTML
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
  assert.equal(health.ok, true, 'health check failed');

  const html = await fetch(`${BASE}/`).then((r) => r.text());
  assert.ok(html.includes('ATGG Lab Order'), 'index.html missing title');

  // 2. Catalog integrity (41 active items, exact Excel prices)
  const catalog = await fetch(`${BASE}/api/catalog`).then((r) => r.json());
  assert.equal(catalog.items.length, 41, 'expected 41 active catalog items');
  const h09 = catalog.items.find((i) => i.code === 'ATG-H09');
  assert.equal(h09.price, 7500, 'ATG-H09 price must match Excel (7500)');
  const k04 = catalog.items.find((i) => i.code === 'ATG-K04');
  assert.equal(k04.price, 3999, 'ATG-K04 LINE Shop price must match Excel (3999)');
  const g05 = catalog.items.find((i) => i.code === 'ATG-G05');
  assert.equal(g05.price, 14900, 'ATG-G05 catalog price must remain unchanged (14900)');
  const g06 = catalog.items.find((i) => i.code === 'ATG-G06');
  assert.equal(g06.price, 20000, 'ATG-G06 catalog price must remain unchanged (20000)');

  // 3. Reset to clean seed
  const reset = await fetch(`${BASE}/api/reset`, { method: 'POST' }).then((r) => r.json());
  assert.equal(reset.orders.length, 3, 'expected 3 seed orders');

  // 4. Reject accidental 13-digit national ID in note
  const badRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicId: 'CLN-DEMO-01',
      clinicName: 'คลินิกทดสอบ (สมมติ)',
      deliveryAddress: '123 ถนนทดสอบ',
      note: 'เลขบัตร 1100500123456',
      items: [{ code: 'ATG-H01', quantity: 1 }],
    }),
  });
  assert.equal(badRes.status, 400, 'should block 13-digit ID in note');

  // 4b. Reject price-held items (ATG-G05 & ATG-G06) from priceHoldConfig.json
  const holdConfig = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../src/data/priceHoldConfig.json'), 'utf-8')
  );
  assert.deepEqual(
    holdConfig.heldCodes,
    ['ATG-G05', 'ATG-G06'],
    'priceHoldConfig.json must list ATG-G05 and ATG-G06'
  );
  assert.equal(holdConfig.badgeLabel, 'รอยืนยันราคา');

  for (const heldCode of ['ATG-G05', 'ATG-G06']) {
    const holdRes = await fetch(`${BASE}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clinicId: 'CLN-DEMO-01',
        clinicName: 'คลินิกทดสอบ (สมมติ)',
        deliveryAddress: '123 ถนนทดสอบ',
        note: `ทดสอบสั่ง ${heldCode}`,
        items: [{ code: heldCode, quantity: 1 }],
      }),
    });
    assert.equal(holdRes.status, 400, `should reject price-held item ${heldCode}`);
    const holdBody = await holdRes.json();
    assert.equal(holdBody.code, 'PRICE_HOLD', `expected PRICE_HOLD error code for ${heldCode}`);
    assert.equal(holdBody.heldCode, heldCode);
    assert.ok(
      String(holdBody.error || '').includes('รอยืนยันราคา'),
      `error message for ${heldCode} should mention รอยืนยันราคา`
    );
  }

  // Mixed cart containing normal item + held item must also be rejected
  const mixedHoldRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicId: 'CLN-DEMO-01',
      clinicName: 'คลินิกทดสอบ (สมมติ)',
      deliveryAddress: '123 ถนนทดสอบ',
      items: [
        { code: 'ATG-H01', quantity: 1 },
        { code: 'ATG-G05', quantity: 1 },
      ],
    }),
  });
  assert.equal(mixedHoldRes.status, 400, 'should reject mixed order containing held item ATG-G05');

  // 5. Create order
  const createRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicId: 'CLN-DEMO-01',
      clinicName: 'คลินิกความงาม ลุมพินี เวลเนส (สมมติ)',
      clinicType: 'ความงาม / ชะลอวัย',
      staffName: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
      contactPhone: '02-000-0101 (เบอร์สมมติ)',
      deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ',
      note: 'ส่งรอบเช้า (ทดสอบอัตโนมัติ)',
      items: [
        { code: 'ATG-H01', quantity: 2 },
        { code: 'ATG-W03', quantity: 1 },
      ],
    }),
  });
  assert.equal(createRes.status, 201, 'order creation failed');
  const { order } = await createRes.json();
  assert.equal(order.totalKits, 3);
  assert.equal(order.referenceTotal, 650 * 2 + 2490);
  assert.equal(order.status, 'pending_review');

  // 6. Admin updates status
  const patchRes = await fetch(`${BASE}/api/orders/${encodeURIComponent(order.id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: 'confirmed',
      note: 'ตรวจคำสั่งครบถ้วน ยืนยันแล้ว',
      updatedBy: 'Sales Admin ATGG (สมมติ)',
    }),
  });
  assert.equal(patchRes.status, 200, 'status update failed');
  const { order: updated } = await patchRes.json();
  assert.equal(updated.status, 'confirmed');
  assert.equal(updated.statusHistory.length, 2);

  // 7. Verify all 37 mapped product images are served as image/jpeg
  const manifest = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../src/data/productImages.json'), 'utf-8')
  );
  const withImage = Object.entries(manifest.items).filter(([, entry]) => Boolean(entry.image));
  const withoutImage = Object.entries(manifest.items).filter(([, entry]) => !entry.image);
  assert.equal(withImage.length, 37, 'expected 37 items with images');
  assert.equal(withoutImage.length, 4, 'expected 4 items without images');

  for (const [code, entry] of withImage) {
    const imgRes = await fetch(`${BASE}${entry.image}`);
    assert.equal(imgRes.status, 200, `image ${code} failed with HTTP ${imgRes.status}`);
    assert.ok(
      (imgRes.headers.get('content-type') || '').includes('image/jpeg'),
      `image ${code} wrong content-type`
    );
  }

  // 8. Reset back to clean 3 seed orders after test
  await fetch(`${BASE}/api/reset`, { method: 'POST' });

  console.log('ALL API TESTS PASSED (9/9, including price-hold ATG-G05/ATG-G06 & 37/37 product images)');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
