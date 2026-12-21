import { Check, Sparkles } from 'lucide-react';
import type { TemplateRecipeCard } from '../../types/studio';

export interface TemplateGalleryCardProps {
  templates: TemplateRecipeCard[];
  selectedTemplateId: string;
  currentSiteType?: string;
  currentIndustryId: string;
  onSelectTemplate: (templateId: string) => void;
}

const WIRE = {
  bg: '#f4f4f5',
  surface: '#ffffff',
  ink: '#3f3f46',
  muted: 'rgba(113,113,122,0.35)',
  line: 'rgba(24,24,27,0.12)',
  accent: '#a1a1aa',
};

function TemplateWireframePreview({ tpl }: { tpl: TemplateRecipeCard }) {
  const heroStyle = tpl.previewTheme?.heroStyle || 'clean-center';
  const isCustom = tpl.id === 'layout-custom';

  if (isCustom) {
    return (
      <div
        className="relative flex h-28 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-2.5"
      >
        <Sparkles className="h-5 w-5 text-zinc-400" strokeWidth={1.5} />
        <span className="text-[10px] font-medium tracking-wide text-zinc-500">Agent 自由发挥骨架</span>
        <div className="flex w-full max-w-[80%] gap-1.5 opacity-50">
          <span className="h-1.5 flex-1 rounded-full bg-zinc-300" />
          <span className="h-1.5 w-8 rounded-full bg-zinc-300" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-28 w-full overflow-hidden rounded-xl border border-zinc-200/80 p-2.5"
      style={{ backgroundColor: WIRE.bg }}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: WIRE.accent }} />
          <span className="h-1.5 w-9 rounded-full" style={{ backgroundColor: WIRE.ink, opacity: 0.45 }} />
        </div>
        <span className="h-2.5 w-7 rounded-full" style={{ backgroundColor: WIRE.muted }} />
      </div>

      {heroStyle === 'dark-split' ? (
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-7 space-y-1.5 pt-0.5">
            <div className="h-2.5 w-4/5 rounded-sm" style={{ backgroundColor: WIRE.ink, opacity: 0.55 }} />
            <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: WIRE.muted }} />
            <div className="flex gap-1 pt-1">
              <span className="h-3 w-10 rounded-xs" style={{ backgroundColor: WIRE.ink, opacity: 0.35 }} />
              <span className="h-3 w-7 rounded-xs border" style={{ borderColor: WIRE.line }} />
            </div>
          </div>
          <div
            className="col-span-5 flex h-14 flex-col justify-between rounded-md border p-1.5"
            style={{ backgroundColor: WIRE.surface, borderColor: WIRE.line }}
          >
            <div className="h-5 w-full rounded-xs" style={{ backgroundColor: WIRE.muted }} />
            <div className="grid grid-cols-2 gap-1">
              <span className="h-2 rounded-xs" style={{ backgroundColor: WIRE.muted }} />
              <span className="h-2 rounded-xs" style={{ backgroundColor: WIRE.muted }} />
            </div>
          </div>
        </div>
      ) : heroStyle === 'catalog-grid' ? (
        <div className="space-y-1.5">
          <div
            className="flex items-center justify-between rounded-md px-2 py-1"
            style={{ backgroundColor: WIRE.surface, border: `1px solid ${WIRE.line}` }}
          >
            <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: WIRE.ink, opacity: 0.4 }} />
            <span className="h-2.5 w-8 rounded-xs" style={{ backgroundColor: WIRE.muted }} />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 rounded-md border p-1"
                style={{ backgroundColor: WIRE.surface, borderColor: WIRE.line }}
              >
                <div className="h-4 w-full rounded-xs" style={{ backgroundColor: WIRE.muted }} />
                <div className="mt-1 h-1 w-3/4 rounded-full" style={{ backgroundColor: WIRE.muted }} />
              </div>
            ))}
          </div>
        </div>
      ) : heroStyle === 'bento-modern' ? (
        <div className="grid h-16 grid-cols-12 gap-1.5">
          <div
            className="col-span-7 flex flex-col justify-between rounded-lg border p-1.5"
            style={{ backgroundColor: WIRE.surface, borderColor: WIRE.line }}
          >
            <div className="h-2 w-3/4 rounded-sm" style={{ backgroundColor: WIRE.ink, opacity: 0.45 }} />
            <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: WIRE.muted }} />
            <span className="h-2.5 w-10 rounded-xs" style={{ backgroundColor: WIRE.muted }} />
          </div>
          <div className="col-span-5 grid grid-rows-2 gap-1.5">
            <div
              className="rounded-lg border p-1"
              style={{ backgroundColor: WIRE.surface, borderColor: WIRE.line }}
            >
              <span className="block h-1.5 w-1/2 rounded-full" style={{ backgroundColor: WIRE.muted }} />
            </div>
            <div
              className="rounded-lg border"
              style={{ backgroundColor: WIRE.muted, borderColor: WIRE.line }}
            />
          </div>
        </div>
      ) : heroStyle === 'editorial-grid' ? (
        <div className="space-y-1.5">
          <div className="h-3 w-3/4 rounded-xs" style={{ backgroundColor: WIRE.ink, opacity: 0.5 }} />
          <div className="grid grid-cols-12 gap-1.5 pt-0.5">
            <div className="col-span-8 h-11 rounded-sm" style={{ backgroundColor: WIRE.muted }} />
            <div className="col-span-4 space-y-1 border-l pl-1.5" style={{ borderColor: WIRE.line }}>
              <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: WIRE.ink, opacity: 0.4 }} />
              <div className="h-1 w-4/5 rounded-xs" style={{ backgroundColor: WIRE.muted }} />
              <div className="h-2 w-6 rounded-xs" style={{ backgroundColor: WIRE.muted }} />
            </div>
          </div>
        </div>
      ) : heroStyle === 'eco-banner' ? (
        <div className="space-y-1.5">
          <div
            className="flex h-11 items-end justify-between rounded-lg border p-1.5"
            style={{ backgroundColor: WIRE.surface, borderColor: WIRE.line }}
          >
            <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: WIRE.ink, opacity: 0.4 }} />
            <span className="h-2.5 w-8 rounded-full" style={{ backgroundColor: WIRE.muted }} />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-3.5 rounded-sm border"
                style={{ backgroundColor: WIRE.surface, borderColor: WIRE.line }}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-1.5 py-1 text-center">
          <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: WIRE.muted }} />
          <div className="h-2.5 w-3/5 rounded-sm" style={{ backgroundColor: WIRE.ink, opacity: 0.5 }} />
          <div className="h-1.5 w-4/5 rounded-sm" style={{ backgroundColor: WIRE.muted }} />
          <span className="mt-0.5 h-3 w-12 rounded-full" style={{ backgroundColor: WIRE.muted }} />
        </div>
      )}
    </div>
  );
}

/**
 * 版式骨架选择（结构真源；气质由风格包负责）。再次点击可取消。
 */
export function TemplateGalleryCard({
  templates,
  selectedTemplateId,
  currentSiteType = 'b2b',
  currentIndustryId,
  onSelectTemplate,
}: TemplateGalleryCardProps) {
  const matchedByType = templates.filter((tpl) => {
    if (!tpl.siteTypes || tpl.siteTypes.length === 0) return currentSiteType === 'b2b' || currentSiteType === 'custom';
    return tpl.siteTypes.includes(currentSiteType) || currentSiteType === 'custom';
  });
  const pool = matchedByType.length > 0 ? matchedByType : templates;

  const orderedTemplates = [...pool].sort((a, b) => {
    if (a.id === 'layout-custom') return -1;
    if (b.id === 'layout-custom') return 1;
    const aMatch = a.industries.includes(currentIndustryId) ? 1 : 0;
    const bMatch = b.industries.includes(currentIndustryId) ? 1 : 0;
    return bMatch - aMatch;
  });

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-zinc-800">
        版式骨架
        <span className="ml-2 font-normal text-zinc-400">结构 · 选填</span>
      </p>
      <p className="mb-4 text-xs text-zinc-500">
        只定栏目节奏与信任要素，不定配色。与行业相关的已置顶；「自定义」交给 Agent 发挥。再次点击取消。
      </p>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {orderedTemplates.map((tpl) => {
          const selected = selectedTemplateId === tpl.id;
          const recommended = tpl.industries.includes(currentIndustryId);
          const isCustom = tpl.id === 'layout-custom';
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(selected ? '' : tpl.id)}
              className={`group cursor-pointer rounded-2xl border p-3 text-left transition ${
                selected
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : isCustom
                    ? 'border-dashed border-zinc-300 bg-zinc-50 text-zinc-800 hover:border-zinc-400 hover:bg-white'
                    : 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
              }`}
            >
              <TemplateWireframePreview tpl={tpl} />

              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{tpl.name}</span>
                    {isCustom ? (
                      <span className={`shrink-0 text-[10px] ${selected ? 'text-zinc-400' : 'text-zinc-400'}`}>
                        Agent
                      </span>
                    ) : recommended ? (
                      <span className={`shrink-0 text-[10px] ${selected ? 'text-zinc-400' : 'text-zinc-400'}`}>
                        推荐
                      </span>
                    ) : null}
                  </div>
                  <p className={`mt-0.5 text-[12px] ${selected ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {tpl.subtitle}
                  </p>
                </div>
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    selected ? 'bg-white text-zinc-900' : 'border border-zinc-300 bg-white'
                  }`}
                >
                  {selected ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
