import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ImagePlus, Plus, Shuffle, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  ColorPalettePreset,
  FontPairingPreset,
  SiteBlueprint,
  StylePackPreset,
  SurfaceMode,
  TemplateRecipeCard,
  VisualContract,
} from '../../types/studio';
import { LiveVisualSpecimen } from './LiveVisualSpecimen';
import { TemplateGalleryCard } from './TemplateGalleryCard';

const REFERENCE_ASPECTS = ['视觉配色与排版', '首屏与栏目结构', '文案语调与交互'];

type VisualPanel = 'layout' | 'look' | 'assets';

const VISUAL_TABS: Array<{ id: VisualPanel; label: string; hint: string }> = [
  { id: 'layout', label: '结构', hint: '版式骨架' },
  { id: 'look', label: '气质', hint: '风格与微调' },
  { id: 'assets', label: '素材', hint: 'Logo · 参考' },
];

const PALETTE_CATEGORIES = [
  { id: 'all', label: '全部 (24)' },
  { id: 'industrial', label: '工业科技' },
  { id: 'saas', label: '现代 SaaS' },
  { id: 'editorial', label: '编辑高定' },
  { id: 'organic', label: '自然医疗' },
] as const;

const SURFACE_MODE_OPTS: Array<{ id: SurfaceMode; label: string }> = [
  { id: 'light', label: '明亮纸张' },
  { id: 'adaptive', label: '自由混排（不限首屏）' },
  { id: 'dark', label: '暗黑旗舰' },
];

const HERO_OPTS: Array<{ id: VisualContract['heroLayout']; label: string }> = [
  { id: 'auto', label: '自动 / 自由发挥' },
  { id: 'media-stage', label: '图集 · 视频满幅舞台' },
  { id: 'fullscreen', label: '全幅影院' },
  { id: 'split', label: '左右分栏' },
  { id: 'centered', label: '居中' },
  { id: 'editorial', label: '编辑部' },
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
    heroLayout: 'auto',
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
  stylePacks?: StylePackPreset[];
  templates: TemplateRecipeCard[];
  uploadingLogo: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadLogo: (file: File) => Promise<void>;
  onClearLogo?: () => Promise<void>;
}

/**
 * 蓝图向导「视觉与参考」：
 * 三 Tab（结构 / 气质 / 素材）缩短滚动；版式定结构，风格包定气质，配色/字体为微调覆盖。
 */
export function StepVisualAndRefs({
  blueprint,
  palettes,
  fontPairings,
  stylePacks = [],
  templates,
  uploadingLogo,
  onChangeBlueprint,
  onUploadLogo,
  onClearLogo,
}: StepVisualAndRefsProps) {
  const [visualPanel, setVisualPanel] = useState<VisualPanel>('look');
  const [refUrlDraft, setRefUrlDraft] = useState('');
  const [paletteCat, setPaletteCat] = useState<string>('all');
  const [fineTuneOpen, setFineTuneOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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

  const filteredStylePacks = useMemo(() => {
    const t = blueprint.siteType || '';
    if (!stylePacks.length) return [];
    const matched = stylePacks.filter(
      (p) => !p.siteTypes?.length || p.siteTypes.includes(t) || p.siteTypes.includes('custom'),
    );
    return matched.length ? matched : stylePacks;
  }, [stylePacks, blueprint.siteType]);

  const selectedLayout = useMemo(
    () => templates.find((t) => t.id === blueprint.templateId) || null,
    [templates, blueprint.templateId],
  );
  const selectedStylePack = useMemo(
    () => stylePacks.find((p) => p.id === blueprint.stylePackId) || null,
    [stylePacks, blueprint.stylePackId],
  );

  const applyStylePack = (pack: StylePackPreset, extra: Partial<SiteBlueprint> = {}) => {
    if (pack.id === 'custom') {
      onChangeBlueprint({ stylePackId: 'custom', ...extra });
      return;
    }
    const matchedFont = pack.visualContract?.fontPairing
      ? fontList.find((f) => f.id === pack.visualContract.fontPairing)
      : null;
    const surface =
      pack.surfaceMode === 'contrast-hero' || pack.surfaceMode === 'adaptive'
        ? (pack.surfaceMode as SurfaceMode)
        : pack.surfaceMode === 'dark'
          ? 'dark'
          : 'light';
    onChangeBlueprint({
      stylePackId: pack.id,
      primaryColor: pack.primaryColor,
      accentColor: pack.accentColor,
      daisyTheme: 'brand',
      surfaceMode: surface,
      visualContract: patchVisual(blueprint, {
        ...pack.visualContract,
        fontPairing: matchedFont?.id || pack.visualContract.fontPairing || activeFontId,
        fontDisplay: matchedFont?.displayFamily || blueprint.visualContract?.fontDisplay,
        fontBody: matchedFont?.bodyFamily || blueprint.visualContract?.fontBody,
      }),
      ...extra,
    });
  };

  const handleSelectLayout = (templateId: string) => {
    if (!templateId) {
      onChangeBlueprint({ templateId: '' });
      return;
    }
    const tpl = templates.find((t) => t.id === templateId);
    const defaultPackId = tpl?.defaultStylePackId || (templateId === 'layout-custom' ? 'custom' : '');
    const pack = defaultPackId ? stylePacks.find((p) => p.id === defaultPackId) : null;
    if (pack) {
      applyStylePack(pack, { templateId });
      return;
    }
    onChangeBlueprint({ templateId });
  };

  const filteredPalettes = useMemo(() => {
    if (paletteCat === 'all') return palettes;
    const hit = palettes.filter((p) => p.category === paletteCat);
    return hit.length > 0 ? hit : palettes;
  }, [palettes, paletteCat]);

  const applyPalette = (p: ColorPalettePreset) => {
    const matchedFont = p.fontPairing ? fontList.find((f) => f.id === p.fontPairing) : null;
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
  };

  const handleShufflePalette = () => {
    const pool = filteredPalettes.filter(
      (p) =>
        p.primary.toLowerCase() !== blueprint.primaryColor.toLowerCase() ||
        p.accent.toLowerCase() !== blueprint.accentColor.toLowerCase(),
    );
    if (pool.length === 0) return;
    const next = pool[Math.floor(Math.random() * pool.length)];
    applyPalette(next);
  };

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

  const normalizedSurfaceMode: SurfaceMode =
    blueprint.surfaceMode === 'dark'
      ? 'dark'
      : blueprint.surfaceMode === 'adaptive' || blueprint.surfaceMode === 'contrast-hero'
        ? 'adaptive'
        : 'light';

  const layoutSummary = selectedLayout?.name || '未选';
  const lookSummary = selectedStylePack?.name || (blueprint.stylePackId ? blueprint.stylePackId : '未选');
  const assetsSummary = blueprint.logoPath
    ? 'Logo 已锁'
    : blueprint.referenceSites.length > 0
      ? `参考 ${blueprint.referenceSites.length}`
      : '选填';

  return (
    <div className="space-y-4">
      {/* 样张置顶：切 Tab / 改选项时始终可见、即时反馈 */}
      <LiveVisualSpecimen blueprint={blueprint} fontPairing={activeFontPairing} />

      {/* Tab 壳 + 状态摘要 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex rounded-2xl border border-zinc-200 bg-[#f4f4f5] p-1"
          role="tablist"
          aria-label="视觉与参考分区"
        >
          {VISUAL_TABS.map((tab) => {
            const active = visualPanel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setVisualPanel(tab.id)}
                className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/80'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 hidden text-[10px] font-normal sm:inline ${active ? 'text-zinc-400' : 'text-zinc-400'}`}>
                  {tab.hint}
                </span>
              </button>
            );
          })}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-500">
          <span>
            版式 · <span className="font-medium text-zinc-700">{layoutSummary}</span>
          </span>
          <span className="text-zinc-300">/</span>
          <span className="inline-flex items-center gap-1.5">
            气质 · <span className="font-medium text-zinc-700">{lookSummary}</span>
            <span
              className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
              style={{ background: blueprint.primaryColor }}
              title="主色"
            />
            <span
              className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
              style={{ background: blueprint.accentColor }}
              title="辅色"
            />
          </span>
          <span className="text-zinc-300">/</span>
          <span>
            素材 · <span className="font-medium text-zinc-700">{assetsSummary}</span>
          </span>
        </p>
      </div>

      {visualPanel === 'layout' ? (
        <TemplateGalleryCard
          templates={templates}
          selectedTemplateId={blueprint.templateId}
          currentSiteType={blueprint.siteType}
          currentIndustryId={blueprint.industryId}
          onSelectTemplate={handleSelectLayout}
        />
      ) : null}

      {visualPanel === 'look' ? (
        <div className="space-y-5">
          {filteredStylePacks.length > 0 ? (
            <div>
              <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-zinc-800">灵感风格包</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-500">
                    主选气质：一键对齐主辅色、画布与字体。选版式会套默认气质；「自定义」交给 Agent 发挥。
                  </p>
                </div>
                {blueprint.stylePackId ? (
                  <button
                    type="button"
                    onClick={() => onChangeBlueprint({ stylePackId: '' })}
                    className="cursor-pointer text-[11px] font-medium text-zinc-500 underline-offset-2 hover:text-zinc-800 hover:underline"
                  >
                    清除风格包标记
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {filteredStylePacks.map((pack) => {
                  const active = blueprint.stylePackId === pack.id;
                  const isCustom = pack.id === 'custom';
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => applyStylePack(pack)}
                      className={`cursor-pointer rounded-2xl border px-3.5 py-3 text-left transition ${
                        active
                          ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/10'
                          : isCustom
                            ? 'border-dashed border-zinc-300 bg-zinc-50 hover:border-zinc-400 hover:bg-white'
                            : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {isCustom ? (
                          <span
                            className={`flex h-3.5 w-7 items-center justify-center rounded-full border border-dashed text-[8px] font-medium ${
                              active ? 'border-zinc-500 text-zinc-300' : 'border-zinc-400 text-zinc-500'
                            }`}
                          >
                            AI
                          </span>
                        ) : (
                          <>
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10"
                              style={{ background: pack.primaryColor }}
                            />
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10"
                              style={{ background: pack.accentColor }}
                            />
                          </>
                        )}
                        <span className={`text-sm font-semibold ${active ? 'text-white' : 'text-zinc-900'}`}>
                          {pack.name}
                        </span>
                      </div>
                      <p
                        className={`mt-1.5 text-[11px] leading-relaxed ${
                          active ? 'text-zinc-300' : 'text-zinc-500'
                        }`}
                      >
                        {pack.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* 微调：配色 / 画布 / 字体 / 高级材质 */}
          <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8]">
            <button
              type="button"
              onClick={() => setFineTuneOpen((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-3.5 py-3 text-left"
            >
              <span className="inline-flex min-w-0 flex-wrap items-center gap-2 text-xs font-medium text-zinc-700">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                微调配色与画布
                <span className="font-normal text-zinc-400">覆盖风格包字段，非另一套体系</span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                    style={{ background: blueprint.primaryColor }}
                  />
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                    style={{ background: blueprint.accentColor }}
                  />
                  <span className="font-mono text-[10px] uppercase text-zinc-500">
                    {blueprint.primaryColor}
                  </span>
                </span>
              </span>
              {fineTuneOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-zinc-400" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-zinc-400" />
              )}
            </button>

            {fineTuneOpen ? (
              <div className="space-y-5 border-t border-zinc-200/80 px-3.5 py-3.5">
                <div>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-zinc-800">主辅色与画布</p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleShufflePalette}
                        title="随机切换专业配色"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
                      >
                        <Shuffle className="h-3 w-3" />
                        换一套
                      </button>
                      <label className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] text-zinc-500">
                        <input
                          type="color"
                          aria-label="自定义主色"
                          value={blueprint.primaryColor}
                          onChange={(e) => onChangeBlueprint({ primaryColor: e.target.value })}
                          className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="font-mono text-[10px] uppercase">{blueprint.primaryColor}</span>
                      </label>
                      <label className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] text-zinc-500">
                        <input
                          type="color"
                          aria-label="自定义辅色"
                          value={blueprint.accentColor}
                          onChange={(e) => onChangeBlueprint({ accentColor: e.target.value })}
                          className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="font-mono text-[10px] uppercase">{blueprint.accentColor}</span>
                      </label>
                    </div>
                  </div>

                  <div className="mb-2.5 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5">
                    <ChipRow
                      label="页面基调（不限制首页图集 / 视频 / 自由 Banner 形态）"
                      value={normalizedSurfaceMode}
                      options={SURFACE_MODE_OPTS}
                      onPick={(surfaceMode) => onChangeBlueprint({ surfaceMode })}
                    />
                  </div>

                  <div className="mb-2 flex flex-wrap gap-1">
                    {PALETTE_CATEGORIES.map((cat) => {
                      const active = paletteCat === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setPaletteCat(cat.id)}
                          className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                            active
                              ? 'bg-zinc-900 text-white'
                              : 'bg-white text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800'
                          }`}
                        >
                          {cat.id === 'all' ? `全部 (${palettes.length})` : cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid max-h-[180px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                    {filteredPalettes.map((p) => {
                      const active =
                        blueprint.primaryColor.toLowerCase() === p.primary.toLowerCase() &&
                        blueprint.accentColor.toLowerCase() === p.accent.toLowerCase();
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyPalette(p)}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                            active
                              ? 'border-zinc-900 bg-zinc-900 text-white'
                              : 'border-zinc-200/70 bg-white text-zinc-700 hover:border-zinc-300'
                          }`}
                        >
                          <span className="flex shrink-0 items-center -space-x-1">
                            <span
                              className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15"
                              style={{
                                background: p.canvas || (p.surfaceMode === 'dark' ? '#14171f' : '#fafaf9'),
                              }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15"
                              style={{ background: p.primary }}
                            />
                            <span
                              className="h-3.5 w-3.5 rounded-full ring-1 ring-black/15"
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
                  <p className="mb-1 text-sm font-medium text-zinc-800">标题与正文字体</p>
                  <p className="mb-2 text-[11px] leading-relaxed text-zinc-500">
                    风格包已带默认字体，这里可单独改标题字与正文字（含中文系统回退）。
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
                              : 'border-zinc-200/80 bg-white text-zinc-800 hover:border-zinc-300'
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

                <div className="rounded-xl border border-zinc-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setAdvancedOpen((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700">
                      高级材质微调
                      <span className="font-normal text-zinc-400">默认自动适配</span>
                    </span>
                    {advancedOpen ? (
                      <ChevronUp className="h-4 w-4 text-zinc-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-zinc-400" />
                    )}
                  </button>
                  {advancedOpen ? (
                    <div className="space-y-3 border-t border-zinc-200/80 px-3 py-3">
                      <ChipRow
                        label="首屏 Banner 倾向（自动时允许图集 / 视频 / 自由发挥）"
                        value={
                          (blueprint.visualContract?.heroLayout || 'auto') as VisualContract['heroLayout']
                        }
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
                          onChangeBlueprint({
                            visualContract: patchVisual(blueprint, { surfaceTexture }),
                          })
                        }
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <ChipRow
                          label="留白密度"
                          value={
                            (blueprint.visualContract?.density || 'balanced') as VisualContract['density']
                          }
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
                      <ChipRow
                        label="动效质感"
                        value={(blueprint.visualContract?.motion || 'subtle') as VisualContract['motion']}
                        options={MOTION_OPTS}
                        onPick={(motion) =>
                          onChangeBlueprint({ visualContract: patchVisual(blueprint, { motion }) })
                        }
                      />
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
                          onChangeBlueprint({
                            visualContract: patchVisual(blueprint, { photoTreatment }),
                          })
                        }
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {visualPanel === 'assets' ? (
        <div className="space-y-6">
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
      ) : null}
    </div>
  );
}
