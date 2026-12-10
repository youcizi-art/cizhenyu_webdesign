import { useRef, useState } from 'react';
import { ImagePlus, Link2, Palette, Plus, Trash2 } from 'lucide-react';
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
}

/**
 * 蓝图向导第 2 步：选择视觉参考模板、品牌色板/Logo，以及可选的对标参考网站 URL。
 */
export function StepVisualAndRefs({
  blueprint,
  palettes,
  templates,
  uploadingLogo,
  onChangeBlueprint,
  onUploadLogo,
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
    <div className="space-y-7">
      {/* 品牌色板与 Logo + 参考网站 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 左：品牌色板与 Logo */}
        <div className="space-y-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                <Palette className="h-3.5 w-3.5 text-blue-600" />
                <span>品牌色板</span>
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-zinc-400">自定义</span>
                <input
                  type="color"
                  aria-label="自定义主色"
                  value={blueprint.primaryColor}
                  onChange={(e) => onChangeBlueprint({ primaryColor: e.target.value })}
                  className="h-5 w-5 cursor-pointer rounded border border-zinc-200 bg-transparent p-0"
                />
                <input
                  type="color"
                  aria-label="自定义辅色"
                  value={blueprint.accentColor}
                  onChange={(e) => onChangeBlueprint({ accentColor: e.target.value })}
                  className="h-5 w-5 cursor-pointer rounded border border-zinc-200 bg-transparent p-0"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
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
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                      style={{ background: p.primary }}
                    />
                    <span>{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-zinc-200/70 pt-3.5">
            <div className="mb-2 text-xs font-semibold text-zinc-800">品牌 Logo（选填）</div>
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
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-white px-3 py-2.5 text-xs font-medium text-zinc-600 transition hover:border-blue-400 hover:text-blue-600"
            >
              <ImagePlus className="h-4 w-4" />
              <span>
                {uploadingLogo
                  ? '正在保存 Logo…'
                  : blueprint.logoPath
                    ? `已上传：${blueprint.logoPath.split('/').pop()}`
                    : '点击上传 PNG / SVG / WebP Logo'}
              </span>
            </button>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              未上传时，Agent 会自动生成高质感矢量品牌徽标。
            </p>
          </div>
        </div>

        {/* 右：参考网站 URL */}
        <div className="flex flex-col rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
              <Link2 className="h-3.5 w-3.5 text-blue-600" />
              <span>对标参考网站（选填，最多 5 个）</span>
            </span>
            <span className="text-[11px] text-zinc-400">{blueprint.referenceSites.length} / 5</span>
          </div>
          <p className="mb-3 text-[11px] leading-relaxed text-zinc-500">
            输入你喜欢的同行或标杆官网，构建前 Agent 会参考其版式节奏与配色层次。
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
              placeholder="https://linear.app 或同行官网"
              className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
            />
            <button
              type="button"
              disabled={!refUrlDraft.trim() || blueprint.referenceSites.length >= 5}
              onClick={handleAddReferenceSite}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加</span>
            </button>
          </div>

          {blueprint.referenceSites.length > 0 ? (
            <div className="mt-3 space-y-2">
              {blueprint.referenceSites.map((item, idx) => (
                <div
                  key={item.url}
                  className="rounded-xl border border-zinc-200/80 bg-white px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-blue-700">{item.url}</span>
                    <button
                      type="button"
                      title="移除该参考站"
                      onClick={() =>
                        onChangeBlueprint({
                          referenceSites: blueprint.referenceSites.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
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
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
                            checked
                              ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                              : 'bg-zinc-100 text-zinc-500 hover:text-zinc-800'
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
            <div className="mt-3 flex flex-1 items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-white/60 py-5 text-[11px] text-zinc-400">
              尚未添加参考站，可直接在下方挑选内置视觉模板
            </div>
          )}
        </div>
      </div>

      {/* 视觉与版式参考模板画廊 */}
      <TemplateGalleryCard
        templates={templates}
        selectedTemplateId={blueprint.templateId}
        currentIndustryId={blueprint.industryId}
        onSelectTemplate={(id) => onChangeBlueprint({ templateId: id })}
      />
    </div>
  );
}
