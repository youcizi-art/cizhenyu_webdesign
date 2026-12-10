import { Check, Compass } from 'lucide-react';
import type { SiteTypeSpec } from '../../types/studio';

export interface SiteTypeSelectorCardProps {
  siteTypes: SiteTypeSpec[];
  selectedTypeId: string;
  onSelectSiteType: (spec: SiteTypeSpec) => void;
}

/**
 * 建站蓝图第一步：选择站点类型（默认首推 B2B 品牌与外贸官网，全面开放 8 大站点类型）。
 */
export function SiteTypeSelectorCard({
  siteTypes,
  selectedTypeId,
  onSelectSiteType,
}: SiteTypeSelectorCardProps) {
  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs">
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <Compass className="h-4 w-4 text-blue-600" />
          <h2 className="text-base font-semibold tracking-tight text-zinc-900">
            1. 选择站点类型
          </h2>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
            默认首推 B2B · 支持自由模型与会员权限
          </span>
        </div>
        <p className="mt-0.5 text-xs text-zinc-500">
          切换站点类型会自动匹配对应的 CMS 数据模型、API 权限策略（含会员动态路由）与推荐视觉模板。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {siteTypes.map((st) => {
          const active = st.id === selectedTypeId;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => onSelectSiteType(st)}
              className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                active
                  ? 'border-blue-600 bg-blue-50/45 ring-2 ring-blue-600/15'
                  : 'border-zinc-200/80 bg-white hover:border-zinc-300 hover:bg-zinc-50/70'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-1.5">
                  <span className="text-xs font-semibold text-zinc-900">{st.name}</span>
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-300 bg-white text-transparent'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5" />
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                  {st.description}
                </p>
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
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
    </section>
  );
}
