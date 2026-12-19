import { useMemo, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import type {
  ColorPalettePreset,
  FontPairingPreset,
  SiteBlueprint,
  SurfaceMode,
  TemplateRecipeCard,
  VisualContract,
} from '../../types/studio';
import { LiveVisualSpecimen } from './LiveVisualSpecimen';
import { TemplateGalleryCard } from './TemplateGalleryCard';

const REFERENCE_ASPECTS = ['视觉配色与排版', '首屏与栏目结构', '文案语调与交互'];

const SURFACE_MODE_OPTS: Array<{ id: SurfaceMode; label: string }> = [
  { id: 'light', label: '明亮纸张' },
  { id: 'contrast-hero', label: '深首屏 · 亮正文' },
  { id: 'dark', label: '暗黑旗舰' },
];

const TEXTURE_OPTS: Array<{ id: NonNullable<VisualContract['surfaceTexture']>; label: string }> = [
  { id: 'clean', label: '纯净留白' },
  { id: 'hairline-grid', label: '瑞士细线' },
  { id: 'technical-dot', label: '工程点阵' },
  { id: 'editorial-grain', label: '纸张噪点' },
];

const DENSITY_OPTS: Array<{ id: VisualContract['density']; label: string }> = [
  { id: 'airy', label: '疏朗' },
  { id: 'balanced', label: '均衡' },
  { id: 'compact', label: '紧凑' },
];

const RADIUS_OPTS: Array<{ id: VisualContract['radius']; label: string }> = [
  { id: 'sharp', label: '直角' },
  { id: 'soft', label: '微圆' },
  { id: 'pill', label: '胶囊' },
];

const MOTION_OPTS: Array<{ id: VisualContract['motion']; label: string }> = [
  { id: 'none', label: '静止' },
  { id: 'subtle', label: '克制' },
  { id: 'moderate', label: '适中' },
];

const VARIANCE_OPTS: Array<{ id: NonNullable<VisualContract['layoutVariance']>; label: string }> = [
  { id: 'structured', label: '严谨规整' },
  { id: 'balanced', label: '疏密均衡' },
  { id: 'editorial', label: '先锋破格' },
];

const HERO_OPTS: Array<{ id: VisualContract['heroLayout']; label: string }> = [
  { id: 'split', label: '左右分栏' },
  { id: 'centered', label: '居中' },
  { id: 'fullscreen', label: '满幅' },
  { id: 'editorial', label: '编辑部' },
];

const IMAGERY_OPTS: Array<{ id: VisualContract['imagery']; label: string }> = [
  { id: 'photo', label: '开源摄影优先' },
  { id: 'product', label: '产品/展台' },
  { id: 'geometric', label: '几何规格框' },
  { id: 'mixed', label: '混合' },
];

const PHOTO_TREATMENT_OPTS: Array<{ id: NonNullable<VisualContract['photoTreatment']>; label: string }> = [
  { id: 'natural', label: '自然还原' },
  { id: 'tinted-subtle', label: '主题微调色' },
  { id: 'duotone', label: '双色调印刷' },
];

const FALLBACK_FONT_PAIRINGS: FontPairingPreset[] = [
  {
    id: 'swiss-technical',
    name: '精密工程 · Grotesk + Plex',
    tagline: '适合工业制造与科技官网',
    displayFamily: '"Space Grotesk", sans-serif',
    bodyFamily: '"IBM Plex Sans", sans-serif',
    monoFamily: '"JetBrains Mono", monospace',
    googleFontsUrl: '',
    displayWeight: 600,
    displayTracking: '-0.028em',
    sampleHeading: 'Precision Engineering',
    sampleSub: '精密制造 · ±0.005mm',
  },
  {
    id: 'modern-flagship',
    name: '现代旗舰 · Plus Jakarta',
    tagline: 'Linear / Stripe 风格商业官网',
    displayFamily: '"Plus Jakarta Sans", sans-serif',
    bodyFamily: '"Plus Jakarta Sans", sans-serif',
    monoFamily: '"JetBrains Mono", monospace',
    googleFontsUrl: '',
    displayWeight: 700,
    displayTracking: '-0.025em',
    sampleHeading: 'Built for Scale',
    sampleSub: '现代商业旗舰体系',
  },
  {
    id: 'editorial-serif',
    name: '人文画报 · Fraunces 衬线',
    tagline: '出版级高定画报与深度内容',
    displayFamily: '"Fraunces", serif',
    bodyFamily: '"DM Sans", sans-serif',
    monoFamily: '"IBM Plex Mono", monospace',
    googleFontsUrl: '',
    displayWeight: 600,
    displayTracking: '-0.02em',
    sampleHeading: 'Crafted by Hand',
    sampleSub: '当代美学与出版叙事',
  },
];

function patchVisual(
  blueprint: SiteBlueprint,
  patch: Partial<VisualContract>,
): VisualContract {
  const base: VisualContract = blueprint.visualContract || {
    fontPairing: 'swiss-technical',
    fontDisplay: 'brand-sans',
    fontBody: 'brand-sans',
    density: 'balanced',
    radius: 'soft',
    motion: 'subtle',
    heroLayout: 'split',
    imagery: 'photo',
    surfaceTexture: 'hairline-grid',
    layoutVariance: 'balanced',
    photoTreatment: 'tinted-subtle',
  };
  return { ...base, ...patch };
}

function ChipRow<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onPick: (id: T) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-zinc-600">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPick(opt.id)}
              className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                active
                  ? 'bg-zinc-900 text-white'
                  : 'bg-white text-zinc-600 ring-1 ring-zinc-200/80 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface StepVisualAndRefsProps {
  blueprint: SiteBlueprint;
  palettes: ColorPalettePreset[];
  fontPairings?: FontPairingPreset[];
  templates: TemplateRecipeCard[];
  uploadingLogo: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadLogo: (file: File) => Promise<void>;
  onClearLogo?: () => Promise<void>;
}

/**
 * 蓝图向导第 4 步：确定性 OKLCH 色板与画布模式、双语字体配对、实时视觉样张预览、表面肌理与对标参考网站。
 */
export function StepVisualAndRefs({
  blueprint,
  palettes,
  fontPairings,
  templates,
  uploadingLogo,
  onChangeBlueprint,
  onUploadLogo,
  onClearLogo,
}: StepVisualAndRefsProps) {
  const [refUrlDraft, setRefUrlDraft] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const fontList = useMemo(
    () => (fontPairings && fontPairings.length > 0 ? fontPairings : FALLBACK_FONT_PAIRINGS),
    [fontPairings],
  );
  const activeFontId = blueprint.visualContract?.fontPairing || fontList[0]?.id || 'swiss-technical';
  const activeFontPairing = useMemo(
    () => fontList.find((f) => f.id === activeFontId) || fontList[0] || null,
    [fontList, activeFontId],
  );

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
        {/* 左栏：色彩、画布模式、双语字体配对、Logo */}
        <div className="space-y-6">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-zinc-800">品牌色板与画布模式</p>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="自定义主色"
                  value={blueprint.primaryColor}
                  onChange={(e) => onChangeBlueprint({ primaryColor: e.target.value })}
                  className="h-7 w-7 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-0.5"
                />
                <input
                  type="color"
                  aria-label="自定义辅色"
                  value={blueprint.accentColor}
                  onChange={(e) => onChangeBlueprint({ accentColor: e.target.value })}
                  className="h-7 w-7 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-0.5"
                />
              </div>
            </div>

            <div className="mb-3 rounded-2xl border border-zinc-200 bg-[#fafaf8] p-3">
              <ChipRow
                label="画布明暗模式（自动编译 OKLCH 纸张/墨水色阶）"
                value={(blueprint.surfaceMode || 'light') as SurfaceMode}
                options={SURFACE_MODE_OPTS}
                onPick={(surfaceMode) => onChangeBlueprint({ surfaceMode })}
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {palettes.map((p) => {
                const active =
                  blueprint.primaryColor.toLowerCase() === p.primary.toLowerCase() &&
                  blueprint.accentColor.toLowerCase() === p.accent.toLowerCase();
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const matchedFont = p.fontPairing
                        ? fontList.find((f) => f.id === p.fontPairing)
                        : null;
                      onChangeBlueprint({
                        primaryColor: p.primary,
                        accentColor: p.accent,
                        daisyTheme: 'brand',
                        ...(p.surfaceMode ? { surfaceMode: p.surfaceMode } : {}),
                        ...(matchedFont
                          ? {
                              visualContract: patchVisual(blueprint, {
                                fontPairing: matchedFont.id,
                                fontDisplay: matchedFont.displayFamily,
                                fontBody: matchedFont.bodyFamily,
                              }),
                            }
                          : {}),
                      });
                    }}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                      active
                        ? 'bg-zinc-900 text-white'
                        : 'bg-[#fafaf8] text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <span className="flex shrink-0 gap-1">
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-black/10"
                        style={{ background: p.primary }}
                      />
                      <span
                        className="h-3 w-3 rounded-full ring-1 ring-black/10"
                        style={{ background: p.accent }}
                      />
                    </span>
                    <span className="truncate text-xs font-medium">{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1 text-sm font-medium text-zinc-800">双语字体配对（按需 CDN 外链）</p>
            <p className="mb-2.5 text-xs text-zinc-500">
              编译时自动注入字体外链与 CJK 回退栈，告别系统默认黑体。
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {fontList.map((fp) => {
                const active = activeFontId === fp.id;
                const isSerif = fp.id === 'editorial-serif' || fp.id === 'luxury-atelier';
                return (
                  <button
                    key={fp.id}
                    type="button"
                    onClick={() =>
                      onChangeBlueprint({
                        visualContract: patchVisual(blueprint, {
                          fontPairing: fp.id,
                          fontDisplay: fp.displayFamily,
                          fontBody: fp.bodyFamily,
                        }),
                      })
                    }
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200/80 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
                    }`}
                  >
                    <p
                      className="truncate text-xs font-semibold"
                      style={{
                        fontFamily: isSerif
                          ? 'Georgia, "Noto Serif SC", serif'
                          : 'ui-sans-serif, system-ui, sans-serif',
                      }}
                    >
                      {fp.sampleHeading}
                    </p>
                    <p
                      className={`mt-0.5 truncate text-[11px] ${
                        active ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      {fp.name}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2.5 text-sm font-medium text-zinc-800">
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
                  className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-sm font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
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
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#fafaf8] px-4 py-3.5 text-sm font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{uploadingLogo ? '正在保存 Logo…' : '上传 PNG / SVG / WebP'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 右栏：实时视觉样张预览 + 视觉契约材质拨盘 + 对标参考网站 */}
        <div className="space-y-6">
          <LiveVisualSpecimen blueprint={blueprint} fontPairing={activeFontPairing} />

          <div>
            <p className="mb-2 text-sm font-medium text-zinc-800">视觉契约与材质参数</p>
            <div className="space-y-3 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3.5 py-3.5">
              <ChipRow
                label="首屏构图"
                value={(blueprint.visualContract?.heroLayout || 'split') as VisualContract['heroLayout']}
                options={HERO_OPTS}
                onPick={(heroLayout) =>
                  onChangeBlueprint({ visualContract: patchVisual(blueprint, { heroLayout }) })
                }
              />
              <ChipRow
                label="表面肌理"
                value={
                  (blueprint.visualContract?.surfaceTexture || 'hairline-grid') as NonNullable<
                    VisualContract['surfaceTexture']
                  >
                }
                options={TEXTURE_OPTS}
                onPick={(surfaceTexture) =>
                  onChangeBlueprint({ visualContract: patchVisual(blueprint, { surfaceTexture }) })
                }
              />
              <div className="grid grid-cols-2 gap-3">
                <ChipRow
                  label="留白密度"
                  value={(blueprint.visualContract?.density || 'balanced') as VisualContract['density']}
                  options={DENSITY_OPTS}
                  onPick={(density) =>
                    onChangeBlueprint({ visualContract: patchVisual(blueprint, { density }) })
                  }
                />
                <ChipRow
                  label="圆角"
                  value={(blueprint.visualContract?.radius || 'soft') as VisualContract['radius']}
                  options={RADIUS_OPTS}
                  onPick={(radius) =>
                    onChangeBlueprint({ visualContract: patchVisual(blueprint, { radius }) })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <ChipRow
                  label="动效质感"
                  value={(blueprint.visualContract?.motion || 'subtle') as VisualContract['motion']}
                  options={MOTION_OPTS}
                  onPick={(motion) =>
                    onChangeBlueprint({ visualContract: patchVisual(blueprint, { motion }) })
                  }
                />
                <ChipRow
                  label="构图张力"
                  value={
                    (blueprint.visualContract?.layoutVariance || 'balanced') as NonNullable<
                      VisualContract['layoutVariance']
                    >
                  }
                  options={VARIANCE_OPTS}
                  onPick={(layoutVariance) =>
                    onChangeBlueprint({ visualContract: patchVisual(blueprint, { layoutVariance }) })
                  }
                />
              </div>
              <ChipRow
                label="缺图素材策略"
                value={(blueprint.visualContract?.imagery || 'photo') as VisualContract['imagery']}
                options={IMAGERY_OPTS}
                onPick={(imagery) =>
                  onChangeBlueprint({ visualContract: patchVisual(blueprint, { imagery }) })
                }
              />
              <ChipRow
                label="摄影材质滤镜（[data-wd-slot]）"
                value={
                  (blueprint.visualContract?.photoTreatment || 'tinted-subtle') as NonNullable<
                    VisualContract['photoTreatment']
                  >
                }
                options={PHOTO_TREATMENT_OPTS}
                onPick={(photoTreatment) =>
                  onChangeBlueprint({ visualContract: patchVisual(blueprint, { photoTreatment }) })
                }
              />
            </div>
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
