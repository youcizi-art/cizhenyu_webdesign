import { Check, LayoutGrid } from 'lucide-react';
import type { TemplateRecipeCard } from '../../types/studio';

export interface TemplateGalleryCardProps {
  templates: TemplateRecipeCard[];
  selectedTemplateId: string;
  currentIndustryId: string;
  onSelectTemplate: (templateId: string) => void;
}

/**
 * 视觉参考模板微型骨架预览：用纯矢量结构呈现不同 B2B 模板的首屏与布局特征。
 */
function TemplateWireframePreview({ tpl }: { tpl: TemplateRecipeCard }) {
  const { bg, surface, primary, accent, heroStyle } = tpl.previewTheme;
  const isDarkHero = heroStyle === 'dark-split';

  return (
    <div
      className="relative h-32 w-full overflow-hidden rounded-lg border border-black/5 p-2.5 transition-transform duration-300 group-hover:scale-[1.01]"
      style={{ backgroundColor: bg }}
    >
      {/* 模拟顶栏 */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: primary }} />
          <span
            className="h-1.5 w-10 rounded-full opacity-70"
            style={{ backgroundColor: isDarkHero ? '#e2e8f0' : '#334155' }}
          />
        </div>
        <div className="flex items-center gap-1">
          <span className="h-1 w-4 rounded-full bg-zinc-400/40" />
          <span className="h-1 w-4 rounded-full bg-zinc-400/40" />
          <span className="h-2.5 w-7 rounded-full" style={{ backgroundColor: primary }} />
        </div>
      </div>

      {/* 模拟首屏 */}
      {heroStyle === 'dark-split' || heroStyle === 'catalog-grid' ? (
        <div className="grid grid-cols-12 gap-2">
          <div className="col-span-7 space-y-1.5 pt-1">
            <div
              className="h-2.5 w-4/5 rounded-sm"
              style={{ backgroundColor: isDarkHero ? '#f8fafc' : '#0f172a' }}
            />
            <div className="h-1.5 w-full rounded-sm bg-zinc-400/40" />
            <div className="flex gap-1 pt-1">
              <span className="h-3 w-10 rounded-xs" style={{ backgroundColor: primary }} />
              <span className="h-3 w-8 rounded-xs" style={{ backgroundColor: accent }} />
            </div>
          </div>
          <div
            className="col-span-5 h-14 rounded-md border border-white/10 p-1.5"
            style={{ backgroundColor: surface }}
          >
            <div className="h-full w-full rounded-xs opacity-20" style={{ backgroundColor: primary }} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-1.5 py-1 text-center">
          <span className="h-1.5 w-12 rounded-full opacity-35" style={{ backgroundColor: primary }} />
          <div className="h-2.5 w-3/5 rounded-sm bg-zinc-800/85" />
          <div className="h-1.5 w-4/5 rounded-sm bg-zinc-400/45" />
          <span className="mt-0.5 h-3 w-12 rounded-full" style={{ backgroundColor: primary }} />
        </div>
      )}

      {/* 模拟下方 3 列内容骨架 */}
      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-8 rounded-md border border-black/5 p-1"
            style={{ backgroundColor: surface }}
          >
            <div
              className="mb-1 h-1.5 w-1/2 rounded-xs opacity-60"
              style={{ backgroundColor: i === 1 ? accent : primary }}
            />
            <div className="h-1 w-full rounded-xs bg-zinc-400/35" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 视觉参考模板卡片选择区（单选，再次点击可取消参考）。
 */
export function TemplateGalleryCard({
  templates,
  selectedTemplateId,
  currentIndustryId,
  onSelectTemplate,
}: TemplateGalleryCardProps) {
  // 将与当前所选行业专属对应的模板置顶，方便用户第一时间定位
  const orderedTemplates = [...templates].sort((a, b) => {
    const aMatch = a.industries.includes(currentIndustryId) ? 1 : 0;
    const bMatch = b.industries.includes(currentIndustryId) ? 1 : 0;
    return bMatch - aMatch;
  });

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              3. 选择视觉与版式参考模板（选填）
            </h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">
              共 {templates.length} 套 · 与行业一一对应
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            底层保持统一 Astro v7 高性能内核，切换 B2B 细分行业会自动匹配对应专属模板；也可自由任选其他版式作为设计蓝本。
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {orderedTemplates.map((tpl) => {
          const selected = selectedTemplateId === tpl.id;
          const recommended = tpl.industries.includes(currentIndustryId);
          return (
            <div
              key={tpl.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectTemplate(selected ? '' : tpl.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTemplate(selected ? '' : tpl.id);
                }
              }}
              className={`group relative flex cursor-pointer flex-col rounded-xl border p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                selected
                  ? 'border-blue-600 bg-blue-50/30 ring-2 ring-blue-600/20'
                  : 'border-zinc-200/80 bg-white hover:border-zinc-300'
              }`}
            >
              <TemplateWireframePreview tpl={tpl} />

              <div className="mt-3 flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-semibold text-zinc-900">{tpl.name}</h3>
                    {recommended ? (
                      <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200/80">
                        当前行业专属
                      </span>
                    ) : tpl.badge ? (
                      <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                        {tpl.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500">{tpl.subtitle}</p>
                </div>

                <div
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                    selected
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-300 bg-white text-transparent'
                  }`}
                >
                  <Check className="h-3 w-3" />
                </div>
              </div>

              <ul className="mt-2.5 space-y-1 border-t border-zinc-100 pt-2.5 text-[11px] leading-relaxed text-zinc-500">
                {tpl.layoutHighlights.slice(0, 2).map((hl, idx) => (
                  <li key={idx} className="line-clamp-1">
                    · {hl}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
