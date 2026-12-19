import { Check } from 'lucide-react';
import type { TemplateRecipeCard } from '../../types/studio';

export interface TemplateGalleryCardProps {
  templates: TemplateRecipeCard[];
  selectedTemplateId: string;
  currentSiteType?: string;
  currentIndustryId: string;
  onSelectTemplate: (templateId: string) => void;
}

function TemplateWireframePreview({ tpl }: { tpl: TemplateRecipeCard }) {
  const { bg, surface, primary, accent, heroStyle } = tpl.previewTheme;
  const isDarkHero = heroStyle === 'dark-split';
  const ink = isDarkHero ? '#f8fafc' : '#0f172a';
  const muted = isDarkHero ? 'rgba(226,232,240,0.35)' : 'rgba(100,116,139,0.35)';

  return (
    <div
      className="relative h-28 w-full overflow-hidden rounded-xl border border-black/5 p-2.5"
      style={{ backgroundColor: bg }}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: primary }} />
          <span className="h-1.5 w-9 rounded-full opacity-70" style={{ backgroundColor: ink }} />
        </div>
        <span className="h-2.5 w-7 rounded-full" style={{ backgroundColor: primary }} />
      </div>

      {heroStyle === 'dark-split' ? (
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-7 space-y-1.5 pt-0.5">
            <div className="h-2.5 w-4/5 rounded-sm" style={{ backgroundColor: ink }} />
            <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: muted }} />
            <div className="flex gap-1 pt-1">
              <span className="h-3 w-10 rounded-xs" style={{ backgroundColor: primary }} />
              <span className="h-3 w-7 rounded-xs" style={{ backgroundColor: accent }} />
            </div>
          </div>
          <div
            className="col-span-5 flex h-14 flex-col justify-between rounded-md border border-white/10 p-1.5"
            style={{ backgroundColor: surface }}
          >
            <div className="h-5 w-full rounded-xs opacity-25" style={{ backgroundColor: primary }} />
            <div className="grid grid-cols-2 gap-1">
              <span className="h-2 rounded-xs" style={{ backgroundColor: accent, opacity: 0.7 }} />
              <span className="h-2 rounded-xs bg-white/20" />
            </div>
          </div>
        </div>
      ) : heroStyle === 'catalog-grid' ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between rounded-md px-2 py-1" style={{ backgroundColor: surface }}>
            <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: ink }} />
            <span className="h-2.5 w-8 rounded-xs" style={{ backgroundColor: accent }} />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-10 rounded-md border border-black/5 p-1"
                style={{ backgroundColor: surface }}
              >
                <div
                  className="h-4 w-full rounded-xs"
                  style={{ backgroundColor: i === 0 ? primary : muted, opacity: i === 0 ? 0.3 : 0.7 }}
                />
                <div className="mt-1 h-1 w-3/4 rounded-full" style={{ backgroundColor: muted }} />
              </div>
            ))}
          </div>
        </div>
      ) : heroStyle === 'bento-modern' ? (
        <div className="grid h-16 grid-cols-12 gap-1.5">
          <div
            className="col-span-7 flex flex-col justify-between rounded-lg border border-black/5 p-1.5"
            style={{ backgroundColor: surface }}
          >
            <div className="h-2 w-3/4 rounded-sm" style={{ backgroundColor: ink }} />
            <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: muted }} />
            <span className="h-2.5 w-10 rounded-xs" style={{ backgroundColor: primary }} />
          </div>
          <div className="col-span-5 grid grid-rows-2 gap-1.5">
            <div className="rounded-lg border border-black/5 p-1" style={{ backgroundColor: surface }}>
              <span className="block h-1.5 w-1/2 rounded-full" style={{ backgroundColor: accent }} />
            </div>
            <div className="rounded-lg border border-black/5 p-1" style={{ backgroundColor: primary, opacity: 0.16 }} />
          </div>
        </div>
      ) : heroStyle === 'editorial-grid' ? (
        <div className="space-y-1.5">
          <div className="h-3 w-3/4 rounded-xs" style={{ backgroundColor: ink }} />
          <div className="grid grid-cols-12 gap-1.5 pt-0.5">
            <div className="col-span-8 h-11 rounded-sm" style={{ backgroundColor: primary, opacity: 0.16 }} />
            <div className="col-span-4 space-y-1 border-l border-black/10 pl-1.5">
              <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: ink, opacity: 0.6 }} />
              <div className="h-1 w-4/5 rounded-xs" style={{ backgroundColor: muted }} />
              <div className="h-2 w-6 rounded-xs" style={{ backgroundColor: accent }} />
            </div>
          </div>
        </div>
      ) : heroStyle === 'eco-banner' ? (
        <div className="space-y-1.5">
          <div
            className="flex h-11 items-end justify-between rounded-lg p-1.5"
            style={{ backgroundColor: primary, opacity: 0.14 }}
          >
            <div className="h-2 w-1/2 rounded-sm" style={{ backgroundColor: ink }} />
            <span className="h-2.5 w-8 rounded-full" style={{ backgroundColor: primary }} />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-3.5 rounded-sm border border-black/5" style={{ backgroundColor: surface }} />
            ))}
          </div>
        </div>
      ) : (
        /* clean-center */
        <div className="flex flex-col items-center space-y-1.5 py-1 text-center">
          <span className="h-1.5 w-10 rounded-full" style={{ backgroundColor: accent, opacity: 0.6 }} />
          <div className="h-2.5 w-3/5 rounded-sm" style={{ backgroundColor: ink }} />
          <div className="h-1.5 w-4/5 rounded-sm" style={{ backgroundColor: muted }} />
          <span className="mt-0.5 h-3 w-12 rounded-full" style={{ backgroundColor: primary }} />
        </div>
      )}
    </div>
  );
}

/**
 * 视觉参考模板选择（单选，再次点击可取消）。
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
    const aMatch = a.industries.includes(currentIndustryId) ? 1 : 0;
    const bMatch = b.industries.includes(currentIndustryId) ? 1 : 0;
    return bMatch - aMatch;
  });

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-zinc-800">
        视觉与版式模板
        <span className="ml-2 font-normal text-zinc-400">选填</span>
      </p>
      <p className="mb-4 text-xs text-zinc-500">
        与当前行业相关的模板已置顶；点击选中，再次点击取消。
      </p>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {orderedTemplates.map((tpl) => {
          const selected = selectedTemplateId === tpl.id;
          const recommended = tpl.industries.includes(currentIndustryId);
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(selected ? '' : tpl.id)}
              className={`group cursor-pointer rounded-2xl border p-3 text-left transition ${
                selected
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
              }`}
            >
              <TemplateWireframePreview tpl={tpl} />

              <div className="mt-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{tpl.name}</span>
                    {recommended && (
                      <span
                        className={`shrink-0 text-[10px] ${
                          selected ? 'text-zinc-400' : 'text-zinc-400'
                        }`}
                      >
                        推荐
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-0.5 text-[12px] ${
                      selected ? 'text-zinc-400' : 'text-zinc-500'
                    }`}
                  >
                    {tpl.subtitle}
                  </p>
                </div>
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    selected
                      ? 'bg-white text-zinc-900'
                      : 'border border-zinc-300 bg-white'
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
