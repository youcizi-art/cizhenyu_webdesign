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

const fieldClass =
  'w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5';

/**
 * 蓝图向导：品牌联系、真实资料、语种与运营埋点。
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

  const isB2b = blueprint.siteType === 'b2b';
  const isAffiliate = blueprint.siteType === 'affiliate';
  const isContentSite = ['blog', 'news', 'affiliate'].includes(blueprint.siteType);
  const isLanding = blueprint.siteType === 'landing';

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-4 text-sm font-medium text-zinc-800">
          {isB2b ? '品牌与联系方式' : isAffiliate ? '评测站点与合规披露' : '站点身份与触点'}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-2 text-sm">
            <span className="font-medium text-zinc-700">品牌 / 站点名称</span>
            <input
              value={blueprint.displayName}
              onChange={(e) => onChangeBlueprint({ displayName: e.target.value })}
              className={fieldClass}
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium text-zinc-700">Slogan</span>
            <input
              value={blueprint.slogan}
              onChange={(e) => onChangeBlueprint({ slogan: e.target.value })}
              placeholder="留空可由 Agent 生成"
              className={fieldClass}
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium text-zinc-700">联系邮箱</span>
            <input
              value={blueprint.contactEmail}
              onChange={(e) => onChangeBlueprint({ contactEmail: e.target.value })}
              placeholder="hello@yourdomain.com"
              className={fieldClass}
            />
          </label>
          {isB2b ? (
            <label className="space-y-2 text-sm">
              <span className="font-medium text-zinc-700">WhatsApp</span>
              <input
                value={blueprint.whatsapp}
                onChange={(e) => onChangeBlueprint({ whatsapp: e.target.value })}
                placeholder="+86 138..."
                className={fieldClass}
              />
            </label>
          ) : null}
        </div>

        {isAffiliate && (
          <div className="mt-4">
            <label className="space-y-2 text-sm block">
              <span className="font-medium text-zinc-700">FTC / 联盟佣金免责声明条</span>
              <textarea
                rows={2}
                value={blueprint.affiliateDisclosure || ''}
                onChange={(e) => onChangeBlueprint({ affiliateDisclosure: e.target.value })}
                placeholder="Disclosure: We independently review every product and may earn an affiliate commission..."
                className={`${fieldClass} resize-none text-xs leading-relaxed`}
              />
            </label>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
          {isB2b && (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={blueprint.enableConversionDock}
                onChange={(e) => onChangeBlueprint({ enableConversionDock: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900"
              />
              启用右下角联系浮窗
            </label>
          )}
          {isContentSite && (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={Boolean(blueprint.enableNewsletter)}
                onChange={(e) => onChangeBlueprint({ enableNewsletter: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900"
              />
              启用 Newsletter 邮件订阅框
            </label>
          )}
          {(isB2b || isLanding) && (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={blueprint.enableCrmWidget}
                onChange={(e) => onChangeBlueprint({ enableCrmWidget: e.target.checked })}
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900"
              />
              CRM 客服挂件
              <span className={`text-xs ${crmLoggedIn ? 'text-zinc-500' : 'text-zinc-400'}`}>
                ({crmLoggedIn ? '已连接' : '未登录'})
              </span>
            </label>
          )}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-zinc-800">真实业务资料</p>
        <p className="mb-3 text-xs text-zinc-500">
          粘贴公司简介、产品型号、资质等，Agent 会优先采用，减少虚构内容。
        </p>
        <textarea
          rows={4}
          value={blueprint.realBusinessMaterials}
          onChange={(e) => onChangeBlueprint({ realBusinessMaterials: e.target.value })}
          placeholder="公司介绍、核心型号、认证、工厂地址…"
          className={`${fieldClass} resize-none leading-relaxed`}
        />
      </div>

      <div>
        <p className="mb-3 text-sm font-medium text-zinc-800">站点语种</p>
        <div className="flex flex-wrap gap-2">
          {localeOptions.map((loc) => {
            const checked = blueprint.locales.includes(loc.code);
            return (
              <button
                key={loc.code}
                type="button"
                onClick={() => toggleLocale(loc.code)}
                className={`cursor-pointer rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                  checked
                    ? 'bg-zinc-900 text-white'
                    : 'bg-[#fafaf8] text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                {loc.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-3 text-sm font-medium text-zinc-800">运营与埋点</p>
        <div className="space-y-3">
          <select
            value={blueprint.linkedObjectProjectId}
            onChange={(e) => onChangeBlueprint({ linkedObjectProjectId: e.target.value })}
            className={`${fieldClass} cursor-pointer appearance-none`}
          >
            <option value="">不关联运营项目</option>
            {objectProjects.map((op) => (
              <option key={op.id} value={op.id}>
                object/{op.folderName} · {op.displayName}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={blueprint.analytics.ga4Id}
              onChange={(e) =>
                onChangeBlueprint({ analytics: { ...blueprint.analytics, ga4Id: e.target.value } })
              }
              placeholder="GA4 ID（G-XXXX）"
              className={fieldClass}
            />
            <input
              value={blueprint.analytics.googleSiteVerification}
              onChange={(e) =>
                onChangeBlueprint({
                  analytics: { ...blueprint.analytics, googleSiteVerification: e.target.value },
                })
              }
              placeholder="GSC 验证 Token"
              className={fieldClass}
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-sm text-zinc-600">
        <span className="text-zinc-400">总览 · </span>
        {siteTypeName}
        {' · '}
        {templateName || '自动模板'}
        {' · '}
        {blueprint.selectedModules.length} 模块
        {' · '}
        {blueprint.locales.length} 语种
      </div>
    </div>
  );
}
