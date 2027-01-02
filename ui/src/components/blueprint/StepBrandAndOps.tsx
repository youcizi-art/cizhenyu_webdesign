import { useRef } from 'react';
import { FileUp, Trash2 } from 'lucide-react';
import type {
  LocaleOption,
  MaterialDocEntry,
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
  uploadingMaterial?: boolean;
  onChangeBlueprint: (patch: Partial<SiteBlueprint>) => void;
  onUploadMaterial?: (file: File) => Promise<void>;
  onRemoveMaterial?: (id: string) => Promise<void>;
}

const fieldClass =
  'w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-[15px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5';

const MATERIAL_ACCEPT =
  '.doc,.docx,.docm,.ppt,.pptx,.xls,.xlsx,.xlsm,.odt,.ods,.odp,.rtf,.epub,.csv,.pdf,.txt,.md,.markdown';

/**
 * 建站向导「站点设置」附带资料：品牌联系、真实资料、语种与运营埋点（全部选填）。
 */
export function StepBrandAndOps({
  blueprint,
  localeOptions,
  objectProjects,
  crmLoggedIn,
  siteTypeName,
  templateName,
  uploadingMaterial = false,
  onChangeBlueprint,
  onUploadMaterial,
  onRemoveMaterial,
}: StepBrandAndOpsProps) {
  const materialInputRef = useRef<HTMLInputElement | null>(null);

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
  const contentMode = blueprint.contentSourceMode === 'materials' ? 'materials' : 'agent';
  const materialDocs: MaterialDocEntry[] = Array.isArray(blueprint.materialDocs)
    ? blueprint.materialDocs
    : [];

  return (
    <div className="space-y-8">
      <div>
        <p className="mb-1 text-sm font-medium text-zinc-800">
          {isB2b ? '品牌与联系方式' : isAffiliate ? '评测站点与合规披露' : '站点身份与触点'}
          <span className="ml-2 font-normal text-zinc-400">全部选填</span>
        </p>
        <p className="mb-4 text-xs leading-relaxed text-zinc-500">
          可留空，后续在 Agent 对话中再补；有现成资料时填上能减少臆造。
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-2 text-sm">
            <span className="font-medium text-zinc-700">
              品牌 / 站点名称
              <span className="ml-2 font-normal text-zinc-400">选填</span>
            </span>
            <input
              value={blueprint.displayName}
              onChange={(e) => onChangeBlueprint({ displayName: e.target.value })}
              className={fieldClass}
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium text-zinc-700">
              Slogan
              <span className="ml-2 font-normal text-zinc-400">选填</span>
            </span>
            <input
              value={blueprint.slogan}
              onChange={(e) => onChangeBlueprint({ slogan: e.target.value })}
              placeholder="留空可由 Agent 生成"
              className={fieldClass}
            />
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium text-zinc-700">
              联系邮箱
              <span className="ml-2 font-normal text-zinc-400">选填</span>
            </span>
            <input
              value={blueprint.contactEmail}
              onChange={(e) => onChangeBlueprint({ contactEmail: e.target.value })}
              placeholder="hello@yourdomain.com"
              className={fieldClass}
            />
          </label>
          {isB2b ? (
            <label className="space-y-2 text-sm">
              <span className="font-medium text-zinc-700">
                WhatsApp
                <span className="ml-2 font-normal text-zinc-400">选填</span>
              </span>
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
            <div className="space-y-1.5">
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
              {blueprint.enableCrmWidget ? (
                <p className="pl-6 text-xs leading-relaxed text-zinc-500">
                  将注入官方挂件脚本；与预览「部件开关」、部署页同一状态。正式域名在「交付与上线」勾选挂件后再登记。
                </p>
              ) : (
                <p className="pl-6 text-xs leading-relaxed text-zinc-400">
                  未勾选则不注入挂件；预览或部署时仍可随时打开同一开关。
                </p>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={Boolean(blueprint.enableMemberAuthWidget)}
                onChange={(e) =>
                  onChangeBlueprint({ enableMemberAuthWidget: e.target.checked })
                }
                className="h-4 w-4 rounded border-zinc-300 text-zinc-900"
              />
              会员登录态挂件
            </label>
            <p className="pl-6 text-xs leading-relaxed text-zinc-500">
              展示站只读 my 登录状态；登录/退出跳转会员中心。发布时会把本站 Origin 写入 CMS
              前端站点白名单。
            </p>
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-zinc-800">
          真实业务资料
          <span className="ml-2 font-normal text-zinc-400">选填</span>
        </p>
        <p className="mb-3 text-xs leading-relaxed text-zinc-500">
          默认由 Agent 自撰文案。上传文档会在本机转为 Markdown（不上传云端）；扫描件 PDF
          暂不支持。有资料时可切「资料优先」。
        </p>

        <div className="mb-3 inline-flex rounded-2xl border border-zinc-200 bg-[#f4f4f5] p-1">
          {(
            [
              { id: 'agent' as const, label: 'Agent 自撰（默认）' },
              { id: 'materials' as const, label: '资料优先' },
            ] as const
          ).map((opt) => {
            const active = contentMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeBlueprint({ contentSourceMode: opt.id })}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/80'
                    : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <textarea
          rows={4}
          value={blueprint.realBusinessMaterials}
          onChange={(e) => onChangeBlueprint({ realBusinessMaterials: e.target.value })}
          placeholder="也可粘贴：公司介绍、核心型号、认证、工厂地址…"
          className={`${fieldClass} mb-3 resize-none leading-relaxed`}
        />

        {onUploadMaterial ? (
          <div className="space-y-2">
            <input
              ref={materialInputRef}
              type="file"
              accept={MATERIAL_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onUploadMaterial(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploadingMaterial || materialDocs.length >= 5}
              onClick={() => materialInputRef.current?.click()}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-[#fafaf8] px-4 py-3 text-sm font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileUp className="h-4 w-4" />
              <span>
                {uploadingMaterial
                  ? '正在本地转换…'
                  : materialDocs.length >= 5
                    ? '已达上限（5 份）'
                    : '上传 Word / Excel / PPT / PDF / Markdown（本地转换）'}
              </span>
            </button>

            {materialDocs.length > 0 ? (
              <ul className="space-y-1.5">
                {materialDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-800">{doc.name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {doc.status === 'error'
                          ? doc.error || '转换失败'
                          : `${doc.chars || 0} 字 · ${doc.staged ? '已暂存' : '已就绪'}`}
                      </p>
                    </div>
                    {onRemoveMaterial ? (
                      <button
                        type="button"
                        title="移除"
                        disabled={uploadingMaterial}
                        onClick={() => void onRemoveMaterial(doc.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-zinc-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <div>
        <p className="mb-3 text-sm font-medium text-zinc-800">
          站点语种
          <span className="ml-2 font-normal text-zinc-400">选填 · 默认已选</span>
        </p>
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
        <p className="mb-2 text-sm font-medium text-zinc-800">
          运营关联
          <span className="ml-2 font-normal text-zinc-400">选填</span>
        </p>
        <p className="mb-3 text-xs leading-relaxed text-zinc-500">
          GA4 由 CRM 挂件代码承载；GSC 验证走部署/站点工具，勿在此手填 Token。上方可勾选「CRM
          客服挂件」。
        </p>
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
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-sm text-zinc-600">
        <span className="text-zinc-400">摘要 · </span>
        {siteTypeName}
        {templateName ? ` · ${templateName}` : ''}
        {' · '}
        {blueprint.locales.length} 语种
        {' · '}
        文案 {contentMode === 'materials' ? '资料优先' : 'Agent 自撰'}
      </div>
    </div>
  );
}
