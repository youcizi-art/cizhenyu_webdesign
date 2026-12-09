import { useEffect, useState } from 'react';
import { Drawer } from 'antd';
import {
  CheckCircle2,
  CloudUpload,
  Database,
  Loader2,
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
  onPublishSite: (siteKey: string, domain: string, projectName: string) => Promise<void>;
}

/**
 * 站点合规体检、CMS 数据同步与 Cloudflare 边缘一键上线抽屉。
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
}: PublishDrawerProps) {
  const [audit, setAudit] = useState<SiteAuditResponse | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [domain, setDomain] = useState('');
  const [projectName, setProjectName] = useState('');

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
      width={460}
      title={
        <div className="flex items-center gap-2 text-zinc-900">
          <CloudUpload className="h-4 w-4 text-blue-600" />
          <span className="font-semibold">交付与上线 · {site.displayName}</span>
        </div>
      }
    >
      <div className="space-y-5">
        {/* 1. SEO / GEO & CMS 契约体检 */}
        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>SEO / GEO 与 CMS 契约体检</span>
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
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
            >
              <RefreshCw className={`h-3 w-3 ${loadingAudit ? 'animate-spin' : ''}`} />
              <span>重新体检</span>
            </button>
          </div>

          {loadingAudit && !audit ? (
            <div className="flex items-center gap-2 py-4 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在检查页面 H1、Schema、llms.txt 与集合契约…</span>
            </div>
          ) : audit ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 ring-1 ring-zinc-200/70">
                <span className="text-xs text-zinc-600">SEO / GEO 综合得分</span>
                <span
                  className={`text-sm font-bold ${
                    audit.seoGeo.allPassed ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {audit.seoGeo.score} / 100
                </span>
              </div>

              <div className="space-y-1.5">
                {audit.seoGeo.checks.map((c) => (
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

              <div className="border-t border-zinc-200/70 pt-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-700">CMS 三层字段契约校验</span>
                  <span
                    className={
                      audit.cmsContract.valid ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'
                    }
                  >
                    {audit.cmsContract.valid
                      ? `通过（${audit.cmsContract.collections.length} 个集合）`
                      : `${audit.cmsContract.errors.length} 项错误`}
                  </span>
                </div>
                {!audit.cmsContract.valid && (
                  <ul className="mt-1 space-y-0.5 text-red-600">
                    {audit.cmsContract.errors.slice(0, 4).map((e, i) => (
                      <li key={i}>· {e}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* 2. CMS 建表与 Seed 数据灌入 */}
        <div className="rounded-xl border border-zinc-200/80 bg-white p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <Database className="h-4 w-4 text-blue-600" />
              <span>CMS 后台集合建模与数据上云</span>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                context?.cms?.loggedIn
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-zinc-100 text-zinc-500'
              }`}
            >
              {context?.cms?.loggedIn ? 'CMS 已登录' : 'CMS 未登录'}
            </span>
          </div>
          <p className="mb-3 text-[11px] leading-relaxed text-zinc-500">
            先让后台 Agent 调用 <code className="text-zinc-700">cmsmcp</code> 幂等建表并切换数据源，或直接一键将 <code className="text-zinc-700">seed/</code> 多语种数据与图片灌入 CMS。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onTriggerCmsSetupByAgent();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              <span>由 Agent 建表并切 CMS</span>
            </button>

            <button
              type="button"
              disabled={!context?.cms?.loggedIn || busyAction === 'inject-seed'}
              onClick={() => void onInjectSeed(site.siteKey)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-45"
            >
              {busyAction === 'inject-seed' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>一键灌入 seed/ 数据</span>
            </button>
          </div>
        </div>

        {/* 3. Cloudflare 边缘部署 */}
        <div className="rounded-xl border border-zinc-200/80 bg-white p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
              <CloudUpload className="h-4 w-4 text-blue-600" />
              <span>构建并发布到 Cloudflare 边缘网络</span>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                context?.cf?.authorized
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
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
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Cloudflare Worker 服务名
              </label>
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50/50 px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <button
              type="button"
              disabled={!context?.cf?.authorized || busyAction === 'publish'}
              onClick={() => void onPublishSite(site.siteKey, domain, projectName)}
              className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-45"
            >
              {busyAction === 'publish' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{busyAction === 'publish' ? '正在构建并部署上线…' : '一键构建并部署上线'}</span>
            </button>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
