import { Loader2, Puzzle } from 'lucide-react';
import type { SiteBlueprint } from '../../types/studio';

export interface PreviewWidgetsPanelProps {
  blueprint: SiteBlueprint | null;
  busy?: boolean;
  open: boolean;
  onClose: () => void;
  onPatch: (patch: Partial<SiteBlueprint>) => Promise<void> | void;
}

/**
 * 预览辅助：固定部件勾选（非画布拖拽）。写入 blueprint → rematerialize site.config。
 */
export function PreviewWidgetsPanel({
  blueprint,
  busy = false,
  open,
  onClose,
  onPatch,
}: PreviewWidgetsPanelProps) {
  if (!open) return null;
  const siteType = blueprint?.siteType || 'b2b';
  const showCrm = siteType === 'b2b' || siteType === 'landing';
  const showMemberAuth = true;
  const showDock = siteType === 'b2b' || siteType === 'landing';
  const showNewsletter =
    siteType === 'blog' || siteType === 'news' || siteType === 'affiliate' || siteType === 'knowledge';

  return (
    <div className="absolute right-3 top-12 z-20 w-72 rounded-2xl border border-zinc-200 bg-white/95 p-3 shadow-xl backdrop-blur-md">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
          <Puzzle className="h-3.5 w-3.5" />
          部件开关
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full px-2 py-0.5 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
        >
          关闭
        </button>
      </div>
      <p className="mb-3 text-[11px] leading-relaxed text-zinc-500">
        勾选后自动写入站点配置并刷新预览。仅启用前台部件；线索数据仍在 CMS 对应集合。
      </p>
      {!blueprint ? (
        <p className="text-xs text-zinc-500">蓝图未加载</p>
      ) : (
        <div className="space-y-2">
          {showCrm && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-[#fafaf8] px-2.5 py-2 text-xs text-zinc-700 ring-1 ring-zinc-200">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={busy}
                checked={Boolean(blueprint.enableCrmWidget)}
                onChange={(e) => void onPatch({ enableCrmWidget: e.target.checked })}
              />
              <span>
                <span className="font-medium text-zinc-900">CRM / 询盘浮层</span>
                <span className="mt-0.5 block text-[11px] text-zinc-500">
                  勾选即写入配置并注入挂件（同转化 Dock）；与蓝图、部署页同源
                </span>
              </span>
            </label>
          )}
          {showMemberAuth && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-[#fafaf8] px-2.5 py-2 text-xs text-zinc-700 ring-1 ring-zinc-200">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={busy}
                checked={Boolean(blueprint.enableMemberAuthWidget)}
                onChange={(e) => void onPatch({ enableMemberAuthWidget: e.target.checked })}
              />
              <span>
                <span className="font-medium text-zinc-900">会员登录态</span>
                <span className="mt-0.5 block text-[11px] text-zinc-500">
                  只读镜像 my 登录状态；登录/退出仍回会员中心。挂载点 #cz-member-auth
                </span>
              </span>
            </label>
          )}
          {showDock && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-[#fafaf8] px-2.5 py-2 text-xs text-zinc-700 ring-1 ring-zinc-200">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={busy}
                checked={Boolean(blueprint.enableConversionDock)}
                onChange={(e) => void onPatch({ enableConversionDock: e.target.checked })}
              />
              <span>
                <span className="font-medium text-zinc-900">转化 Dock（WhatsApp / Email）</span>
                <span className="mt-0.5 block text-[11px] text-zinc-500">快捷联系条，依赖蓝图中的联系方式</span>
              </span>
            </label>
          )}
          {showNewsletter && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-[#fafaf8] px-2.5 py-2 text-xs text-zinc-700 ring-1 ring-zinc-200">
              <input
                type="checkbox"
                className="mt-0.5"
                disabled={busy}
                checked={Boolean(blueprint.enableNewsletter)}
                onChange={(e) => void onPatch({ enableNewsletter: e.target.checked })}
              />
              <span>
                <span className="font-medium text-zinc-900">Newsletter 订阅框</span>
                <span className="mt-0.5 block text-[11px] text-zinc-500">内容站邮件订阅入口</span>
              </span>
            </label>
          )}
          {!showCrm && !showMemberAuth && !showDock && !showNewsletter && (
            <p className="text-xs text-zinc-500">当前站点类型暂无可切换部件。</p>
          )}
          {busy && (
            <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
              <Loader2 className="h-3 w-3 animate-spin" />
              正在写入配置…
            </div>
          )}
        </div>
      )}
    </div>
  );
}
