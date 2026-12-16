import { useRef, useState } from 'react';
import { Sender } from '@ant-design/x';
import { Crosshair, Paperclip, Sparkles, X } from 'lucide-react';
import type { PickedElementInfo, UploadedAttachment } from '../../types/studio';

export interface FloatingPromptBarProps {
  mode: 'floating' | 'docked';
  value: string;
  placeholder: string;
  isBuilding: boolean;
  isStopping?: boolean;
  disabled?: boolean;
  summaryBadges?: Array<{ label: string; highlight?: boolean }>;
  pickedElement?: PickedElementInfo | null;
  attachments: UploadedAttachment[];
  uploadingAttachment: boolean;
  onChange: (val: string) => void;
  onSubmit: (val: string) => void;
  onCancel: () => void;
  onClearPickedElement?: () => void;
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (relPath: string) => void;
}

/**
 * 智能输入舱（基于 @ant-design/x Sender）：
 * 视觉对齐建站向导字段：#fafaf8 内嵌面、zinc focus ring、圆角胶囊徽标。
 */
export function FloatingPromptBar({
  mode,
  value,
  placeholder,
  isBuilding,
  isStopping = false,
  disabled,
  summaryBadges = [],
  pickedElement = null,
  attachments,
  uploadingAttachment,
  onChange,
  onSubmit,
  onCancel,
  onClearPickedElement,
  onUploadAttachment,
  onRemoveAttachment,
}: FloatingPromptBarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);

  const shellClass =
    mode === 'floating'
      ? 'fixed inset-x-0 bottom-5 z-40 mx-auto w-[calc(100%-2rem)] max-w-3xl'
      : 'shrink-0 border-t border-zinc-900/5 bg-transparent p-4';

  const cardClass =
    mode === 'floating'
      ? `wd-floating-sender rounded-2xl border bg-white/90 p-2.5 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-xl transition-all ${
          focused ? 'border-zinc-400 ring-4 ring-zinc-900/5' : 'border-white/70'
        }`
      : `wd-floating-sender rounded-2xl border bg-[#fafaf8] p-2 transition-all ${
          focused ? 'border-zinc-400 bg-white ring-4 ring-zinc-900/5' : 'border-zinc-200'
        }`;

  const pickedLabel = pickedElement
    ? pickedElement.sourceFile
      ? `${pickedElement.sourceFile.split(/[\\/]/).slice(-2).join('/')}${pickedElement.sourceLoc ? `:${pickedElement.sourceLoc}` : ''} <${pickedElement.tag}>`
      : `<${pickedElement.tag}> ${pickedElement.text.slice(0, 24)}`
    : '';

  return (
    <div className={shellClass}>
      <div className={cardClass}>
        {(summaryBadges.length > 0 || attachments.length > 0 || pickedElement) && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 px-2 pt-0.5">
            {pickedElement && (
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-medium text-white shadow-lg shadow-zinc-900/15">
                <Crosshair className="h-3 w-3" />
                <span className="max-w-[240px] truncate">已定位：{pickedLabel}</span>
                {onClearPickedElement && (
                  <button
                    type="button"
                    onClick={onClearPickedElement}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-white/20"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            )}

            {summaryBadges.map((b, i) => (
              <span
                key={i}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  b.highlight
                    ? 'bg-zinc-900 text-white'
                    : 'bg-white text-zinc-600 ring-1 ring-zinc-200'
                }`}
              >
                {b.highlight && <Sparkles className="h-2.5 w-2.5" />}
                {b.label}
              </span>
            ))}

            {attachments.map((att) => (
              <span
                key={att.relPath}
                className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200"
              >
                <Paperclip className="h-2.5 w-2.5" />
                <span className="max-w-[130px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.relPath)}
                  className="ml-0.5 rounded-full hover:bg-zinc-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onUploadAttachment(f);
            e.target.value = '';
          }}
        />

        <Sender
          value={value}
          onChange={onChange}
          loading={isBuilding}
          readOnly={isBuilding}
          disabled={Boolean(disabled || isStopping)}
          placeholder={
            isStopping
              ? '正在停止构建任务并终止底层 Agent，请稍候，无需重复点击…'
              : isBuilding
                ? '无头 Agent 正在构建站点中，可点击右侧按钮停止…'
                : placeholder
          }
          autoSize={{ minRows: mode === 'floating' ? 2 : 1, maxRows: 6 }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmit={(msg) => {
            if (isBuilding || isStopping || disabled) return;
            onSubmit(msg);
          }}
          onCancel={() => {
            if (isStopping) return;
            onCancel();
          }}
          prefix={
            <button
              type="button"
              title="上传参考截图、产品手册或资料文档"
              disabled={uploadingAttachment || isBuilding}
              onClick={() => fileRef.current?.click()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
            >
              <Paperclip className="h-4 w-4" />
            </button>
          }
        />
      </div>
    </div>
  );
}
