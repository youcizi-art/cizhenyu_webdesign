import { Briefcase, Check, Compass, Sparkles } from 'lucide-react';
import type { B2bIndustryPreset, SiteBlueprint, SiteTypeSpec } from '../../types/studio';

export interface StepPositioningProps {
  siteTypes: SiteTypeSpec[];
  blueprint: SiteBlueprint;
  showIndustrySelector: boolean;
  industries: B2bIndustryPreset[];
  onSelectSiteType: (spec: SiteTypeSpec) => void;
  onSelectIndustry: (industry: B2bIndustryPreset) => void;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
}

/**
 * 蓝图向导第 1 步：确定站点定位（站点类型）、核心业务主题（唯一必填）与 B2B 细分行业。
 */
export function StepPositioning({
  siteTypes,
  blueprint,
  showIndustrySelector,
  industries,
  onSelectSiteType,
  onSelectIndustry,
  onChangeBlueprint,
}: StepPositioningProps) {
  const currentIndustry = industries.find((i) => i.id === blueprint.industryId);

  return (
    <div className="space-y-7">
      {/* 1. 核心业务主题（唯一必填，置于最醒目的聚焦位置） */}
      <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50/60 via-white to-white p-5">
        <label
          htmlFor="wd-wizard-topic"
          className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-zinc-900"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span>一句话描述你要建什么网站</span>
          </span>
          <span className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
            唯一必填
          </span>
        </label>
        <textarea
          id="wd-wizard-topic"
          rows={2}
          value={blueprint.topic}
          onChange={(e) => onChangeBlueprint({ topic: e.target.value })}
          placeholder="例如：专注欧美市场的工业阀门与不锈钢管件外贸制造商官网，主打 OEM/ODM 定制与全球批发询盘"
          className="w-full resize-none rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
        />
        <p className="mt-2 text-xs text-zinc-500">
          写清行业、核心产品或目标受众即可；后续所有配置均有智能默认推荐，填完主题后随时可直接生成蓝图。
        </p>
      </div>

      {/* 2. 选择站点类型 */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-zinc-900">选择站点类型</h3>
          </div>
          <span className="text-xs text-zinc-500">自动匹配对应的 CMS 数据模型、页面结构与推荐模板</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {siteTypes.map((st) => {
            const active = st.id === blueprint.siteType;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectSiteType(st)}
                className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-200 ${
                  active
                    ? 'border-blue-600 bg-blue-50/50 shadow-xs ring-2 ring-blue-600/15'
                    : 'border-zinc-200/80 bg-white hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-900">{st.name}</span>
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-zinc-300 bg-white text-transparent group-hover:border-zinc-400'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                    {st.description}
                  </p>
                </div>

                <div className="mt-3">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      st.id === 'b2b'
                        ? 'bg-blue-100/80 text-blue-800'
                        : st.supportsMembership
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'
                          : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {st.badge}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. B2B 细分行业（仅 B2B 类型展示） */}
      {showIndustrySelector && (
        <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/60 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-zinc-600" />
              <h3 className="text-sm font-semibold text-zinc-900">B2B 细分行业（选填）</h3>
            </div>
            <span className="text-xs text-zinc-500">联动预选行业专属栏目模块与视觉版式</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {industries.map((ind) => {
              const active = ind.id === blueprint.industryId;
              return (
                <button
                  key={ind.id}
                  type="button"
                  onClick={() => onSelectIndustry(ind)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-zinc-900 bg-zinc-900 text-white shadow-2xs'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                  <span>{ind.name}</span>
                </button>
              );
            })}
          </div>

          {blueprint.industryId === 'custom' ? (
            <input
              value={blueprint.customIndustryName}
              onChange={(e) => onChangeBlueprint({ customIndustryName: e.target.value })}
              placeholder="输入你的细分行业名称（选填，已默认为你全选可用模块）"
              className="mt-3 w-full max-w-md rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
            />
          ) : currentIndustry?.tagline ? (
            <p className="mt-2.5 text-xs text-zinc-500">{currentIndustry.tagline}</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
