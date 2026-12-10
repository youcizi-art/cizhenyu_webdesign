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
 * 支持展示配置摘要胶囊、右侧预览点选元素坐标胶囊与附件徽标。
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
      : 'shrink-0 border-t border-zinc-200/80 bg-white/95 p-3 backdrop-blur-md';

  const cardClass =
    mode === 'floating'
      ? `wd-floating-sender rounded-2xl border bg-white/90 p-2.5 shadow-xl shadow-zinc-900/8 backdrop-blur-xl transition-all ${
          focused ? 'border-blue-500/70 ring-4 ring-blue-500/10' : 'border-zinc-200/90 ring-1 ring-black/5'
        }`
      : `wd-floating-sender rounded-xl border bg-zinc-50/70 p-1.5 transition-all ${
          focused ? 'border-blue-500/70 bg-white ring-2 ring-blue-500/10' : 'border-zinc-200/90'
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
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 px-2 pt-0.5">
            {pickedElement && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-medium text-white shadow-2xs">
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
                    ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80'
                    : 'bg-zinc-100 text-zinc-600'
                }`}
              >
                {b.highlight && <Sparkles className="h-2.5 w-2.5" />}
                {b.label}
              </span>
            ))}

            {attachments.map((att) => (
              <span
                key={att.relPath}
                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200/70"
              >
                <Paperclip className="h-2.5 w-2.5" />
                <span className="max-w-[130px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.relPath)}
                  className="ml-0.5 rounded-full hover:bg-indigo-200/60"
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40"
            >
              <Paperclip className="h-4 w-4" />
            </button>
          }
        />
      </div>
    </div>
  );
}
