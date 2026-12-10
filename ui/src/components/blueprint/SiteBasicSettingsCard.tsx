import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  ImagePlus,
  Link2,
  Palette,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  B2bIndustryPreset,
  ColorPalettePreset,
  LocaleOption,
  ObjectProjectSummary,
  SiteBlueprint,
} from '../../types/studio';

const REFERENCE_ASPECTS = ['视觉配色与排版', '首屏与栏目结构', '文案语调与交互'];

export interface SiteBasicSettingsCardProps {
  blueprint: SiteBlueprint;
  showIndustrySelector: boolean;
  industries: B2bIndustryPreset[];
  palettes: ColorPalettePreset[];
  localeOptions: LocaleOption[];
  objectProjects: ObjectProjectSummary[];
  crmLoggedIn: boolean;
  uploadingLogo: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onSelectIndustry: (industry: B2bIndustryPreset) => void;
  onUploadLogo: (file: File) => Promise<void>;
}

/**
 * 站点基本信息设置区：
 * - 仅【站点主题 / 核心业务描述】必填；
 * - 支持 B2B 12+1 行业（含自定义全选）、多参考网站 URL 输入、真实资料粘贴、Object 调研项目导入与营销埋点。
 */
export function SiteBasicSettingsCard({
  blueprint,
  showIndustrySelector,
  industries,
  palettes,
  localeOptions,
  objectProjects,
  crmLoggedIn,
  uploadingLogo,
  onChangeBlueprint,
  onSelectIndustry,
  onUploadLogo,
}: SiteBasicSettingsCardProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [refUrlDraft, setRefUrlDraft] = useState('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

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
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              2. 站点主题、参考网站与基础配置
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            只需填写【站点主题】即可立即进入构建；其余配置（行业、配色、Logo、参考网站、真实资料）均为选填。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
        >
          <span>{showAdvanced ? '收起进阶资料与埋点' : '展开真实资料、多语种与埋点'}</span>
          {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* 唯一必填：站点主题 */}
      <div className="mb-5">
        <label htmlFor="wd-site-topic" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
          <span>站点主题 / 核心业务描述</span>
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
            唯一必填
          </span>
        </label>
        <input
          id="wd-site-topic"
          value={blueprint.topic}
          onChange={(e) => onChangeBlueprint({ topic: e.target.value })}
          placeholder="例如：专注欧美市场的五金紧固件与不锈钢建筑五金制造商官网 / 或：专注 AI 出海工具评测与问答的独立社区"
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
        />
      </div>

      {/* 核心栅格：B2B 行业（按类型显示） + 品牌色板 + Logo 上传 */}
      <div className={`grid grid-cols-1 gap-4 ${showIndustrySelector ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {showIndustrySelector && (
          <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/40 p-3.5">
            <label htmlFor="wd-industry-select" className="mb-2 block text-xs font-medium text-zinc-700">
              B2B 细分行业（联动默认勾选模块）
            </label>
            <select
              id="wd-industry-select"
              value={blueprint.industryId}
              onChange={(e) => {
                const found = industries.find((it) => it.id === e.target.value);
                if (found) onSelectIndustry(found);
              }}
              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs font-medium text-zinc-800 outline-none focus:border-blue-500"
            >
              {industries.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.name}
                </option>
              ))}
            </select>

            {blueprint.industryId === 'custom' ? (
              <input
                value={blueprint.customIndustryName}
                onChange={(e) => onChangeBlueprint({ customIndustryName: e.target.value })}
                placeholder="输入自定义行业名称（选填，已默认全选模块）"
                className="mt-2 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-blue-500"
              />
            ) : (
              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                {industries.find((i) => i.id === blueprint.industryId)?.tagline}
              </p>
            )}
          </div>
        )}

        {/* 品牌色彩 */}
        <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/40 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1 text-xs font-medium text-zinc-700">
              <Palette className="h-3.5 w-3.5 text-zinc-500" />
              品牌色板（选填）
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="自定义主色"
                value={blueprint.primaryColor}
                onChange={(e) => onChangeBlueprint({ primaryColor: e.target.value })}
                className="h-5 w-5 cursor-pointer rounded border border-zinc-200 bg-transparent p-0"
              />
              <input
                type="color"
                aria-label="自定义辅色"
                value={blueprint.accentColor}
                onChange={(e) => onChangeBlueprint({ accentColor: e.target.value })}
                className="h-5 w-5 cursor-pointer rounded border border-zinc-200 bg-transparent p-0"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {palettes.map((p) => {
              const active =
                blueprint.primaryColor.toLowerCase() === p.primary.toLowerCase() &&
                blueprint.accentColor.toLowerCase() === p.accent.toLowerCase();
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onChangeBlueprint({
                      primaryColor: p.primary,
                      accentColor: p.accent,
                      daisyTheme: p.daisyTheme,
                    })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: p.primary }} />
                  <span>{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Logo 上传 */}
        <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/40 p-3.5">
          <div className="mb-2 text-xs font-medium text-zinc-700">品牌 Logo（选填）</div>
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
          <button
            type="button"
            disabled={uploadingLogo}
            onClick={() => logoInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-300 bg-white px-3 py-2.5 text-xs font-medium text-zinc-600 transition hover:border-blue-400 hover:text-blue-600"
          >
            <ImagePlus className="h-4 w-4" />
            <span>
              {uploadingLogo
                ? '正在保存 Logo…'
                : blueprint.logoPath
                  ? `已上传：${blueprint.logoPath.split('/').pop()}`
                  : '点击上传 PNG / SVG Logo'}
            </span>
          </button>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            自动存入 <code className="text-zinc-700">seed/media/</code>，未上传则由 Agent 生成矢量品牌徽标。
          </p>
        </div>
      </div>

      {/* 新增：参考网站多 URL 输入列表 */}
      <div className="mt-4 rounded-xl border border-zinc-200/70 bg-zinc-50/40 p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
            <Link2 className="h-3.5 w-3.5 text-blue-600" />
            参考网站 URL（选填，最多 5 个）
          </span>
          <span className="text-[11px] text-zinc-400">
            构建前 Agent 将自动抓取参考站结构、配色与布局节奏
          </span>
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
            placeholder="输入同行或标杆网站地址，例如：https://linear.app 或 https://www.bosch-industrial.com"
            className="flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
          />
          <button
            type="button"
            disabled={!refUrlDraft.trim() || blueprint.referenceSites.length >= 5}
            onClick={handleAddReferenceSite}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>添加参考站</span>
          </button>
        </div>

        {blueprint.referenceSites.length > 0 && (
          <div className="mt-2.5 space-y-2">
            {blueprint.referenceSites.map((item, idx) => (
              <div
                key={item.url}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-white px-3 py-2"
              >
                <span className="truncate text-xs font-medium text-blue-700">{item.url}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {REFERENCE_ASPECTS.map((asp) => {
                    const checked = item.aspects.includes(asp);
                    return (
                      <button
                        key={asp}
                        type="button"
                        onClick={() => toggleRefAspect(idx, asp)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
                          checked
                            ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200'
                            : 'bg-zinc-100 text-zinc-500 hover:text-zinc-800'
                        }`}
                      >
                        {asp}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    title="移除该参考站"
                    onClick={() =>
                      onChangeBlueprint({
                        referenceSites: blueprint.referenceSites.filter((_, i) => i !== idx),
                      })
                    }
                    className="ml-1 rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 可展开：品牌细节、真实资料包、Object 运营资产导入、多语种与埋点 */}
      {showAdvanced && (
        <div className="mt-4 space-y-4 border-t border-zinc-100 pt-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">品牌/站点名称</label>
              <input
                value={blueprint.displayName}
                onChange={(e) => onChangeBlueprint({ displayName: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">Slogan 标语</label>
              <input
                value={blueprint.slogan}
                onChange={(e) => onChangeBlueprint({ slogan: e.target.value })}
                placeholder="留空由 Agent 自动撰写"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">真实联系邮箱</label>
              <input
                value={blueprint.contactEmail}
                onChange={(e) => onChangeBlueprint({ contactEmail: e.target.value })}
                placeholder="sales@yourdomain.com"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">WhatsApp（转化浮窗）</label>
              <input
                value={blueprint.whatsapp}
                onChange={(e) => onChangeBlueprint({ whatsapp: e.target.value })}
                placeholder="+86 138..."
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">
                粘贴企业/站点真实原始资料（防假数据，Agent 优先采用）
              </label>
              <textarea
                rows={3}
                value={blueprint.realBusinessMaterials}
                onChange={(e) => onChangeBlueprint({ realBusinessMaterials: e.target.value })}
                placeholder="可直接粘贴公司简介、工厂地址、主打产品型号、真实参数或历史介绍文字…"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600">
                  关联已有运营项目（Object → Site 导入调研与关键词资产）
                </label>
                <select
                  value={blueprint.linkedObjectProjectId}
                  onChange={(e) => onChangeBlueprint({ linkedObjectProjectId: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-800 outline-none focus:border-blue-500"
                >
                  <option value="">不关联（独立从零建站）</option>
                  {objectProjects.map((op) => (
                    <option key={op.id} value={op.id}>
                      object/{op.folderName} · {op.displayName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={blueprint.analytics.ga4Id}
                  onChange={(e) =>
                    onChangeBlueprint({ analytics: { ...blueprint.analytics, ga4Id: e.target.value } })
                  }
                  placeholder="GA4 ID (如 G-XXXX)"
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                />
                <input
                  value={blueprint.analytics.googleSiteVerification}
                  onChange={(e) =>
                    onChangeBlueprint({
                      analytics: { ...blueprint.analytics, googleSiteVerification: e.target.value },
                    })
                  }
                  placeholder="GSC 验证 Meta Token"
                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-zinc-600">
                <Globe className="h-3.5 w-3.5" />
                站点语种：
              </span>
              {localeOptions.map((loc) => {
                const checked = blueprint.locales.includes(loc.code);
                return (
                  <button
                    key={loc.code}
                    type="button"
                    onClick={() => toggleLocale(loc.code)}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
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

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={blueprint.enableConversionDock}
                  onChange={(e) => onChangeBlueprint({ enableConversionDock: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
                />
                <span>启用右下角高转化联系浮窗</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={blueprint.enableCrmWidget}
                  onChange={(e) => onChangeBlueprint({ enableCrmWidget: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
                />
                <span>
                  挂载 CRM 客服挂件
                  <span className={`ml-1 text-[11px] ${crmLoggedIn ? 'text-emerald-600' : 'text-zinc-400'}`}>
                    ({crmLoggedIn ? '已连接' : '未登录'})
                  </span>
                </span>
              </label>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
