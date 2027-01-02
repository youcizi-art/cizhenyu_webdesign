import { useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import type { SiteBlueprint } from '../../types/studio';

const REFERENCE_ASPECTS = ['视觉配色与排版', '首屏与栏目结构', '文案语调与交互'];

export interface StepVisualAndRefsProps {
  blueprint: SiteBlueprint;
  uploadingLogo: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadLogo: (file: File) => Promise<void>;
  onClearLogo?: () => Promise<void>;
}

/**
 * 蓝图向导「素材与参考」：
 * 仅保留 Logo / 对标站点；配色、版式、风格包等固定视觉项交给 Agent + Floor / brand-tokens 约束。
 */
export function StepVisualAndRefs({
  blueprint,
  uploadingLogo,
  onChangeBlueprint,
  onUploadLogo,
  onClearLogo,
}: StepVisualAndRefsProps) {
  const [refUrlDraft, setRefUrlDraft] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddReferenceSite = () => {
    let url = refUrlDraft.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    if (blueprint.referenceSites.length >= 5) return;
    if (blueprint.referenceSites.some((r) => r.url === url)) {
      setRefUrlDraft('');
      return;
    }
    onChangeBlueprint({
      referenceSites: [
        ...blueprint.referenceSites,
        { url, aspects: ['视觉配色与排版', '首屏与栏目结构'] },
      ],
    });
    setRefUrlDraft('');
  };

  const toggleRefAspect = (idx: number, aspect: string) => {
    const next = blueprint.referenceSites.map((item, i) => {
      if (i !== idx) return item;
      const exists = item.aspects.includes(aspect);
      const aspects = exists
        ? item.aspects.filter((a) => a !== aspect)
        : [...item.aspects, aspect];
      return { ...item, aspects: aspects.length > 0 ? aspects : [aspect] };
    });
    onChangeBlueprint({ referenceSites: next });
  };

  return (
    <div className="space-y-8">
      <p className="text-sm leading-relaxed text-zinc-500">
        主辅色、字体与气质不在向导锁定；构建时 Agent 按注入的 Floor / brand-tokens 规范一次性定 Material。此处只需补充品牌资产与可选对标。
      </p>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-zinc-800">
            品牌 Logo
            <span className="ml-2 font-normal text-zinc-400">选填</span>
          </p>
          {blueprint.logoPath ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200">
              已锁定 · 构建必保
            </span>
          ) : null}
        </div>
        <input
          ref={logoInputRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onUploadLogo(f);
            e.target.value = '';
          }}
        />
        {blueprint.logoPath ? (
          <div className="flex items-stretch gap-2">
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-sm font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {uploadingLogo
                  ? '正在处理 Logo…'
                  : `已上传：${blueprint.logoPath.split(/[\\/]/).pop()}`}
              </span>
            </button>
            {onClearLogo && (
              <button
                type="button"
                title="清除已上传的 Logo 文件"
                disabled={uploadingLogo}
                onClick={() => void onClearLogo()}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border border-zinc-300/80 bg-white/80 px-3.5 text-sm font-medium text-zinc-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-4 w-4" />
                <span>清除</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={uploadingLogo}
            onClick={() => logoInputRef.current?.click()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#fafaf8] px-4 py-3 text-sm font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" />
            <span>{uploadingLogo ? '正在保存 Logo…' : '上传 PNG / SVG / WebP（同步写入页眉与配置）'}</span>
          </button>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-zinc-800">
            对标参考网站
            <span className="ml-2 font-normal text-zinc-400">选填</span>
          </p>
          <span className="text-xs text-zinc-400">{blueprint.referenceSites.length} / 5</span>
        </div>
        <div className="flex gap-2">
          <input
            value={refUrlDraft}
            onChange={(e) => setRefUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddReferenceSite();
              }
            }}
            placeholder="https://linear.app"
            className="min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
          />
          <button
            type="button"
            disabled={!refUrlDraft.trim() || blueprint.referenceSites.length >= 5}
            onClick={handleAddReferenceSite}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-2xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            添加
          </button>
        </div>

        {blueprint.referenceSites.length > 0 && (
          <div className="mt-2.5 space-y-2">
            {blueprint.referenceSites.map((item, idx) => (
              <div
                key={item.url}
                className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-zinc-800">{item.url}</span>
                  <button
                    type="button"
                    title="移除"
                    onClick={() =>
                      onChangeBlueprint({
                        referenceSites: blueprint.referenceSites.filter((_, i) => i !== idx),
                      })
                    }
                    className="cursor-pointer rounded-lg p-1 text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {REFERENCE_ASPECTS.map((asp) => {
                    const checked = item.aspects.includes(asp);
                    return (
                      <button
                        key={asp}
                        type="button"
                        onClick={() => toggleRefAspect(idx, asp)}
                        className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-medium transition ${
                          checked
                            ? 'bg-zinc-900 text-white'
                            : 'bg-white text-zinc-500 hover:text-zinc-800'
                        }`}
                      >
                        {asp}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
