import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyLineSignature } from '../server/lineMessaging.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3456';

// 1x1 transparent PNG (base64) for local upload endpoint test
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function testLiveHmacWebhookEndpoint() {
  const testPort = 3459;
  const ephemeralSecret = `ephemeral_test_secret_${Date.now()}`;
  const serverPath = path.resolve(__dirname, '../server/index.mjs');

  const child = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      PORT: String(testPort),
      HOST: '127.0.0.1',
      LINE_CHANNEL_SECRET: ephemeralSecret,
      LINE_LIVE_SEND_ENABLED: 'false',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    // Wait until ephemeral server responds to /api/health
    let ready = false;
    for (let i = 0; i < 30; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${testPort}/api/health`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(ready, true, 'ephemeral HMAC test server failed to start');

    const rawWebhookPayload = JSON.stringify({
      destination: 'U_TEST_DEST',
      events: [
        { type: 'follow', timestamp: Date.now(), source: { type: 'user', userId: 'U_TEST' } },
      ],
    });

    const validSig = crypto
      .createHmac('sha256', ephemeralSecret)
      .update(rawWebhookPayload)
      .digest('base64');

    // Valid signature -> 200 OK
    const okRes = await fetch(
      `http://127.0.0.1:${testPort}/api/line/webhook/lumpini-wellness`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Line-Signature': validSig,
        },
        body: rawWebhookPayload,
      }
    );
    assert.equal(okRes.status, 200, 'valid HMAC webhook signature should return 200');
    const okJson = await okRes.json();
    assert.equal(okJson.verificationMode, 'hmac_verified');
    assert.equal(okJson.receivedCount, 1);

    // Invalid signature -> 401 Unauthorized
    const badRes = await fetch(
      `http://127.0.0.1:${testPort}/api/line/webhook/lumpini-wellness`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Line-Signature': 'aW52YWxpZF9zaWduYXR1cmVfMTIzNDU=',
        },
        body: rawWebhookPayload,
      }
    );
    assert.equal(badRes.status, 401, 'invalid HMAC webhook signature must return 401');
  } finally {
    child.kill('SIGTERM');
  }
}

async function run() {
  // 1. Health & HTML
  const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
  assert.equal(health.ok, true, 'health check failed');

  const html = await fetch(`${BASE}/`).then((r) => r.text());
  assert.ok(html.includes('ATGG Lab Order'), 'index.html missing title');

  // 2. Catalog integrity (41 active items, exact Excel prices — NEVER modified)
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

  // 3. Reset orders, clinics & LINE logs to clean seed
  const reset = await fetch(`${BASE}/api/reset`, { method: 'POST' }).then((r) => r.json());
  assert.equal(reset.orders.length, 9, 'expected 9 multi-branch seed orders');
  const seededClinicIds = new Set(reset.orders.map((o) => o.clinicId));
  assert.equal(seededClinicIds.size, 3, 'seed orders must span all 3 mock clinics');
  assert.ok(
    reset.orders.some((o) => o.status === 'cancelled'),
    'seed orders should include a cancelled order for dashboard filter testing'
  );
  assert.ok(
    reset.orders.every((o) => typeof o.clinicTotal === 'number' && typeof o.referenceTotal === 'number'),
    'every seed order must have numeric clinicTotal and referenceTotal'
  );

  const resetClinics = await fetch(`${BASE}/api/clinics/reset`, { method: 'POST' }).then((r) =>
    r.json()
  );
  assert.equal(resetClinics.clinics.length, 3, 'expected 3 seed clinics');
  await fetch(`${BASE}/api/line/logs/reset`, { method: 'POST' });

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
        clinicSlug: 'lumpini-wellness',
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
      clinicId: 'CLN-DEMO-02',
      clinicSlug: 'sathorn-care',
      clinicName: 'คลินิกสูตินรีเวช สาทรแคร์ (สมมติ)',
      deliveryAddress: '99/9 ถนนทดสอบ',
      items: [
        { code: 'ATG-H01', quantity: 1 },
        { code: 'ATG-G05', quantity: 1 },
      ],
    }),
  });
  assert.equal(mixedHoldRes.status, 400, 'should reject mixed order containing held item ATG-G05');

  // 5. Create order (verifies both catalog referenceTotal and clinicTotal)
  const createRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicId: 'CLN-DEMO-01',
      clinicSlug: 'lumpini-wellness',
      clinicName: 'คลินิกความงาม ลุมพินี เวลเนส (สมมติ)',
      clinicType: 'ความงาม / ชะลอวัย',
      staffName: 'คุณพิมพ์ชนก ใจดี (สมมติ)',
      contactPhone: '02-000-0101 (เบอร์สมมติ)',
      deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ',
      note: 'ส่งรอบเช้า (ทดสอบอัตโนมัติ-ห้ามหลุดเข้าFlex)',
      paymentMethod: 'promptpay_mock',
      slipSimulated: true,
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
  assert.equal(order.clinicTotal, 890 * 2 + 2990);
  assert.equal(order.paymentMethod, 'promptpay_mock');
  assert.equal(order.slipSimulated, true);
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

  // 8. Clinic Storefront API: GET /api/clinics & GET /api/clinics/:slug
  const clinicsList = await fetch(`${BASE}/api/clinics`).then((r) => r.json());
  assert.equal(clinicsList.clinics.length, 3, 'expected 3 clinics from GET /api/clinics');

  const clinicDetail = await fetch(`${BASE}/api/clinics/lumpini-wellness`).then((r) => r.json());
  assert.equal(clinicDetail.clinic.slug, 'lumpini-wellness');
  assert.equal(clinicDetail.clinic.promptPayEnabled, true);

  // 9. Clinic Storefront API: PATCH /api/clinics/:slug
  const badUrlRes = await fetch(`${BASE}/api/clinics/lumpini-wellness`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lineOaUrl: 'javascript:alert(1)' }),
  });
  assert.equal(badUrlRes.status, 400, 'should block unsafe javascript: LINE OA URL');

  const patchClinicRes = await fetch(`${BASE}/api/clinics/lumpini-wellness`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'คลินิกลุมพินี พรีเมียม (ทดสอบอัตโนมัติ)',
      lineOaUrl: 'https://line.me/R/ti/p/@demo-lumpini-test',
      lineOaHandle: '@demo-lumpini-test',
      lineMessagingWebhookReady: true,
      promptPayEnabled: true,
      promptPayId: '089-999-0101',
      linePayEnabled: true,
      linePayMode: 'gateway_omise',
      pricingOverrides: {
        'ATG-H09': { enabled: true, clinicPrice: 9200 },
        'ATG-K04': { enabled: false, clinicPrice: null },
      },
    }),
  });
  assert.equal(patchClinicRes.status, 200, 'PATCH /api/clinics/:slug failed');
  const { clinic: patchedClinic } = await patchClinicRes.json();
  assert.equal(patchedClinic.name, 'คลินิกลุมพินี พรีเมียม (ทดสอบอัตโนมัติ)');
  assert.equal(patchedClinic.lineMessagingWebhookReady, true);
  assert.equal(patchedClinic.pricingOverrides['ATG-H09'].clinicPrice, 9200);
  assert.equal(patchedClinic.pricingOverrides['ATG-K04'].enabled, false);

  // Verify catalog.json reference prices are STILL untouched!
  const catalogAfter = await fetch(`${BASE}/api/catalog`).then((r) => r.json());
  const h09After = catalogAfter.items.find((i) => i.code === 'ATG-H09');
  assert.equal(h09After.price, 7500, 'catalog.json ATG-H09 reference price must remain 7500');

  // 10. Clinic Storefront Upload API: POST /api/clinics/:slug/upload & serve /uploads/*
  const badUploadRes = await fetch(`${BASE}/api/clinics/lumpini-wellness/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'logo',
      dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    }),
  });
  assert.equal(badUploadRes.status, 400, 'should block SVG upload');

  const uploadRes = await fetch(`${BASE}/api/clinics/lumpini-wellness/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'cover',
      filename: 'demo-cover.png',
      dataUrl: TINY_PNG_DATA_URL,
    }),
  });
  assert.equal(uploadRes.status, 201, 'cover image upload failed');
  const uploaded = await uploadRes.json();
  assert.ok(uploaded.url.startsWith('/uploads/'), 'uploaded URL must start with /uploads/');
  assert.equal(uploaded.clinic.coverUrl, uploaded.url);

  const servedImg = await fetch(`${BASE}${uploaded.url}`);
  assert.equal(servedImg.status, 200, 'uploaded cover image could not be fetched');
  assert.ok(
    (servedImg.headers.get('content-type') || '').includes('image/png'),
    'uploaded image content-type should be image/png'
  );

  const uploadedFilePath = path.resolve(
    __dirname,
    '../data/uploads',
    path.basename(uploaded.url)
  );
  if (fs.existsSync(uploadedFilePath)) {
    fs.unlinkSync(uploadedFilePath);
  }

  // 11. LINE OA HMAC-SHA256 verification (unit + live HTTP 200/401)
  const sampleBody = '{"events":[{"type":"follow"}]}';
  const unitSecret = 'unit_test_channel_secret';
  const unitSig = crypto.createHmac('sha256', unitSecret).update(sampleBody).digest('base64');
  assert.equal(verifyLineSignature(sampleBody, unitSig, unitSecret), true);
  assert.equal(verifyLineSignature(sampleBody, 'wrong_sig', unitSecret), false);
  assert.equal(verifyLineSignature(`${sampleBody} `, unitSig, unitSecret), false);
  await testLiveHmacWebhookEndpoint();

  // 12. LINE OA Mock Webhook (rejects unauthorized without header, accepts X-Mock-Webhook: true)
  const unauthWebhook = await fetch(`${BASE}/api/line/webhook/lumpini-wellness`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ events: [{ type: 'follow' }] }),
  });
  assert.equal(unauthWebhook.status, 401, 'webhook without signature or mock header must return 401');

  const mockWebhookRes = await fetch(`${BASE}/api/line/webhook/lumpini-wellness`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Mock-Webhook': 'true',
    },
    body: JSON.stringify({
      events: [
        { type: 'follow', timestamp: Date.now(), source: { type: 'user', userId: 'U_MOCK' } },
        {
          type: 'message',
          timestamp: Date.now(),
          source: { type: 'user', userId: 'U_MOCK' },
          message: { type: 'text', text: 'สวัสดี' },
        },
        {
          type: 'postback',
          timestamp: Date.now(),
          source: { type: 'user', userId: 'U_MOCK' },
          postback: { data: 'action=orders' },
        },
      ],
    }),
  });
  assert.equal(mockWebhookRes.status, 200, 'mock webhook should return 200');
  const mockWebhookJson = await mockWebhookRes.json();
  assert.equal(mockWebhookJson.receivedCount, 3);

  // 13. LINE Flex Message Preview + PDPA Payload Audit
  const previewCreatedRes = await fetch(`${BASE}/api/line/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      orderId: order.id,
      eventType: 'order_created',
    }),
  });
  assert.equal(previewCreatedRes.status, 200, 'Flex order_created preview failed');
  const previewCreated = await previewCreatedRes.json();
  assert.equal(previewCreated.flexMessage.type, 'flex');
  assert.equal(previewCreated.flexMessage.contents.type, 'bubble');
  const createdSerialized = JSON.stringify(previewCreated.flexMessage);
  assert.ok(createdSerialized.includes(order.id), 'Flex must contain order ID');
  assert.ok(
    !createdSerialized.includes('ทดสอบอัตโนมัติ-ห้ามหลุดเข้าFlex'),
    'PDPA guard: raw order.note must NEVER leak into Flex Message'
  );
  assert.ok(!/\b\d{13}\b/.test(createdSerialized), 'PDPA guard: no 13-digit ID allowed in Flex');

  // Preview a result_sent_to_doctor order -> must include explicit PDPA result notice
  const previewResultRes = await fetch(`${BASE}/api/line/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      orderId: 'ATGG-6912-0004',
      eventType: 'order_status_updated',
    }),
  });
  assert.equal(previewResultRes.status, 200, 'Flex order_status_updated preview failed');
  const previewResult = await previewResultRes.json();
  const resultSerialized = JSON.stringify(previewResult.flexMessage);
  assert.ok(
    resultSerialized.includes('ATGenes ส่งผลถึงแพทย์โดยตรง ไม่มีไฟล์ผลตรวจในแชทนี้'),
    'result_sent_to_doctor Flex must include PDPA no-result-file notice'
  );

  // 14. LINE Test Dispatch (dry-run mock) & Auto-dispatch on Order Create/Status Update
  const testDispatchRes = await fetch(`${BASE}/api/line/test-dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      orderId: order.id,
      eventType: 'order_created',
    }),
  });
  assert.equal(testDispatchRes.status, 200, 'test-dispatch failed');
  const testDispatchJson = await testDispatchRes.json();
  assert.equal(testDispatchJson.dispatch.status, 'simulated');
  assert.equal(testDispatchJson.dispatch.mode, 'mock');

  // Since lumpini-wellness has lineMessagingWebhookReady=true (set in step 9),
  // creating an order + updating status must auto-log mock dispatches!
  const autoOrderRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicId: 'CLN-DEMO-01',
      clinicSlug: 'lumpini-wellness',
      clinicName: 'คลินิกลุมพินี พรีเมียม (ทดสอบอัตโนมัติ)',
      deliveryAddress: 'อาคารตัวอย่าง ชั้น 3 ถ.วิทยุ',
      items: [{ code: 'ATG-H01', quantity: 1 }],
    }),
  });
  assert.equal(autoOrderRes.status, 201);
  const autoOrderJson = await autoOrderRes.json();
  assert.equal(autoOrderJson.lineDispatch?.status, 'simulated');

  const autoStatusRes = await fetch(
    `${BASE}/api/orders/${encodeURIComponent(autoOrderJson.order.id)}/status`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'result_sent_to_doctor', note: 'ส่งผลถึงแพทย์แล้ว' }),
    }
  );
  assert.equal(autoStatusRes.status, 200);
  const autoStatusJson = await autoStatusRes.json();
  assert.equal(autoStatusJson.lineDispatch?.status, 'simulated');

  const logsRes = await fetch(`${BASE}/api/line/logs?clinicSlug=lumpini-wellness`).then((r) =>
    r.json()
  );
  assert.ok(logsRes.logs.length >= 4, 'expected webhook + manual + auto dispatch logs');
  assert.equal(logsRes.envStatus.liveSendEnabled, false);

  // 15. Embedded Lab Advisor API tests (rules-only, red flags, consult-only no price/buy, referral confirm lock, no disk write)
  await fetch(`${BASE}/api/advisor/referrals/reset`, { method: 'POST' });

  const advisorStatus = await fetch(`${BASE}/api/advisor/status`).then((r) => r.json());
  assert.equal(advisorStatus.advisorEnabled, true);
  assert.equal(advisorStatus.engineMode, 'rules-only');
  assert.equal(advisorStatus.medicalReviewStatus, 'รอแพทย์ตรวจ');
  assert.deepEqual(advisorStatus.heldCodes, ['ATG-G05', 'ATG-G06']);

  // 15a. Consent + 18+ gate enforced
  const noConsentRes = await fetch(`${BASE}/api/advisor/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      intake: { consented: false, age18Confirmed: false, goals: ['general_checkup'] },
    }),
  });
  assert.equal(noConsentRes.status, 400, 'advisor must require consent + 18+');

  // 15b. Red Flags (medical emergency 1669, self-harm 1323, pregnancy emergency)
  const rfMed = await fetch(`${BASE}/api/advisor/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      intake: {
        consented: true,
        age18Confirmed: true,
        sex: 'male',
        ageGroup: '50-59',
        goals: ['general_checkup'],
        redFlagsSelected: ['chest_pain'],
      },
    }),
  }).then((r) => r.json());
  assert.equal(rfMed.step, 'red_flag_stop');
  assert.deepEqual(rfMed.recommendations, []);
  assert.ok(
    rfMed.redFlagAlert.messages.includes(
      'อาการที่แจ้งอาจเป็นเหตุฉุกเฉิน โปรดหยุดใช้แชตนี้ แล้วโทร 1669 หรือไปห้องฉุกเฉินใกล้ที่สุดทันที อย่ารอผลตรวจ'
    ),
    'medical red flag must return exact verbatim 1669 message'
  );

  const rfSelfHarm = await fetch(`${BASE}/api/advisor/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      intake: {
        consented: true,
        age18Confirmed: true,
        sex: 'female',
        ageGroup: '30-39',
        goals: ['general_checkup'],
        redFlagsSelected: ['self_harm'],
      },
    }),
  }).then((r) => r.json());
  assert.equal(rfSelfHarm.step, 'red_flag_stop');
  assert.deepEqual(rfSelfHarm.recommendations, []);
  assert.ok(
    rfSelfHarm.redFlagAlert.messages.includes(
      'คุณไม่จำเป็นต้องเผชิญเรื่องนี้คนเดียว หากอาจเกิดอันตรายตอนนี้ โทร 1669 และอยู่กับคนที่ไว้ใจ หรือโทรสายด่วนสุขภาพจิต 1323'
    ),
    'self-harm red flag must return exact verbatim 1323 message'
  );

  // 15c. Consult-only items (genetic G05/G04 & tumor markers T01-T05) -> NO price, NO direct order, NEVER ประหยัด
  const consultEval = await fetch(`${BASE}/api/advisor/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      intake: {
        consented: true,
        age18Confirmed: true,
        sex: 'female',
        ageGroup: '30-39',
        goals: ['cancer_family'],
        symptoms: ['none'],
        familyHistory: ['breast_ovarian_cancer'],
        pregnancy: 'no',
        budgetBaht: 5000,
        preference: 'economy',
      },
    }),
  }).then((r) => r.json());
  assert.equal(consultEval.step, 'result');
  assert.ok(consultEval.recommendations.length > 0);
  for (const rec of consultEval.recommendations) {
    assert.equal(rec.requiresDoctorConsultOnly, true, `${rec.code} must be consult-only`);
    assert.equal(rec.displayPrice, null, `consult-only ${rec.code} must NOT show price`);
    assert.equal(rec.canDirectOrder, false, `consult-only ${rec.code} must NOT allow direct order`);
    assert.equal(rec.eligibleForClinicOrder, false, `consult-only ${rec.code} must NOT be eligible for direct order`);
    assert.notEqual(rec.tierLabel, 'ประหยัด', `tumor marker/genetic ${rec.code} must never be labeled ประหยัด`);
  }
  const g05Rec = consultEval.recommendations.find((r) => r.code === 'ATG-G05');
  assert.ok(g05Rec, 'expected ATG-G05 in cancer_family evaluation');
  assert.equal(g05Rec.priceHold, true);
  assert.equal(g05Rec.tierLabel, 'รอยืนยันราคา');
  assert.equal(g05Rec.overBudgetBy, 0);

  // 15d. Referral flow: must wait for clinic confirmation before creating order, and still blocks G05/G06 & consult-only
  const generalEval = await fetch(`${BASE}/api/advisor/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      intake: {
        consented: true,
        age18Confirmed: true,
        sex: 'female',
        ageGroup: '30-39',
        goals: ['general_checkup'],
        symptoms: ['none'],
        familyHistory: ['none'],
        pregnancy: 'no',
        budgetBaht: 5000,
        preference: 'balanced',
      },
    }),
  }).then((r) => r.json());
  assert.equal(generalEval.step, 'result');
  assert.ok(
    !generalEval.recommendations.some((r) => r.category === 'สารบ่งชี้มะเร็ง'),
    'general checkup must never recommend tumor markers'
  );
  assert.ok(
    generalEval.recommendations.every((r) => r.canDirectOrder === false),
    'advisor result must never allow direct ordering'
  );

  const createRefRes = await fetch(`${BASE}/api/advisor/referrals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clinicSlug: 'lumpini-wellness',
      recommendations: generalEval.recommendations,
      budgetNote: generalEval.budgetNote,
      doctorSummary: generalEval.doctorSummary,
    }),
  });
  assert.equal(createRefRes.status, 201, 'creating advisor referral draft failed');
  const { referral } = await createRefRes.json();
  assert.equal(referral.status, 'pending_clinic_review');

  // Cannot create order BEFORE clinic confirms!
  const unconfirmedOrderRes = await fetch(
    `${BASE}/api/advisor/referrals/${encodeURIComponent(referral.id)}/create-order`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffName: 'ทดสอบยังไม่ยืนยัน' }),
    }
  );
  assert.equal(unconfirmedOrderRes.status, 400, 'unconfirmed referral must NOT create order');
  const unconfirmedBody = await unconfirmedOrderRes.json();
  assert.equal(unconfirmedBody.code, 'REFERRAL_NOT_CONFIRMED');

  // Clinic confirms referral -> now eligible order creation succeeds
  const confirmRefRes = await fetch(
    `${BASE}/api/advisor/referrals/${encodeURIComponent(referral.id)}/confirm`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviewedBy: 'แพทย์/เจ้าหน้าที่คลินิก (สมมติ)',
        reviewNote: 'ตรวจสอบและยืนยันใบแนะนำแล้ว',
      }),
    }
  );
  assert.equal(confirmRefRes.status, 200);
  const { referral: confirmedRef } = await confirmRefRes.json();
  assert.equal(confirmedRef.status, 'confirmed');

  // Even after confirm, forcing G05 or T03 into create-order MUST be rejected
  const forceG05Res = await fetch(
    `${BASE}/api/advisor/referrals/${encodeURIComponent(referral.id)}/create-order`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes: ['ATG-G05'] }),
    }
  );
  assert.equal(forceG05Res.status, 400);
  assert.equal((await forceG05Res.json()).code, 'PRICE_HOLD');

  const forceT03Res = await fetch(
    `${BASE}/api/advisor/referrals/${encodeURIComponent(referral.id)}/create-order`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codes: ['ATG-T03'] }),
    }
  );
  assert.equal(forceT03Res.status, 400);
  assert.equal((await forceT03Res.json()).code, 'CONSULT_ONLY');

  // Valid eligible codes create order cleanly
  const convertRes = await fetch(
    `${BASE}/api/advisor/referrals/${encodeURIComponent(referral.id)}/create-order`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ staffName: 'แพทย์/เจ้าหน้าที่คลินิก (สมมติ)' }),
    }
  );
  assert.equal(convertRes.status, 201, 'confirmed eligible referral should create order');
  const convertedData = await convertRes.json();
  assert.equal(convertedData.referral.status, 'converted_to_order');
  assert.ok(convertedData.order.id.startsWith('ATGG-'));

  // 15e. Verify zero advisor/health files written to data/ on disk
  const dataDirFiles = fs.readdirSync(path.resolve(__dirname, '../data'));
  assert.ok(
    !dataDirFiles.some((f) => /advisor|referral|health/i.test(f)),
    `no advisor/health file may be written to disk, found: ${dataDirFiles.join(', ')}`
  );

  // 15f. Verify strikethrough normalPrice is hidden on price-hold items in CatalogView & ItemDetailModal
  const catalogViewSrc = fs.readFileSync(
    path.resolve(__dirname, '../src/components/CatalogView.tsx'),
    'utf-8'
  );
  assert.ok(
    catalogViewSrc.includes('!held &&\n                        item.normalPrice'),
    'CatalogView must hide normalPrice strikethrough when item is price-held'
  );
  const detailViewSrc = fs.readFileSync(
    path.resolve(__dirname, '../src/components/ItemDetailModal.tsx'),
    'utf-8'
  );
  assert.ok(
    detailViewSrc.includes('!held &&\n                  item.normalPrice'),
    'ItemDetailModal must hide normalPrice strikethrough when item is price-held'
  );

  // 16. Reset back to clean seed orders, clinics, logs & referrals after test
  await fetch(`${BASE}/api/reset`, { method: 'POST' });
  await fetch(`${BASE}/api/clinics/reset`, { method: 'POST' });
  await fetch(`${BASE}/api/line/logs/reset`, { method: 'POST' });
  await fetch(`${BASE}/api/advisor/referrals/reset`, { method: 'POST' });

  console.log(
    'ALL API TESTS PASSED (22/22, including embedded Advisor red flags/consult-only/referral-confirm/no-disk-write, price-hold G05/G06 & no strikethrough, 37/37 images, storefront APIs & LINE OA)'
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
