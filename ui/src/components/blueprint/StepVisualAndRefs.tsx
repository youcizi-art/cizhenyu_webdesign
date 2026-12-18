import { useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import type {
  ColorPalettePreset,
  SiteBlueprint,
  TemplateRecipeCard,
} from '../../types/studio';
import { TemplateGalleryCard } from './TemplateGalleryCard';

const REFERENCE_ASPECTS = ['视觉配色与排版', '首屏与栏目结构', '文案语调与交互'];

export interface StepVisualAndRefsProps {
  blueprint: SiteBlueprint;
  palettes: ColorPalettePreset[];
  templates: TemplateRecipeCard[];
  uploadingLogo: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadLogo: (file: File) => Promise<void>;
  onClearLogo?: () => Promise<void>;
}

/**
 * 蓝图向导：视觉参考、品牌色板/Logo、对标网站。
 */
export function StepVisualAndRefs({
  blueprint,
  palettes,
  templates,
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
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="space-y-5">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-zinc-800">品牌色板</p>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="自定义主色"
                  value={blueprint.primaryColor}
                  onChange={(e) => onChangeBlueprint({ primaryColor: e.target.value })}
                  className="h-8 w-8 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-0.5"
                />
                <input
                  type="color"
                  aria-label="自定义辅色"
                  value={blueprint.accentColor}
                  onChange={(e) => onChangeBlueprint({ accentColor: e.target.value })}
                  className="h-8 w-8 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-0.5"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              {palettes.map((p) => {
                const active =
                  blueprint.primaryColor.toLowerCase() === p.primary.toLowerCase() &&
                  blueprint.accentColor.toLowerCase() === p.accent.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onChangeBlueprint({
                        primaryColor: p.primary,
                        accentColor: p.accent,
                        daisyTheme: p.daisyTheme,
                      })
                    }
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      active
                        ? 'bg-zinc-900 text-white'
                        : 'bg-[#fafaf8] text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <span className="flex gap-1">
                      <span
                        className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                        style={{ background: p.primary }}
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                        style={{ background: p.accent }}
                      />
                    </span>
                    <span className="text-sm font-medium">{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-3 text-sm font-medium text-zinc-800">
              品牌 Logo
              <span className="ml-2 font-normal text-zinc-400">选填</span>
            </p>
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
                  className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 text-sm font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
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
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#fafaf8] px-4 py-4 text-sm font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{uploadingLogo ? '正在保存 Logo…' : '上传 PNG / SVG / WebP'}</span>
              </button>
            )}
            <p className="mt-2 text-xs text-zinc-500">
              {blueprint.logoPath
                ? '可更换或清除；未建站时文件暂存在本地缓存，创建站点后自动写入工程。'
                : '可在拉取模板前上传；未上传时 Agent 会生成矢量品牌徽标。'}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-zinc-800">
              对标参考网站
              <span className="ml-2 font-normal text-zinc-400">选填</span>
            </p>
            <span className="text-xs text-zinc-400">{blueprint.referenceSites.length} / 5</span>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-zinc-500">
            添加同行或标杆官网，构建时参考其版式与配色层次。
          </p>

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
              className="min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-sm text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
            />
            <button
              type="button"
              disabled={!refUrlDraft.trim() || blueprint.referenceSites.length >= 5}
              onClick={handleAddReferenceSite}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              添加
            </button>
          </div>

          {blueprint.referenceSites.length > 0 ? (
            <div className="mt-3 space-y-2">
              {blueprint.referenceSites.map((item, idx) => (
                <div
                  key={item.url}
                  className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-zinc-800">{item.url}</span>
                    <button
                      type="button"
                      title="移除"
                      onClick={() =>
                        onChangeBlueprint({
                          referenceSites: blueprint.referenceSites.filter((_, i) => i !== idx),
                        })
                      }
                      className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {REFERENCE_ASPECTS.map((asp) => {
                      const checked = item.aspects.includes(asp);
                      return (
                        <button
                          key={asp}
                          type="button"
                          onClick={() => toggleRefAspect(idx, asp)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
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
          ) : (
            <div className="mt-3 rounded-2xl border border-dashed border-zinc-200 bg-[#fafaf8]/60 py-8 text-center text-xs text-zinc-400">
              尚未添加参考站，可直接在下方挑选模板
            </div>
          )}
        </div>
      </div>

      <TemplateGalleryCard
        templates={templates}
        selectedTemplateId={blueprint.templateId}
        currentSiteType={blueprint.siteType}
        currentIndustryId={blueprint.industryId}
        onSelectTemplate={(id) => onChangeBlueprint({ templateId: id })}
      />
    </div>
  );
}
