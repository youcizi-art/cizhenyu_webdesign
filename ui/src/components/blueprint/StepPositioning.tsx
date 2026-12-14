import { Check } from 'lucide-react';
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
 * 定位编辑面板（非独立向导步骤）：创建站点时已采集，此处仅供按需修改。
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
  return (
    <div className="space-y-6">
      <div>
        <label
          htmlFor="wd-wizard-topic"
          className="mb-2.5 block text-sm font-medium text-zinc-800"
        >
          一句话描述
        </label>
        <textarea
          id="wd-wizard-topic"
          rows={3}
          value={blueprint.topic}
          onChange={(e) => onChangeBlueprint({ topic: e.target.value })}
          placeholder="例如：面向欧美市场的工业阀门制造商官网…"
          className="w-full resize-none rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-[15px] leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
        />
      </div>

      <div>
        <p className="mb-3 text-sm font-medium text-zinc-800">站点类型</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {siteTypes.map((st) => {
            const active = st.id === blueprint.siteType;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectSiteType(st)}
                className={`cursor-pointer rounded-2xl border px-4 py-3.5 text-left transition ${
                  active
                    ? 'border-zinc-900 bg-zinc-900 text-white'
                    : 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-[15px] font-medium leading-snug">{st.name}</span>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      active ? 'bg-white text-zinc-900' : 'border border-zinc-300 bg-white'
                    }`}
                  >
                    {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                  </span>
                </span>
                <span
                  className={`mt-1.5 block text-[13px] leading-relaxed ${
                    active ? 'text-zinc-300' : 'text-zinc-500'
                  }`}
                >
                  {st.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {showIndustrySelector && (
        <div>
          <p className="mb-3 text-sm font-medium text-zinc-800">
            细分行业
            <span className="ml-2 font-normal text-zinc-400">选填</span>
          </p>
          <div className="relative">
            <select
              value={blueprint.industryId || ''}
              onChange={(e) => {
                const id = e.target.value;
                if (!id) {
                  onChangeBlueprint({ industryId: '', customIndustryName: '' });
                  return;
                }
                const ind = industries.find((i) => i.id === id);
                if (ind) onSelectIndustry(ind);
                else onChangeBlueprint({ industryId: id });
              }}
              className="w-full cursor-pointer appearance-none rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 pr-10 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
            >
              <option value="">暂不指定行业</option>
              {industries.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.name}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400">
              ▾
            </span>
          </div>
          {blueprint.industryId === 'custom' ? (
            <input
              value={blueprint.customIndustryName}
              onChange={(e) => onChangeBlueprint({ customIndustryName: e.target.value })}
              placeholder="输入你的细分行业名称"
              className="mt-3 w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
            />
          ) : blueprint.industryId ? (
            <p className="mt-2.5 text-sm text-zinc-500">
              {industries.find((i) => i.id === blueprint.industryId)?.tagline}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
