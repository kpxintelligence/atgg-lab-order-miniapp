import { useState } from 'react';
import { Check, Code2, Copy, MessageCircle } from 'lucide-react';
import type { LineFlexPreviewResponse } from '../types';

interface LineFlexPreviewCardProps {
  preview: LineFlexPreviewResponse;
  clinicHandle: string;
}

interface FlexTextNode {
  type?: string;
  text?: string;
  color?: string;
  weight?: string;
  size?: string;
}

interface FlexBoxNode {
  type?: string;
  layout?: string;
  backgroundColor?: string;
  contents?: Array<FlexTextNode | FlexBoxNode>;
}

export function LineFlexPreviewCard({ preview, clinicHandle }: LineFlexPreviewCardProps) {
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const bubble = (preview.flexMessage as { contents?: Record<string, unknown> })?.contents || {};
  const header = (bubble.header as FlexBoxNode) || {};
  const body = (bubble.body as FlexBoxNode) || {};
  const footer = (bubble.footer as FlexBoxNode) || {};

  const headerBg = header.backgroundColor || '#0F766E';
  const headerTexts = (header.contents || []) as FlexTextNode[];
  const bodyItems = (body.contents || []) as Array<FlexBoxNode & FlexTextNode>;
  const footerBtn = ((footer.contents || [])[0] as { action?: { label?: string } }) || {};

  async function handleCopyJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(preview.flexMessage, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="line-flex-preview-shell">
      <div className="line-chat-stage">
        <div className="line-chat-sender">
          <span className="line-chat-avatar" aria-hidden="true">
            <MessageCircle size={13} color="#ffffff" />
          </span>
          <span className="line-chat-sender-name">{clinicHandle || preview.targetPreview}</span>
          <span className="line-chat-sim-pill">พรีวิวการ์ด Flex (จำลอง)</span>
        </div>

        <div className="line-flex-bubble">
          <div className="line-flex-header" style={{ backgroundColor: headerBg }}>
            <div className="line-flex-header-eyebrow">
              {headerTexts[0]?.text || 'ATGG LAB ORDER'}
            </div>
            <div className="line-flex-header-title tnum">
              {headerTexts[1]?.text || preview.orderId}
            </div>
          </div>

          <div className="line-flex-body">
            {bodyItems.map((node, idx) => {
              if (node.type === 'separator') {
                return <div key={idx} className="line-flex-sep" />;
              }
              if (node.type === 'box' && node.layout === 'baseline' && Array.isArray(node.contents)) {
                const left = node.contents[0] as FlexTextNode | undefined;
                const right = node.contents[1] as FlexTextNode | undefined;
                return (
                  <div key={idx} className="line-flex-kv">
                    <span className="line-flex-k">{left?.text || ''}</span>
                    <span
                      className="line-flex-v tnum"
                      style={{
                        color: right?.color || '#16181a',
                        fontWeight: right?.weight === 'bold' ? 700 : 400,
                      }}
                    >
                      {right?.text || ''}
                    </span>
                  </div>
                );
              }
              if (node.type === 'box' && node.backgroundColor && Array.isArray(node.contents)) {
                const notice = node.contents[0] as FlexTextNode | undefined;
                return (
                  <div
                    key={idx}
                    className="line-flex-notice-box"
                    style={{
                      backgroundColor: node.backgroundColor,
                      color: notice?.color || '#166534',
                    }}
                  >
                    {notice?.text || ''}
                  </div>
                );
              }
              if (node.type === 'text') {
                return (
                  <div key={idx} className="line-flex-footnote">
                    {node.text}
                  </div>
                );
              }
              return null;
            })}
          </div>

          <div className="line-flex-footer">
            <div className="line-flex-cta-btn">
              {footerBtn.action?.label || 'เปิดดูสถานะในแอป'}
            </div>
          </div>
        </div>
      </div>

      <div className="line-flex-json-bar">
        <button
          type="button"
          className="btn-icon-text"
          onClick={() => setShowRawJson((v) => !v)}
        >
          <Code2 size={14} />
          {showRawJson ? 'ซ่อน Flex JSON ดิบ' : 'ดู Flex JSON ดิบ'}
        </button>
        {showRawJson && (
          <button type="button" className="btn-icon-text" onClick={handleCopyJson}>
            {copiedJson ? <Check size={14} /> : <Copy size={14} />}
            {copiedJson ? 'คัดลอก JSON แล้ว' : 'คัดลอก JSON'}
          </button>
        )}
      </div>

      {showRawJson && (
        <pre className="line-flex-json-pre">
          {JSON.stringify(preview.flexMessage, null, 2)}
        </pre>
      )}
    </div>
  );
}
