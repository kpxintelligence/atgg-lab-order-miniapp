import { useMemo } from 'react';
import { formatBaht } from '../lib/format';

interface PromptPayQrMockProps {
  promptPayId: string;
  accountName: string;
  amount: number;
  compact?: boolean;
}

/**
 * Generates a deterministic decorative mock QR matrix seeded from the clinic's
 * mock PromptPay ID + amount. Explicitly NOT a scannable bank transfer payload
 * so nobody can accidentally transfer real money during prototype demos.
 */
function buildMockQrCells(seedText: string, size = 21): boolean[][] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const nextBit = () => {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    return (hash >>> 0) % 2 === 0;
  };

  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCore;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  const isReserved = (r: number, c: number) => {
    const inTopLeft = r < 8 && c < 8;
    const inTopRight = r < 8 && c >= size - 8;
    const inBottomLeft = r >= size - 8 && c < 8;
    const inCenterBadge = r >= 8 && r <= 12 && c >= 7 && c <= 13;
    return inTopLeft || inTopRight || inBottomLeft || inCenterBadge;
  };

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isReserved(r, c)) {
        grid[r][c] = nextBit();
      }
    }
  }

  return grid;
}

export function PromptPayQrMock({
  promptPayId,
  accountName,
  amount,
  compact = false,
}: PromptPayQrMockProps) {
  const cleanId = (promptPayId || '').trim() || '080-000-0000';
  const grid = useMemo(() => buildMockQrCells(`${cleanId}:${amount}`), [cleanId, amount]);
  const svgSize = compact ? 132 : 168;

  return (
    <div className={`pp-qr-card ${compact ? 'pp-qr-compact' : ''}`}>
      <div className="pp-qr-banner">
        <span className="pp-qr-brand">PromptPay QR</span>
        <span className="pp-qr-demo-pill">ต้นแบบ · ไม่ตัดเงินจริง</span>
      </div>

      <div className="pp-qr-body">
        <div className="pp-qr-svg-wrap" aria-label="ตัวอย่าง QR PromptPay สำหรับสาธิตเท่านั้น">
          <svg
            width={svgSize}
            height={svgSize}
            viewBox="0 0 23 23"
            role="img"
            aria-label="PromptPay QR ตัวอย่าง (ต้นแบบ)"
          >
            <rect width="23" height="23" fill="#ffffff" />
            {grid.map((row, r) =>
              row.map((on, c) =>
                on ? (
                  <rect
                    key={`${r}-${c}`}
                    x={c + 1}
                    y={r + 1}
                    width="0.95"
                    height="0.95"
                    rx="0.12"
                    fill="#113566"
                  />
                ) : null
              )
            )}
            <rect
              x="7.6"
              y="9.1"
              width="7.8"
              height="4.8"
              rx="0.8"
              fill="#ffffff"
              stroke="#0f766e"
              strokeWidth="0.35"
            />
            <text
              x="11.5"
              y="12.15"
              textAnchor="middle"
              fontSize="1.9"
              fontWeight="700"
              fill="#0f766e"
              fontFamily="sans-serif"
            >
              DEMO
            </text>
          </svg>
        </div>

        <div className="pp-qr-meta">
          <div className="pp-qr-amount tnum">{formatBaht(amount)}</div>
          <div className="pp-qr-acct">{accountName || 'บัญชีคลินิก (สมมติ)'}</div>
          <div className="pp-qr-id tnum">PromptPay ID: {cleanId}</div>
        </div>
      </div>

      <p className="pp-qr-warning">
        QR ตัวอย่างสำหรับสาธิตในเครื่องเท่านั้น ไม่เชื่อมต่อระบบธนาคาร ไม่มีการตัดเงินจริง
      </p>
    </div>
  );
}
