import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LOG_PATH = path.join(DATA_DIR, 'line-dispatch-log.json');
const MAX_LOGS = 100;

const STATUS_LABELS = {
  pending_review: { label: 'รอ ATGG ตรวจสอบ', color: '#B45309' },
  confirmed: { label: 'ยืนยันคำสั่งซื้อแล้ว', color: '#0F766E' },
  shipping_kit: { label: 'กำลังจัดส่งชุดตรวจ', color: '#1D4ED8' },
  kit_delivered: { label: 'ส่งมอบชุดตรวจแล้ว', color: '#4338CA' },
  lab_processing: { label: 'ATGenes รับตัวอย่าง / กำลังตรวจ', color: '#7E22CE' },
  result_sent_to_doctor: { label: 'ออกผลแล้ว (ส่งแพทย์โดยตรง)', color: '#15803D' },
  cancelled: { label: 'ยกเลิกคำสั่งซื้อ', color: '#B91C1C' },
};

const PAYMENT_LABELS = {
  promptpay_mock: 'PromptPay QR (ต้นแบบ)',
  linepay_mock: 'LINE Pay Thailand (ต้นแบบ)',
  b2b_invoice_mock: 'วางบิล B2B กับ ATGG',
};

const PDPA_RESULT_NOTICE = 'ATGenes ส่งผลถึงแพทย์โดยตรง ไม่มีไฟล์ผลตรวจในแชทนี้';

function formatBaht(amount) {
  return `${Number(amount || 0).toLocaleString('th-TH')} บาท`;
}

function formatThaiDateTime(iso) {
  const d = new Date(iso || Date.now());
  if (Number.isNaN(d.getTime())) return '-';
  try {
    return new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      day: 'numeric',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

/**
 * Strips any accidental 13-digit Thai national ID numbers from free-text admin status notes
 * before embedding into LINE notifications (defense-in-depth for PDPA).
 */
function sanitizePdpaSafeText(text, fallback = '-') {
  const raw = String(text || '').trim();
  if (!raw) return fallback;
  const cleaned = raw.replace(/\b\d[\d-\s]{11,16}\d\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    return digits.length === 13 ? '[ตัดเลข 13 หลักออกตาม PDPA]' : match;
  });
  return cleaned.slice(0, 140);
}

export function slugToEnvKey(slug) {
  return String(slug || 'DEFAULT')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'DEFAULT';
}

export function resolveClinicChannelSecret(slug) {
  const key = slugToEnvKey(slug);
  return (
    process.env[`LINE_OA_CHANNEL_SECRET_${key}`] ||
    process.env.LINE_CHANNEL_SECRET ||
    ''
  );
}

function resolveClinicAccessToken(slug) {
  const key = slugToEnvKey(slug);
  return (
    process.env[`LINE_OA_ACCESS_TOKEN_${key}`] ||
    process.env.LINE_CHANNEL_ACCESS_TOKEN ||
    ''
  );
}

function resolveClinicTargetId(slug) {
  const key = slugToEnvKey(slug);
  return (
    process.env[`LINE_OA_TARGET_ID_${key}`] ||
    process.env.LINE_DEFAULT_TARGET_ID ||
    ''
  );
}

export function getClinicLineEnvStatus(slug) {
  const envKey = slugToEnvKey(slug);
  const secretEnvName = `LINE_OA_CHANNEL_SECRET_${envKey}`;
  const tokenEnvName = `LINE_OA_ACCESS_TOKEN_${envKey}`;
  const targetEnvName = `LINE_OA_TARGET_ID_${envKey}`;

  return {
    envKey,
    secretEnvName,
    tokenEnvName,
    targetEnvName,
    hasSecret: Boolean(resolveClinicChannelSecret(slug)),
    hasToken: Boolean(resolveClinicAccessToken(slug)),
    hasTargetId: Boolean(resolveClinicTargetId(slug)),
    liveSendEnabled: process.env.LINE_LIVE_SEND_ENABLED === 'true',
  };
}

/**
 * Verifies X-Line-Signature header using HMAC-SHA256 + timingSafeEqual.
 */
export function verifyLineSignature(rawBody, signatureHeader, channelSecret) {
  if (!channelSecret || typeof signatureHeader !== 'string' || !signatureHeader.trim()) {
    return false;
  }
  const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ''), 'utf-8');
  const expectedBase64 = crypto
    .createHmac('sha256', String(channelSecret))
    .update(bodyBuf)
    .digest('base64');

  const expectedBuf = Buffer.from(expectedBase64, 'utf-8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf-8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function buildKvRow(label, value, valueColor = '#16181A', bold = false) {
  return {
    type: 'box',
    layout: 'baseline',
    spacing: 'sm',
    contents: [
      {
        type: 'text',
        text: label,
        color: '#6B7280',
        size: 'xs',
        flex: 4,
      },
      {
        type: 'text',
        text: String(value),
        color: valueColor,
        size: 'xs',
        weight: bold ? 'bold' : 'regular',
        flex: 6,
        wrap: true,
        align: 'end',
      },
    ],
  };
}

function buildSafeAppUri(appBaseUrl, slug) {
  const rawBase = String(appBaseUrl || process.env.PUBLIC_APP_BASE_URL || 'http://127.0.0.1:3456').replace(
    /\/+$/,
    ''
  );
  // LINE Flex URI action requires http:// or https://
  const safeBase = /^https?:\/\//i.test(rawBase) ? rawBase : 'http://127.0.0.1:3456';
  return `${safeBase}/?clinic=${encodeURIComponent(slug || 'lumpini-wellness')}`;
}

/**
 * Builds a PDPA-safe LINE Flex Message (Bubble) for a newly created order.
 * Explicitly excludes all patient information and free-text order notes.
 */
export function buildOrderCreatedFlex(order, clinic, appBaseUrl) {
  const clinicName = clinic?.name || order.clinicName || 'คลินิก (สมมติ)';
  const slug = clinic?.slug || order.clinicSlug || 'lumpini-wellness';
  const clinicTotal = typeof order.clinicTotal === 'number' ? order.clinicTotal : order.referenceTotal;
  const paymentLabel = PAYMENT_LABELS[order.paymentMethod] || PAYMENT_LABELS.b2b_invoice_mock;
  const statusInfo = STATUS_LABELS.pending_review;
  const appUri = buildSafeAppUri(appBaseUrl, slug);

  const altText = `[ATGG] ยืนยันคำสั่งซื้อใหม่ ${order.id} · ${clinicName} (${order.totalKits} ชุด)`;
  const fallbackText = [
    `ยืนยันคำสั่งซื้อชุดตรวจใหม่ (ATGG)`,
    `รหัสคำสั่งซื้อ: ${order.id}`,
    `คลินิก: ${clinicName}`,
    `จำนวนรวม: ${order.totalKits} ชุด`,
    `ยอดหน้าร้านคลินิก: ${formatBaht(clinicTotal)}`,
    `ยอดอ้างอิง ATGenes: ${formatBaht(order.referenceTotal)}`,
    `ช่องทางชำระเงิน: ${paymentLabel}`,
    `สถานะ: ${statusInfo.label}`,
    `ดูสถานะ: ${appUri}`,
  ].join('\n');

  const flexMessage = {
    type: 'flex',
    altText,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#0F766E',
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: 'ATGG LAB ORDER · คำสั่งซื้อใหม่',
            color: '#CCFBF1',
            size: 'xxs',
            weight: 'bold',
          },
          {
            type: 'text',
            text: order.id,
            color: '#FFFFFF',
            size: 'lg',
            weight: 'bold',
            margin: 'xs',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: [
          buildKvRow('คลินิก', clinicName, '#16181A', true),
          buildKvRow('จำนวนชุดตรวจ', `${order.totalKits} ชุด`, '#16181A', true),
          buildKvRow('ยอดหน้าร้านคลินิก', formatBaht(clinicTotal), '#0F766E', true),
          buildKvRow('ยอดอ้างอิง ATGenes', formatBaht(order.referenceTotal), '#525860', false),
          buildKvRow('ช่องทางรับเงิน', paymentLabel, '#16181A', false),
          buildKvRow('สถานะล่าสุด', statusInfo.label, statusInfo.color, true),
          {
            type: 'separator',
            margin: 'md',
          },
          {
            type: 'text',
            text: 'ข้อความนี้ไม่มีข้อมูลส่วนบุคคลหรือข้อมูลสุขภาพคนไข้ (PDPA-safe)',
            size: 'xxs',
            color: '#868E96',
            wrap: true,
            margin: 'sm',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#0F766E',
            height: 'sm',
            action: {
              type: 'uri',
              label: 'เปิดดูสถานะในแอป',
              uri: appUri,
            },
          },
        ],
      },
    },
  };

  return { flexMessage, altText, fallbackText };
}

/**
 * Builds a PDPA-safe LINE Flex Message (Bubble) for an order status update.
 * When status is result_sent_to_doctor, adds an explicit PDPA notice that no lab result file is in LINE chat.
 */
export function buildOrderStatusUpdatedFlex(order, clinic, appBaseUrl) {
  const clinicName = clinic?.name || order.clinicName || 'คลินิก (สมมติ)';
  const slug = clinic?.slug || order.clinicSlug || 'lumpini-wellness';
  const statusInfo = STATUS_LABELS[order.status] || {
    label: order.status || 'อัปเดตสถานะ',
    color: '#0F766E',
  };
  const latestLog =
    Array.isArray(order.statusHistory) && order.statusHistory.length > 0
      ? order.statusHistory[order.statusHistory.length - 1]
      : null;
  const adminNote = sanitizePdpaSafeText(
    latestLog?.note,
    'อัปเดตสถานะคำสั่งซื้อจากหลังบ้าน ATGG'
  );
  const updatedTime = formatThaiDateTime(order.updatedAt || latestLog?.updatedAt);
  const appUri = buildSafeAppUri(appBaseUrl, slug);
  const isResultSent = order.status === 'result_sent_to_doctor';

  const altText = `[ATGG] อัปเดตสถานะ ${order.id}: ${statusInfo.label}`;
  const fallbackLines = [
    `อัปเดตสถานะคำสั่งซื้อชุดตรวจ (ATGG)`,
    `รหัสคำสั่งซื้อ: ${order.id}`,
    `คลินิก: ${clinicName}`,
    `สถานะล่าสุด: ${statusInfo.label}`,
    `บันทึกจาก ATGG: ${adminNote}`,
    `เวลาอัปเดต: ${updatedTime}`,
  ];
  if (isResultSent) {
    fallbackLines.push(`หมายเหตุ: ${PDPA_RESULT_NOTICE}`);
  }
  fallbackLines.push(`ติดตามสถานะ: ${appUri}`);

  const bodyContents = [
    buildKvRow('คลินิก', clinicName, '#16181A', true),
    buildKvRow('สถานะล่าสุด', statusInfo.label, statusInfo.color, true),
    buildKvRow('บันทึกจาก ATGG', adminNote, '#16181A', false),
    buildKvRow('เวลาอัปเดต', updatedTime, '#525860', false),
  ];

  if (isResultSent) {
    bodyContents.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#ECFDF5',
      cornerRadius: '6px',
      paddingAll: '10px',
      margin: 'md',
      contents: [
        {
          type: 'text',
          text: PDPA_RESULT_NOTICE,
          color: '#166534',
          size: 'xs',
          weight: 'bold',
          wrap: true,
        },
      ],
    });
  } else {
    bodyContents.push(
      {
        type: 'separator',
        margin: 'md',
      },
      {
        type: 'text',
        text: 'ข้อความนี้ไม่มีข้อมูลคนไข้หรือผลตรวจทางห้องปฏิบัติการ (PDPA-safe)',
        size: 'xxs',
        color: '#868E96',
        wrap: true,
        margin: 'sm',
      }
    );
  }

  const flexMessage = {
    type: 'flex',
    altText,
    contents: {
      type: 'bubble',
      size: 'kilo',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: statusInfo.color,
        paddingAll: '14px',
        contents: [
          {
            type: 'text',
            text: 'ATGG LAB ORDER · อัปเดตสถานะ',
            color: '#FFFFFF',
            size: 'xxs',
            weight: 'bold',
          },
          {
            type: 'text',
            text: order.id,
            color: '#FFFFFF',
            size: 'lg',
            weight: 'bold',
            margin: 'xs',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '14px',
        contents: bodyContents,
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '12px',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: '#0F766E',
            height: 'sm',
            action: {
              type: 'uri',
              label: 'เปิดดูสถานะในแอป',
              uri: appUri,
            },
          },
        ],
      },
    },
  };

  return { flexMessage, altText, fallbackText: fallbackLines.join('\n') };
}

function ensureLogFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(LOG_PATH)) {
    fs.writeFileSync(LOG_PATH, '[]\n', 'utf-8');
  }
}

export function readLineLogs(clinicSlug) {
  ensureLogFile();
  try {
    const all = JSON.parse(fs.readFileSync(LOG_PATH, 'utf-8'));
    if (!Array.isArray(all)) return [];
    if (!clinicSlug) return all;
    return all.filter((entry) => entry.clinicSlug === clinicSlug);
  } catch {
    return [];
  }
}

export function appendLineLog(entry) {
  ensureLogFile();
  const logs = readLineLogs();
  const nextEntry = {
    id: `LGL-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    ...entry,
  };
  logs.unshift(nextEntry);
  const trimmed = logs.slice(0, MAX_LOGS);
  fs.writeFileSync(LOG_PATH, JSON.stringify(trimmed, null, 2), 'utf-8');
  return nextEntry;
}

export function resetLineLogs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(LOG_PATH, '[]\n', 'utf-8');
}

/**
 * Safe dispatcher for clinic LINE OA notifications.
 * Default mode is strictly local mock ('simulated') with zero outbound network calls.
 * Live push to https://api.line.me/v2/bot/message/push runs ONLY when:
 *   1) payload.forceMock !== true
 *   2) process.env.LINE_LIVE_SEND_ENABLED === 'true'
 *   3) clinic/default access token and target ID exist in environment variables
 */
export async function dispatchClinicLineNotification(clinic, payload) {
  const eventType =
    payload.eventType === 'order_status_updated' ? 'order_status_updated' : 'order_created';
  const order = payload.order;
  const appBaseUrl = payload.appBaseUrl;

  const built =
    eventType === 'order_status_updated'
      ? buildOrderStatusUpdatedFlex(order, clinic, appBaseUrl)
      : buildOrderCreatedFlex(order, clinic, appBaseUrl);

  const slug = clinic?.slug || order?.clinicSlug || 'lumpini-wellness';
  const envStatus = getClinicLineEnvStatus(slug);
  const accessToken = resolveClinicAccessToken(slug);
  const targetId = resolveClinicTargetId(slug);
  const canLiveSend =
    payload.forceMock !== true &&
    envStatus.liveSendEnabled &&
    Boolean(accessToken) &&
    Boolean(targetId);

  if (!canLiveSend) {
    const log = appendLineLog({
      direction: 'outbound',
      mode: 'mock',
      deliveryStatus: 'simulated',
      eventType,
      clinicSlug: slug,
      clinicName: clinic?.name || order?.clinicName || slug,
      orderId: order?.id || null,
      orderStatus: order?.status || null,
      targetPreview: clinic?.lineOaHandle || `@demo-${slug} (จำลองในเครื่อง)`,
      summary: built.altText,
      altText: built.altText,
      fallbackText: built.fallbackText,
      flexMessage: built.flexMessage,
      triggerSource: payload.triggerSource || 'manual_test',
    });

    return {
      status: 'simulated',
      mode: 'mock',
      envStatus,
      log,
      flexMessage: built.flexMessage,
      altText: built.altText,
      fallbackText: built.fallbackText,
    };
  }

  // Live LINE Messaging API push path (gated strictly behind LINE_LIVE_SEND_ENABLED=true + .env credentials)
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      to: targetId,
      messages: [built.flexMessage],
    }),
  });

  const deliveryStatus = response.ok ? 'sent_live' : 'live_error';
  const log = appendLineLog({
    direction: 'outbound',
    mode: 'live',
    deliveryStatus,
    httpStatus: response.status,
    eventType,
    clinicSlug: slug,
    clinicName: clinic?.name || order?.clinicName || slug,
    orderId: order?.id || null,
    orderStatus: order?.status || null,
    targetPreview: `${envStatus.targetEnvName} (configured)`,
    summary: built.altText,
    altText: built.altText,
    fallbackText: built.fallbackText,
    flexMessage: built.flexMessage,
    triggerSource: payload.triggerSource || 'auto_order_event',
  });

  return {
    status: deliveryStatus,
    mode: 'live',
    httpStatus: response.status,
    envStatus,
    log,
    flexMessage: built.flexMessage,
    altText: built.altText,
    fallbackText: built.fallbackText,
  };
}
