import { useEffect, useState } from 'react';
import { Drawer } from 'antd';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  FolderSync,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { BridgeContext, SiteAuditResponse, SiteProject } from '../../types/studio';

export interface PublishDrawerProps {
  open: boolean;
  site: SiteProject | null;
  context?: BridgeContext;
  busyAction: string | null;
  onClose: () => void;
  onRunAudit: (siteKey: string) => Promise<SiteAuditResponse>;
  onTriggerCmsSetupByAgent: () => void;
  onInjectSeed: (siteKey: string) => Promise<void>;
  onPublishSite: (siteKey: string, domain: string, projectName: string, syncObject: boolean) => Promise<void>;
  onSyncToObject: (siteKey: string, siteOrigin: string) => Promise<void>;
}

/**
 * 站点四维体检（SEO/GEO + UI 审美零裂图 + CMS 契约 + 上线前假数据排雷）与发布交付抽屉。
 */
export function PublishDrawer({
  open,
  site,
  context,
  busyAction,
  onClose,
  onRunAudit,
  onTriggerCmsSetupByAgent,
  onInjectSeed,
  onPublishSite,
  onSyncToObject,
}: PublishDrawerProps) {
  const [audit, setAudit] = useState<SiteAuditResponse | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [domain, setDomain] = useState('');
  const [projectName, setProjectName] = useState('');
  const [syncObject, setSyncObject] = useState(true);

  useEffect(() => {
    if (!open || !site) return;
    setProjectName(`site-${site.siteKey}`);
    setLoadingAudit(true);
    void onRunAudit(site.siteKey)
      .then(setAudit)
      .catch(() => setAudit(null))
      .finally(() => setLoadingAudit(false));
  }, [open, site, onRunAudit]);

  if (!site) return null;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={480}
      title={
        <div className="flex items-center gap-2 text-zinc-900">
          <CloudUpload className="h-4 w-4 text-zinc-900" />
          <span className="font-semibold">交付与上线 · {site.displayName}</span>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 1. SEO/GEO & UI 审美双体检 */}
        <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>质量体检（SEO·GEO / UI 审美 / CMS 契约）</span>
            </div>
            <button
              type="button"
              disabled={loadingAudit}
              onClick={() => {
                setLoadingAudit(true);
                void onRunAudit(site.siteKey)
                  .then(setAudit)
                  .finally(() => setLoadingAudit(false));
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-900 hover:underline"
            >
              <RefreshCw className={`h-3 w-3 ${loadingAudit ? 'animate-spin' : ''}`} />
              <span>刷新体检</span>
            </button>
          </div>

          {loadingAudit && !audit ? (
            <div className="flex items-center gap-2 py-4 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在运行 SEO/GEO、UI 审美零裂图与假数据排雷扫描…</span>
            </div>
          ) : audit ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-white px-3 py-2 ring-1 ring-zinc-200/70">
                  <div className="text-[11px] text-zinc-500">SEO / GEO 得分</div>
                  <div className={`text-base font-bold ${audit.seoGeo.allPassed ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {audit.seoGeo.score} / 100
                  </div>
                </div>
                <div className="rounded-lg bg-white px-3 py-2 ring-1 ring-zinc-200/70">
                  <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <Palette className="h-3 w-3" />
                    <span>UI 审美与零裂图</span>
                  </div>
                  <div className={`text-base font-bold ${audit.uiQuality.allPassed ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {audit.uiQuality.score} / 100
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                {[...audit.uiQuality.checks, ...audit.seoGeo.checks].map((c) => (
                  <div key={c.id} className="flex items-start gap-2 text-[11px]">
                    {c.ok ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    )}
                    <div>
                      <div className="font-medium text-zinc-800">{c.title}</div>
                      {!c.ok && <div className="text-zinc-500">{c.detail}</div>}
                    </div>
                  </div>
                ))}
              </div>

              {/* 上线前假数据排雷提示 */}
              {audit.launchReadiness.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5">
                  <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>上线前真伪排雷提醒（{audit.launchReadiness.warnings.length} 项）</span>
                  </div>
                  <div className="space-y-1 text-[11px] text-amber-900/90">
                    {audit.launchReadiness.warnings.map((w, i) => (
                      <div key={i}>
                        · <strong>{w.title}</strong>（{w.file}）：{w.suggestion}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-zinc-200/70 pt-2 text-[11px]">
                <span className="font-medium text-zinc-700">CMS 三层字段契约</span>
                <span className={audit.cmsContract.valid ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                  {audit.cmsContract.valid
                    ? `通过（${audit.cmsContract.collections.length} 个集合）`
                    : `${audit.cmsContract.errors.length} 项错误`}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {/* 2. CMS 建表与 Seed 数据灌入 */}
        <div className="rounded-2xl border border-zinc-200 bg-white/80 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <Database className="h-4 w-4 text-zinc-900" />
              <span>CMS 集合建模与数据灌入</span>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${context?.cms?.loggedIn ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-500'}`}>
              {context?.cms?.loggedIn ? 'CMS 已登录' : 'CMS 未登录'}
            </span>
          </div>
          <p className="mb-3 text-[11px] leading-relaxed text-zinc-500">
            可由后台 Agent 调用 <code className="text-zinc-700">cmsmcp</code> 幂等建表与配置会员/公开 API 策略，或直接灌入 <code className="text-zinc-700">seed/</code> 多语种数据。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerCmsSetupByAgent();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-zinc-900" />
              <span>由 Agent 建表并切 CMS</span>
            </button>

            <button
              type="button"
              disabled={!context?.cms?.loggedIn || busyAction === 'inject-seed'}
              onClick={() => void onInjectSeed(site.siteKey)}
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-zinc-900/15 transition hover:bg-zinc-800 disabled:opacity-45"
            >
              {busyAction === 'inject-seed' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>一键灌入 seed/ 数据</span>
            </button>
          </div>
        </div>

        {/* 3. Cloudflare 边缘部署 + Site -> Object 运营孵化 */}
        <div className="rounded-2xl border border-zinc-200 bg-white/80 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <CloudUpload className="h-4 w-4 text-zinc-900" />
              <span>发布到 Cloudflare 并转入运营</span>
            </div>
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${context?.cf?.authorized ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {context?.cf?.authorized ? 'CF 已授权' : '请先在顶栏授权 CF'}
            </span>
          </div>

          <div className="mt-3 space-y-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                自定义域名（选填，留空使用默认 *.workers.dev）
              </label>
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="例如：www.example.com"
                className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Cloudflare Worker 服务名
              </label>
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700">
              <input
                type="checkbox"
                checked={syncObject}
                onChange={(e) => setSyncObject(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-300 text-zinc-900"
              />
              <span>部署成功后同步创建/更新 <code className="text-zinc-900">object/{site.siteKey}</code> 运营项目</span>
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={!context?.cf?.authorized || busyAction === 'publish'}
                onClick={() => void onPublishSite(site.siteKey, domain, projectName, syncObject)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:opacity-45"
              >
                {busyAction === 'publish' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{busyAction === 'publish' ? '正在构建部署…' : '一键构建并部署上线'}</span>
              </button>

              <button
                type="button"
                title="不重新部署，仅同步创建或更新 object/ 运营项目"
                disabled={busyAction === 'sync-object'}
                onClick={() => void onSyncToObject(site.siteKey, domain ? `https://${domain}` : '')}
                className="inline-flex items-center gap-1 rounded-full border border-zinc-300/80 bg-white/80 px-3.5 py-2.5 text-xs font-medium text-zinc-700 transition hover:bg-white disabled:opacity-45"
              >
                <FolderSync className="h-3.5 w-3.5" />
                <span>同步 Object</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
