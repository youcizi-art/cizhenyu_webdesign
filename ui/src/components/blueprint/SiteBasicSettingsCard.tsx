import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Globe,
  ImagePlus,
  Palette,
  Sparkles,
  Check,
} from 'lucide-react';
import type {
  B2bIndustryPreset,
  ColorPalettePreset,
  LocaleOption,
  SiteBlueprint,
} from '../../types/studio';

export interface SiteBasicSettingsCardProps {
  blueprint: SiteBlueprint;
  industries: B2bIndustryPreset[];
  palettes: ColorPalettePreset[];
  localeOptions: LocaleOption[];
  crmLoggedIn: boolean;
  uploadingLogo: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onSelectIndustry: (industry: B2bIndustryPreset) => void;
  onUploadLogo: (file: File) => Promise<void>;
}

/**
 * 站点基本信息设置区：仅「站点主题」为必填，Logo、色彩、行业、多语种与企业信息均可按需选填。
 */
export function SiteBasicSettingsCard({
  blueprint,
  industries,
  palettes,
  localeOptions,
  crmLoggedIn,
  uploadingLogo,
  onChangeBlueprint,
  onSelectIndustry,
  onUploadLogo,
}: SiteBasicSettingsCardProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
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

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              1. 站点定位与基本设置
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            除「站点主题」外其余均为选填；未填写项将由 Agent 结合所选行业自动生成专业配置。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
        >
          <span>{showAdvanced ? '收起品牌详情' : '展开品牌与多语种详情'}</span>
          {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* 必填：站点主题 */}
      <div className="mb-5">
        <label htmlFor="wd-site-topic" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
          <span>站点主题 / 核心业务描述</span>
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
            必填
          </span>
        </label>
        <input
          id="wd-site-topic"
          value={blueprint.topic}
          onChange={(e) => onChangeBlueprint({ topic: e.target.value })}
          placeholder="例如：面向欧美牙科诊所的高精度数字化口内扫描仪 B2B 制造商官网，突出精密公差与 OEM 定制能力"
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
        />
      </div>

      {/* 核心三列：行业预设 + 品牌色彩 + Logo 上传 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* 行业选择 */}
        <div className="rounded-xl border border-zinc-200/70 bg-zinc-50/40 p-3.5">
          <label htmlFor="wd-industry-select" className="mb-2 block text-xs font-medium text-zinc-700">
            所属 B2B 行业（联动默认勾选模块）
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
          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
            {industries.find((i) => i.id === blueprint.industryId)?.tagline}
          </p>
        </div>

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
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10"
                    style={{ background: p.primary }}
                  />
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
            自动存入 <code className="text-zinc-700">seed/media/</code>，未上传则自动生成排版徽标。
          </p>
        </div>
      </div>

      {/* 可展开的品牌详情与多语种 */}
      {showAdvanced && (
        <div className="mt-4 space-y-4 border-t border-zinc-100 pt-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">品牌/公司名称（选填）</label>
              <input
                value={blueprint.displayName}
                onChange={(e) => onChangeBlueprint({ displayName: e.target.value })}
                placeholder="例如：PrecisionTech Solutions"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">品牌 Slogan（选填）</label>
              <input
                value={blueprint.slogan}
                onChange={(e) => onChangeBlueprint({ slogan: e.target.value })}
                placeholder="留空由 Agent 自动撰写"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600">联系邮箱（选填）</label>
              <input
                value={blueprint.contactEmail}
                onChange={(e) => onChangeBlueprint({ contactEmail: e.target.value })}
                placeholder="例如：sales@example.com"
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
              />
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

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={blueprint.enableCrmWidget}
                onChange={(e) => onChangeBlueprint({ enableCrmWidget: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-zinc-300 text-blue-600"
              />
              <span>
                挂载 CRM 在线客服挂件
                {crmLoggedIn ? (
                  <span className="ml-1 text-[11px] text-emerald-600">（CRM 已连接）</span>
                ) : (
                  <span className="ml-1 text-[11px] text-zinc-400">（需先登录 CRM）</span>
                )}
              </span>
            </label>
          </div>
        </div>
      )}
    </section>
  );
}
