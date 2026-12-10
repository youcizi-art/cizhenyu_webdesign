import { BarChart3, Building2, Check, FileText, Globe } from 'lucide-react';
import type {
  LocaleOption,
  ObjectProjectSummary,
  SiteBlueprint,
} from '../../types/studio';

export interface StepBrandAndOpsProps {
  blueprint: SiteBlueprint;
  localeOptions: LocaleOption[];
  objectProjects: ObjectProjectSummary[];
  crmLoggedIn: boolean;
  siteTypeName: string;
  templateName: string;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
}

/**
 * 蓝图向导第 4 步（选填）：品牌联系信息、企业真实资料、多语种与运营/埋点接入，附蓝图总览。
 */
export function StepBrandAndOps({
  blueprint,
  localeOptions,
  objectProjects,
  crmLoggedIn,
  siteTypeName,
  templateName,
  onChangeBlueprint,
}: StepBrandAndOpsProps) {
  const toggleLocale = (code: string) => {
    const exists = blueprint.locales.includes(code);
    if (exists && blueprint.locales.length <= 1) return;
    const next = exists
      ? blueprint.locales.filter((c) => c !== code)
      : [...blueprint.locales, code];
    onChangeBlueprint({
      locales: next,
      defaultLocale: next.includes(blueprint.defaultLocale) ? blueprint.defaultLocale : next[0],
    });
  };

  return (
    <div className="space-y-5">
      {/* 卡片 1：品牌信息与转化入口 */}
      <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-5">
        <div className="mb-3.5 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-semibold text-zinc-900">品牌名称与联系方式</h3>
          <span className="text-[11px] text-zinc-400">留空则由 Agent 自动生成占位文案</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-zinc-700">品牌 / 站点名称</span>
            <input
              value={blueprint.displayName}
              onChange={(e) => onChangeBlueprint({ displayName: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-zinc-700">Slogan 品牌标语</span>
            <input
              value={blueprint.slogan}
              onChange={(e) => onChangeBlueprint({ slogan: e.target.value })}
              placeholder="例如：Precision Valves Engineered for Global Industry"
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-zinc-700">真实联系邮箱</span>
            <input
              value={blueprint.contactEmail}
              onChange={(e) => onChangeBlueprint({ contactEmail: e.target.value })}
              placeholder="sales@yourdomain.com"
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-zinc-700">WhatsApp（转化浮窗直连）</span>
            <input
              value={blueprint.whatsapp}
              onChange={(e) => onChangeBlueprint({ whatsapp: e.target.value })}
              placeholder="+86 138..."
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-5 border-t border-zinc-200/70 pt-3.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={blueprint.enableConversionDock}
              onChange={(e) => onChangeBlueprint({ enableConversionDock: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
            />
            <span>启用右下角高转化联系浮窗</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
            <input
              type="checkbox"
              checked={blueprint.enableCrmWidget}
              onChange={(e) => onChangeBlueprint({ enableCrmWidget: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
            />
            <span>
              挂载 CRM 在线客服挂件
              <span className={`ml-1 text-[11px] ${crmLoggedIn ? 'text-emerald-600' : 'text-zinc-400'}`}>
                ({crmLoggedIn ? '已连接' : '未登录'})
              </span>
            </span>
          </label>
        </div>
      </div>

      {/* 卡片 2：真实资料与多语种 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-5">
          <div className="mb-2.5 flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-zinc-900">粘贴真实业务资料</h3>
          </div>
          <p className="mb-2.5 text-[11px] text-zinc-500">
            提供真实公司简介、产品型号、工厂资质或参数，Agent 会优先采用，避免虚构数据。
          </p>
          <textarea
            rows={4}
            value={blueprint.realBusinessMaterials}
            onChange={(e) => onChangeBlueprint({ realBusinessMaterials: e.target.value })}
            placeholder="可直接粘贴公司介绍、核心型号参数、认证证书、工厂地址等原始文字…"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-zinc-900 outline-none focus:border-blue-500"
          />
        </div>

        <div className="space-y-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-4 sm:p-5">
          {/* 站点语种 */}
          <div>
            <div className="mb-2.5 flex items-center gap-2">
              <Globe className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-zinc-900">站点支持语种</h3>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {localeOptions.map((loc) => {
                const checked = blueprint.locales.includes(loc.code);
                return (
                  <button
                    key={loc.code}
                    type="button"
                    onClick={() => toggleLocale(loc.code)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      checked
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                    <span>{loc.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 运营项目与埋点 */}
          <div className="space-y-2.5 border-t border-zinc-200/70 pt-3.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-zinc-900">运营资产与统计埋点</h3>
            </div>

            <select
              value={blueprint.linkedObjectProjectId}
              onChange={(e) => onChangeBlueprint({ linkedObjectProjectId: e.target.value })}
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-800 outline-none focus:border-blue-500"
            >
              <option value="">不关联运营项目（独立从零建站）</option>
              {objectProjects.map((op) => (
                <option key={op.id} value={op.id}>
                  导入 object/{op.folderName} · {op.displayName}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={blueprint.analytics.ga4Id}
                onChange={(e) =>
                  onChangeBlueprint({ analytics: { ...blueprint.analytics, ga4Id: e.target.value } })
                }
                placeholder="GA4 ID (如 G-XXXX)"
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
              />
              <input
                value={blueprint.analytics.googleSiteVerification}
                onChange={(e) =>
                  onChangeBlueprint({
                    analytics: { ...blueprint.analytics, googleSiteVerification: e.target.value },
                  })
                }
                placeholder="GSC 验证 Meta Token"
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 最终蓝图配置总览 */}
      <div className="rounded-2xl border border-blue-200/80 bg-blue-50/45 px-4 py-3.5">
        <div className="mb-1.5 text-xs font-semibold text-blue-950">当前蓝图配置总览</div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-700 sm:grid-cols-4">
          <div>
            <span className="text-zinc-400">站点类型：</span>
            <strong className="text-zinc-900">{siteTypeName}</strong>
          </div>
          <div>
            <span className="text-zinc-400">视觉模板：</span>
            <strong className="text-zinc-900">{templateName || '自动匹配'}</strong>
          </div>
          <div>
            <span className="text-zinc-400">栏目模块：</span>
            <strong className="text-zinc-900">{blueprint.selectedModules.length} 个</strong>
          </div>
          <div>
            <span className="text-zinc-400">语种 / 参考站：</span>
            <strong className="text-zinc-900">
              {blueprint.locales.length} 语种 · {blueprint.referenceSites.length} 参考站
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}
