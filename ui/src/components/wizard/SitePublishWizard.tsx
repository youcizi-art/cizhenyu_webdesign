import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CloudUpload,
  Database,
  FolderSync,
  Loader2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Bot,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { SitePublishAgentBrief } from '../../lib/agentPrompts';
import type { BridgeContext, SiteAuditResponse, SiteProject } from '../../types/studio';
import {
  CmsJobOverlay,
  advanceJobSteps,
  createBootstrapJobSteps,
  createInjectSeedJobSteps,
  finalizeJobSteps,
  jobTitle,
  type CmsJobKind,
  type CmsJobOverlayState,
} from './CmsJobOverlay';
import {
  matchZoneForHost,
  pagesProjectNameFromHost,
  resolveHostname,
  subdomainFromHost,
  supportsStaticDeploy,
} from './hostnameUtils';

const STEPS = [
  { id: 'audit', index: '01', title: '质量体检', subtitle: 'SEO·GEO、UI 审美与上线门禁' },
  { id: 'mode', index: '02', title: '部署方式', subtitle: '静态 / CMS · 新建 / 更新' },
  { id: 'config', index: '03', title: '部署配置', subtitle: '域名与项目（更新可跳过）' },
  { id: 'launch', index: '04', title: '确认上线', subtitle: '核对后一键构建部署' },
] as const;

type StepIndex = 0 | 1 | 2 | 3;

export type DeployHandoff = {
  siteKey?: string;
  mode?: string;
  cmsWorkerName?: string;
  cmsOrigin?: string;
  hostnames?: string[];
  primaryHost?: string;
  projectName?: string;
  displayName?: string;
  clearRebuild?: boolean;
  deployTarget?: string;
  zoneName?: string;
  consumedAt?: string;
};

export interface SitePublishWizardProps {
  site: SiteProject;
  context?: BridgeContext;
  busyAction: string | null;
  onClose: () => void;
  onRefreshContext?: () => Promise<unknown>;
  onRunAudit: (siteKey: string) => Promise<SiteAuditResponse>;
  onTriggerCmsSetupByAgent: () => void;
  /** 关闭向导并把当前部署说明填入输入框（不自动发送） */
  onTriggerPublishByAgent: (brief: SitePublishAgentBrief) => void;
  onInjectSeed: (
    siteKey: string,
    opts?: { silent?: boolean },
  ) => Promise<{ ok: boolean; result?: unknown; error?: string } | null>;
  onBootstrapCms: (
    siteKey: string,
    opts?: { clearRebuild?: boolean; silent?: boolean },
  ) => Promise<{ ok: boolean; result?: { logs?: string[] }; error?: string } | null>;
  onLoadHandoff: (siteKey: string) => Promise<DeployHandoff | null>;
  onPublishSite: (
    siteKey: string,
    domain: string,
    projectName: string,
    syncObject: boolean,
    extra?: {
      hostnames?: string[];
      cmsWorkerName?: string;
      publishMode?: 'static' | 'cms';
      deployMode?: 'create' | 'update';
      clearRebuild?: boolean;
      skipExistingSeed?: boolean;
      enableCrmWidget?: boolean;
      enableMemberAuthWidget?: boolean;
      crmRegistration?: {
        mode: 'create' | 'attach' | 'skip';
        siteId?: string;
        siteName?: string;
      };
    },
  ) => Promise<void>;
  onSyncToObject: (siteKey: string, siteOrigin: string) => Promise<void>;
  onOpenHostedDomains?: () => void | Promise<void>;
  /** 与蓝图 / 预览「部件开关」同源：写入 enableCrmWidget 并 rematerialize */
  onToggleCrmWidget?: (enabled: boolean) => Promise<void> | void;
  /** 与蓝图 / 预览同源：会员登录态挂件 */
  onToggleMemberAuthWidget?: (enabled: boolean) => Promise<void> | void;
}

type CrmRegMode = 'create' | 'attach' | 'skip';

type CrmSiteOption = {
  id: string;
  name: string;
  primary_host?: string;
  hosts?: Array<string | { host?: string }>;
};

function resolveInitialStep(_site: SiteProject, _context?: BridgeContext): StepIndex {
  return 0;
}

/**
 * 交付与上线全屏向导（视觉对齐建站向导：奶油画布、步骤轨、玻璃面板）。
 */
export function SitePublishWizard({
  site,
  context,
  busyAction,
  onClose,
  onRefreshContext,
  onRunAudit,
  onTriggerCmsSetupByAgent,
  onTriggerPublishByAgent,
  onInjectSeed,
  onBootstrapCms,
  onLoadHandoff,
  onPublishSite,
  onSyncToObject,
  onOpenHostedDomains,
  onToggleCrmWidget,
  onToggleMemberAuthWidget,
}: SitePublishWizardProps) {
  const [step, setStep] = useState<StepIndex>(() => resolveInitialStep(site, context));
  const [audit, setAudit] = useState<SiteAuditResponse | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [refreshingContext, setRefreshingContext] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [subdomain, setSubdomain] = useState('');
  const [projectName, setProjectName] = useState(`site-${site.siteKey}`);
  const [projectNameTouched, setProjectNameTouched] = useState(false);
  const [cmsWorkerName, setCmsWorkerName] = useState('');
  const [handoff, setHandoff] = useState<DeployHandoff | null>(null);
  const [syncObject, setSyncObject] = useState(true);
  const [publishMode, setPublishMode] = useState<'static' | 'cms'>('cms');
  const [deployMode, setDeployMode] = useState<'create' | 'update'>('create');
  /** CMS 新建：clear=清空本站 ns 后重建；overwrite=保留资源但覆盖策略/seed */
  const [cmsCreatePolicy, setCmsCreatePolicy] = useState<'clear' | 'overwrite'>('overwrite');
  const [cmsJob, setCmsJob] = useState<CmsJobOverlayState | null>(null);
  const [crmWidgetOn, setCrmWidgetOn] = useState(Boolean(site.enableCrmWidget));
  const [memberAuthOn, setMemberAuthOn] = useState(Boolean(site.enableMemberAuthWidget));
  const [crmToggleBusy, setCrmToggleBusy] = useState(false);
  const [memberAuthBusy, setMemberAuthBusy] = useState(false);
  const [crmRegMode, setCrmRegMode] = useState<CrmRegMode>('skip');
  const [crmAttachSiteId, setCrmAttachSiteId] = useState('');
  const [crmSites, setCrmSites] = useState<CrmSiteOption[]>([]);
  const [crmSitesLoading, setCrmSitesLoading] = useState(false);
  const [crmSitesError, setCrmSitesError] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const handoffAppliedRef = useRef(false);
  const userSteppedRef = useRef(false);
  const cmsJobTickRef = useRef<number | null>(null);
  const onLoadHandoffRef = useRef(onLoadHandoff);
  const onRunAuditRef = useRef(onRunAudit);
  onLoadHandoffRef.current = onLoadHandoff;
  onRunAuditRef.current = onRunAudit;
  const busy = Boolean(busyAction) || Boolean(cmsJob?.running);
  const publishBusy = busyAction === 'publish' || busyAction === 'publish-static';
  const cfZones = useMemo(
    () =>
      (context?.cf?.zones || [])
        .map((z) => ({ id: z.id, name: String(z.name || '').trim() }))
        .filter((z) => z.name),
    [context?.cf?.zones],
  );
  const allowStaticDeploy = supportsStaticDeploy(site);
  const resolvedDomain = zoneName ? resolveHostname(zoneName, subdomain) : '';
  const effectiveHostnames = useMemo(
    () => (resolvedDomain ? [resolvedDomain] : []),
    [resolvedDomain],
  );

  // 仅在切换站点时重置向导；勿依赖回调引用，否则 busy/notice 重渲染会把步骤打回第一步
  useEffect(() => {
    handoffAppliedRef.current = false;
    userSteppedRef.current = false;
    setProjectName(`site-${site.siteKey}`);
    setProjectNameTouched(false);
    setStep(resolveInitialStep(site, context));
    setZoneName('');
    setSubdomain('');
    setCmsWorkerName('');
    setHandoff(null);
    setSyncObject(true);
    setPublishMode(supportsStaticDeploy(site) ? 'static' : 'cms');
    setDeployMode('create');
    setCmsCreatePolicy('overwrite');
    setCmsJob(null);
    setCrmWidgetOn(Boolean(site.enableCrmWidget));
    setCrmRegMode(site.enableCrmWidget ? 'create' : 'skip');
    setCrmAttachSiteId('');
    setCrmSites([]);
    setCrmSitesError('');
    let cancelled = false;
    void onLoadHandoffRef
      .current(site.siteKey)
      .then((h) => {
        if (cancelled || !h || h.consumedAt || handoffAppliedRef.current) return;
        handoffAppliedRef.current = true;
        setHandoff(h);
        if (h.mode === 'update') setDeployMode('update');
        else setDeployMode('create');
        if (h.clearRebuild) setCmsCreatePolicy('clear');
        // 有 CMS 交接则偏向 CMS 路径
        if (h.cmsOrigin) setPublishMode('cms');
        const primary = h.primaryHost || h.hostnames?.[0] || '';
        if (primary) {
          const zones = (context?.cf?.zones || []).map((z) => ({
            id: z.id,
            name: String(z.name || ''),
          }));
          const zone = matchZoneForHost(primary, zones) || String(h.zoneName || '');
          if (zone) {
            setZoneName(zone);
            setSubdomain(subdomainFromHost(primary, zone));
          }
        }
        if (h.projectName) {
          setProjectName(h.projectName);
          setProjectNameTouched(true);
        }
        if (h.cmsWorkerName) setCmsWorkerName(h.cmsWorkerName);
        if (!userSteppedRef.current && (h.cmsOrigin || h.primaryHost)) {
          setStep((prev) => (prev < 1 ? 1 : prev));
        }
      })
      .catch(() => {
        /* 无交接文件时忽略 */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reset on site switch
  }, [site.siteKey]);

  // 选域后若用户未改过项目名，按主机名自动生成 Pages/Worker 名
  useEffect(() => {
    if (projectNameTouched || !resolvedDomain) return;
    setProjectName(pagesProjectNameFromHost(resolvedDomain));
  }, [resolvedDomain, projectNameTouched]);

  useEffect(() => {
    let cancelled = false;
    setLoadingAudit(true);
    void onRunAuditRef
      .current(site.siteKey)
      .then((res) => {
        if (!cancelled) setAudit(res);
      })
      .catch(() => {
        if (!cancelled) setAudit(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingAudit(false);
      });
    return () => {
      cancelled = true;
    };
  }, [site.siteKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [step]);

  // context 异步刷新后：若用户未手动切步，按最新登录态抬升初始步（绝不回退）
  useEffect(() => {
    if (userSteppedRef.current) return;
    setStep((prev) => {
      const next = resolveInitialStep(site, context);
      return next > prev ? next : prev;
    });
  }, [site, context]);

  useEffect(() => {
    return () => {
      if (cmsJobTickRef.current != null) window.clearInterval(cmsJobTickRef.current);
    };
  }, []);

  const meta = STEPS[step];
  const cmsLoggedIn = Boolean(context?.cms?.loggedIn);
  const crmLoggedIn = Boolean(context?.crm?.loggedIn);
  const showCrmControls = site.siteType === 'b2b' || site.siteType === 'landing';
  const showMemberAuthControls = true;
  const crmEnabled = showCrmControls && crmWidgetOn;
  const cfAuthorized = Boolean(context?.cf?.authorized);
  const bridgeOffline = Boolean(context?.bridgeOffline || context?.ok === false);

  // 外部 bootstrap / 部件开关改写后，与 site 开关对齐
  useEffect(() => {
    setCrmWidgetOn(Boolean(site.enableCrmWidget));
  }, [site.siteKey, site.enableCrmWidget]);

  useEffect(() => {
    setMemberAuthOn(Boolean(site.enableMemberAuthWidget));
  }, [site.siteKey, site.enableMemberAuthWidget]);

  useEffect(() => {
    if (!crmEnabled) {
      setCrmRegMode('skip');
      return;
    }
    if (!crmLoggedIn) {
      setCrmRegMode('skip');
      return;
    }
    setCrmRegMode((prev) => (prev === 'skip' ? 'create' : prev));
  }, [crmEnabled, crmLoggedIn, site.siteKey]);

  const toggleCrmWidget = async (next: boolean) => {
    setCrmWidgetOn(next);
    if (!next) setCrmRegMode('skip');
    else if (crmLoggedIn) setCrmRegMode((prev) => (prev === 'skip' ? 'create' : prev));
    if (!onToggleCrmWidget) return;
    setCrmToggleBusy(true);
    try {
      await onToggleCrmWidget(next);
    } catch {
      setCrmWidgetOn(Boolean(site.enableCrmWidget));
    } finally {
      setCrmToggleBusy(false);
    }
  };

  const toggleMemberAuthWidget = async (next: boolean) => {
    setMemberAuthOn(next);
    if (!onToggleMemberAuthWidget) return;
    setMemberAuthBusy(true);
    try {
      await onToggleMemberAuthWidget(next);
    } catch {
      setMemberAuthOn(Boolean(site.enableMemberAuthWidget));
    } finally {
      setMemberAuthBusy(false);
    }
  };

  useEffect(() => {
    if (!crmEnabled || !crmLoggedIn || (step !== 2 && step !== 3)) return;
    let cancelled = false;
    setCrmSitesLoading(true);
    setCrmSitesError('');
    void fetch('/api/crm/sites')
      .then(async (r) => {
        const data = (await r.json()) as {
          ok?: boolean;
          sites?: CrmSiteOption[];
          error?: string;
        };
        if (cancelled) return;
        if (!data.ok) {
          setCrmSites([]);
          setCrmSitesError(data.error || '无法读取 CRM 站点列表');
          return;
        }
        setCrmSites(Array.isArray(data.sites) ? data.sites : []);
      })
      .catch((err) => {
        if (cancelled) return;
        setCrmSites([]);
        setCrmSitesError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setCrmSitesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [crmEnabled, crmLoggedIn, step, site.siteKey]);

  const canJumpTo = (i: number) => i <= step || i <= 3;

  const goStep = (i: number) => {
    userSteppedRef.current = true;
    setStep(Math.max(0, Math.min(3, i)) as StepIndex);
  };

  const refreshAuthContext = () => {
    if (!onRefreshContext) return;
    setRefreshingContext(true);
    void onRefreshContext()
      .catch(() => {})
      .finally(() => setRefreshingContext(false));
  };

  const extractJobLogs = (result: unknown): string[] => {
    if (!result || typeof result !== 'object') return [];
    const r = result as Record<string, unknown>;
    if (Array.isArray(r.logs)) return r.logs.map((x) => String(x));
    if (typeof r.logs === 'string' && r.logs.trim()) return [r.logs.trim()];
    if (typeof r.message === 'string' && r.message.trim()) return [r.message.trim()];
    const nested = r.result;
    if (nested && typeof nested === 'object') return extractJobLogs(nested);
    return [];
  };

  const runCmsJob = async (kind: CmsJobKind) => {
    userSteppedRef.current = true;
    if (cmsJobTickRef.current != null) window.clearInterval(cmsJobTickRef.current);
    const steps =
      kind === 'bootstrap-cms' ? createBootstrapJobSteps() : createInjectSeedJobSteps();
    steps[0] = { ...steps[0], status: 'running' };
    setCmsJob({
      kind,
      title: jobTitle(kind),
      running: true,
      steps,
      outcome: 'idle',
      message: '正在执行，请勿关闭向导…',
      logs: [],
    });

    cmsJobTickRef.current = window.setInterval(() => {
      setCmsJob((prev) => {
        if (!prev?.running) return prev;
        return { ...prev, steps: advanceJobSteps(prev.steps) };
      });
    }, 900);

    const clearTick = () => {
      if (cmsJobTickRef.current != null) {
        window.clearInterval(cmsJobTickRef.current);
        cmsJobTickRef.current = null;
      }
    };

    try {
      const res =
        kind === 'bootstrap-cms'
          ? await onBootstrapCms(site.siteKey, {
              clearRebuild: cmsCreatePolicy === 'clear',
              silent: true,
            })
          : await onInjectSeed(site.siteKey, { silent: true });

      clearTick();
      const failed = !res || res.ok === false || Boolean(res.error);
      const errorText = res?.error || (failed ? '操作失败，请查看详情' : '');
      const logs = extractJobLogs(res?.result ?? res);
      setCmsJob((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          running: false,
          steps: finalizeJobSteps(prev.steps, failed ? 'error' : 'success', errorText || undefined),
          outcome: failed ? 'error' : 'success',
          message: failed
            ? errorText
            : kind === 'bootstrap-cms'
              ? '已按集合契约幂等创建模型/集合并登记 FrontendSite，可继续灌入 seed。'
              : '站点 seed/ 多语种数据与媒体已成功灌入 CMS。',
          logs,
        };
      });
    } catch (err) {
      clearTick();
      const errorText = err instanceof Error ? err.message : String(err);
      setCmsJob((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          running: false,
          steps: finalizeJobSteps(prev.steps, 'error', errorText),
          outcome: 'error',
          message: errorText,
          logs: [],
        };
      });
    }
  };

  const refreshAudit = () => {
    setLoadingAudit(true);
    void onRunAudit(site.siteKey)
      .then(setAudit)
      .catch(() => setAudit(null))
      .finally(() => setLoadingAudit(false));
  };

  const launchOrigin = resolvedDomain ? `https://${resolvedDomain}` : '';

  const configLocked = deployMode === 'update';
  const effectivePublishMode: 'static' | 'cms' =
    publishMode === 'static' && allowStaticDeploy ? 'static' : 'cms';
  /** cms → workers SSR；static 展示站 → pages */
  const effectiveDeployTarget =
    effectivePublishMode === 'cms'
      ? 'workers_static_assets'
      : site.deployTarget === 'workers_static_assets'
        ? 'workers_static_assets'
        : 'pages';

  const crmRegistrationPayload = useMemo(() => {
    if (!crmEnabled) return { mode: 'skip' as const };
    if (!crmLoggedIn || crmRegMode === 'skip') return { mode: 'skip' as const };
    if (crmRegMode === 'attach') {
      return {
        mode: 'attach' as const,
        siteId: crmAttachSiteId || undefined,
        siteName: site.displayName || site.siteKey,
      };
    }
    return {
      mode: 'create' as const,
      siteName: site.displayName || site.siteKey,
    };
  }, [crmEnabled, crmLoggedIn, crmRegMode, crmAttachSiteId, site.displayName, site.siteKey]);

  const crmRegBlocked =
    crmEnabled &&
    crmLoggedIn &&
    crmRegMode === 'attach' &&
    !crmAttachSiteId.trim();

  const runPublish = () => {
    if (crmRegBlocked) return;
    userSteppedRef.current = true;
    const mode = effectivePublishMode;
    void onPublishSite(
      site.siteKey,
      resolvedDomain,
      projectName.trim() || `site-${site.siteKey}`,
      syncObject,
      {
        hostnames: effectiveHostnames,
        cmsWorkerName: mode === 'cms' ? cmsWorkerName || undefined : undefined,
        publishMode: mode,
        deployMode,
        clearRebuild: mode === 'cms' && deployMode === 'create' && cmsCreatePolicy === 'clear',
        skipExistingSeed: mode === 'cms' && deployMode === 'update',
        enableCrmWidget: showCrmControls ? crmWidgetOn : false,
        enableMemberAuthWidget: showMemberAuthControls ? memberAuthOn : false,
        crmRegistration: crmRegistrationPayload,
      },
    );
  };

  const handoffToAgent = () => {
    userSteppedRef.current = true;
    const mode = effectivePublishMode;
    onTriggerPublishByAgent({
      siteKey: site.siteKey,
      displayName: site.displayName,
      publishMode: mode,
      deployMode,
      clearRebuild: mode === 'cms' && deployMode === 'create' && cmsCreatePolicy === 'clear',
      deployTarget:
        mode === 'cms'
          ? 'workers_static_assets'
          : site.deployTarget || 'pages',
      domain: resolvedDomain || undefined,
      projectName: projectName.trim() || `site-${site.siteKey}`,
      syncObject,
      enableCrmWidget: showCrmControls ? crmWidgetOn : false,
      enableMemberAuthWidget: showMemberAuthControls ? memberAuthOn : false,
      crmRegistration: crmRegistrationPayload,
    });
  };

  const summaryLines = useMemo(
    () => [
      { label: '站点', value: `${site.displayName} (${site.siteKey})` },
      {
        label: '质量体检',
        value: audit
          ? `SEO ${audit.seoGeo.score} · UI ${audit.uiQuality.score} · CMS ${audit.cmsContract.valid ? '通过' : '待修'}${
              audit.cmsReadiness
                ? ` · Seed ${audit.cmsReadiness.allPassed ? '就绪' : '待修'}`
                : ''
            }`
          : loadingAudit
            ? '扫描中…'
            : '未完成',
      },
      {
        label: '部署方式',
        value:
          effectivePublishMode === 'static'
            ? deployMode === 'update'
              ? '纯静态 · 更新（代码/seed → 整站静态）'
              : '纯静态 · 新建'
            : deployMode === 'update'
              ? 'CMS · 更新（代码 + 增量数据，不覆盖线上）'
              : cmsCreatePolicy === 'clear'
                ? 'CMS · 新建 · 清空重构'
                : 'CMS · 新建 · 覆盖写入',
      },
      {
        label: '产物形态',
        value:
          effectiveDeployTarget === 'workers_static_assets'
            ? effectivePublishMode === 'cms'
              ? 'Workers SSR + 边缘缓存（CMS · /api/revalidate）'
              : 'Workers Static Assets'
            : 'Cloudflare Pages（纯静态烤 HTML）',
      },
      {
        label: '项目名',
        value: projectName.trim() || `site-${site.siteKey}`,
      },
      {
        label: '域名',
        value: effectiveHostnames.length
          ? effectiveHostnames.join(', ')
          : effectiveDeployTarget === 'workers_static_assets'
            ? '默认 *.workers.dev'
            : '默认 *.pages.dev',
      },
      {
        label: '运营同步',
        value: syncObject ? `创建/更新 object/${site.siteKey}` : '本次不同步',
      },
      ...(showCrmControls
        ? [
            {
              label: 'CRM 挂件',
              value: crmWidgetOn ? '已启用（注入官方挂件）' : '未启用',
            },
          ]
        : []),
      ...(showMemberAuthControls
        ? [
            {
              label: '会员登录态',
              value: memberAuthOn ? '已启用（只读镜像 my）' : '未启用',
            },
          ]
        : []),
      ...(crmEnabled
        ? [
            {
              label: 'CRM 域名',
              value: !crmLoggedIn
                ? '挂件已启用 · 未登录 CRM，本次跳过登记'
                : crmRegMode === 'skip'
                  ? '跳过登记（稍后可重试）'
                  : crmRegMode === 'create'
                    ? `新建监测站 · ${site.displayName || site.siteKey}`
                    : crmAttachSiteId
                      ? `追加到 ${(crmSites.find((s) => s.id === crmAttachSiteId)?.name || crmAttachSiteId)}`
                      : '追加到已有站 · 未选择',
            },
          ]
        : []),
    ],
    [
      site,
      audit,
      loadingAudit,
      projectName,
      effectiveHostnames,
      syncObject,
      effectivePublishMode,
      effectiveDeployTarget,
      deployMode,
      cmsCreatePolicy,
      showCrmControls,
      showMemberAuthControls,
      crmWidgetOn,
      memberAuthOn,
      crmEnabled,
      crmLoggedIn,
      crmRegMode,
      crmAttachSiteId,
      crmSites,
    ],
  );

  return (
    <div className="wd-wizard-enter relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f3f1ec]">
      {cmsJob ? (
        <CmsJobOverlay job={cmsJob} onClose={() => setCmsJob(null)} />
      ) : null}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-0 h-[420px] w-[420px] rounded-full bg-[#d9e2d0]/40 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-[380px] w-[380px] rounded-full bg-[#cfd8e6]/50 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: 'radial-gradient(rgba(24,24,27,0.06) 0.8px, transparent 0.8px)',
            backgroundSize: '18px 18px',
          }}
        />
      </div>

      <header className="relative z-10 flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            磁帧鱼 · WebDesign
          </p>
          <h1 className="mt-1 truncate text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl">
            交付与上线 · {site.displayName}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="关闭向导"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/70 text-zinc-600 backdrop-blur transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden px-6 pb-6 sm:px-10 sm:pb-8">
        <div className="grid min-h-0 flex-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-14">
          <nav
            className="hidden min-h-0 lg:flex lg:flex-col lg:justify-center lg:gap-1.5 lg:overflow-y-auto"
            aria-label="交付步骤"
          >
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              const jumpable = canJumpTo(i);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={busy || (!jumpable && i > step)}
                  onClick={() => {
                    if (i <= step || jumpable) goStep(i);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition ${
                    active
                      ? 'cursor-pointer bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                      : done
                        ? 'cursor-pointer text-zinc-800 hover:bg-white/70'
                        : jumpable
                          ? 'cursor-pointer text-zinc-500 hover:bg-white/50 hover:text-zinc-700'
                          : 'cursor-not-allowed text-zinc-400'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums tracking-wide ${
                      active
                        ? 'bg-white/15 text-white ring-1 ring-white/25'
                        : done
                          ? 'bg-zinc-900 text-white'
                          : 'bg-white/80 text-zinc-500 ring-1 ring-zinc-200'
                    }`}
                  >
                    {done && !active ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : s.index}
                  </span>
                  <span className="truncate text-sm font-medium">{s.title}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex min-h-0 flex-col">
            <div
              ref={scrollRef}
              key={step}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
            >
              <div className="mb-6 flex items-center gap-2 lg:hidden">
                {STEPS.map((s, i) => (
                  <div
                    key={s.id}
                    className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-zinc-900' : 'bg-zinc-300/80'}`}
                  />
                ))}
              </div>

              <p className="text-xs font-medium tracking-[0.16em] text-zinc-500">
                STEP {meta.index} / 04
              </p>
              <h2 className="mt-3 max-w-xl text-[clamp(1.5rem,2.8vw,2rem)] font-semibold leading-[1.15] tracking-tight text-zinc-900">
                {meta.title}
              </h2>
              <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-zinc-600">
                {meta.subtitle}
              </p>

              <div className="mt-8 mb-2 rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
                {step === 0 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
                        <ShieldCheck className="h-4 w-4 text-emerald-600" />
                        <span>质量体检（SEO·GEO / UI / CMS）</span>
                      </div>
                      <button
                        type="button"
                        disabled={loadingAudit}
                        onClick={refreshAudit}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
                        <span>刷新体检</span>
                      </button>
                    </div>

                    {loadingAudit && !audit ? (
                      <div className="flex items-center gap-2 py-8 text-sm text-zinc-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>正在运行 SEO/GEO、UI 审美与假数据排雷扫描…</span>
                      </div>
                    ) : audit ? (
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3">
                            <div className="text-[11px] text-zinc-500">SEO / GEO 得分</div>
                            <div
                              className={`mt-1 text-2xl font-semibold tabular-nums ${
                                audit.seoGeo.allPassed ? 'text-emerald-600' : 'text-amber-600'
                              }`}
                            >
                              {audit.seoGeo.score}
                              <span className="text-sm font-medium text-zinc-400"> / 100</span>
                            </div>
                          </div>
                          <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3">
                            <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                              <Palette className="h-3 w-3" />
                              <span>UI Floor / 审美</span>
                            </div>
                            <div
                              className={`mt-1 text-2xl font-semibold tabular-nums ${
                                audit.uiQuality.allPassed ? 'text-emerald-600' : 'text-amber-600'
                              }`}
                            >
                              {audit.uiQuality.score}
                              <span className="text-sm font-medium text-zinc-400"> / 100</span>
                            </div>
                            {audit.uiQuality.tiers ? (
                              <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
                                Floor {audit.uiQuality.tiers.floor.passed}/
                                {audit.uiQuality.tiers.floor.total}
                                {audit.uiQuality.tiers.floor.allPassed ? ' ✓' : ' ✗'} · Reflex{' '}
                                {audit.uiQuality.tiers.reflex.passed}/
                                {audit.uiQuality.tiers.reflex.total} · Finish{' '}
                                {audit.uiQuality.tiers.finish.passed}/
                                {audit.uiQuality.tiers.finish.total}
                              </p>
                            ) : null}
                            {audit.uiQuality.craftReport?.summary ? (
                              <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">
                                工艺旁路：{audit.uiQuality.craftReport.summary}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="max-h-[220px] space-y-2 overflow-y-auto pr-1">
                          {[...audit.uiQuality.checks, ...audit.seoGeo.checks].map((c) => {
                            const tier =
                              'tier' in c && typeof c.tier === 'string' ? c.tier : undefined;
                            const tierLabel =
                              tier === 'floor'
                                ? 'Floor'
                                : tier === 'reflex'
                                  ? 'Reflex'
                                  : tier === 'finish'
                                    ? 'Finish'
                                    : '';
                            return (
                              <div key={c.id} className="flex items-start gap-2 text-[13px]">
                                {c.ok ? (
                                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                ) : (
                                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                                )}
                                <div>
                                  <div className="font-medium text-zinc-800">
                                    {tierLabel ? (
                                      <span
                                        className={`mr-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                          tier === 'floor'
                                            ? 'bg-zinc-900 text-white'
                                            : tier === 'reflex'
                                              ? 'bg-amber-100 text-amber-900'
                                              : 'bg-zinc-100 text-zinc-600'
                                        }`}
                                      >
                                        {tierLabel}
                                      </span>
                                    ) : null}
                                    {c.title}
                                  </div>
                                  {!c.ok && (
                                    <div className="mt-0.5 text-xs text-zinc-500">{c.detail}</div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {audit.launchReadiness.warnings.length > 0 && (
                          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>
                                上线前真伪排雷提醒（{audit.launchReadiness.warnings.length} 项）
                              </span>
                            </div>
                            <div className="space-y-1 text-xs leading-relaxed text-amber-900/90">
                              {audit.launchReadiness.warnings.map((w, i) => (
                                <div key={i}>
                                  · <strong>{w.title}</strong>（{w.file}）：{w.suggestion}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-sm">
                          <span className="font-medium text-zinc-700">CMS 三层字段契约</span>
                          <span
                            className={
                              audit.cmsContract.valid
                                ? 'font-semibold text-emerald-600'
                                : 'font-semibold text-red-600'
                            }
                          >
                            {audit.cmsContract.valid
                              ? `通过（${audit.cmsContract.collections.length} 个集合）`
                              : `${audit.cmsContract.errors.length} 项错误`}
                          </span>
                        </div>
                        {audit.cmsReadiness ? (
                          <div className="flex items-center justify-between border-t border-zinc-100 pt-3 text-sm">
                            <span className="font-medium text-zinc-700">CMS / seed 就绪</span>
                            <span
                              className={
                                audit.cmsReadiness.allPassed
                                  ? 'font-semibold text-emerald-600'
                                  : 'font-semibold text-amber-700'
                              }
                            >
                              {audit.cmsReadiness.allPassed
                                ? `通过（${audit.cmsReadiness.score}）`
                                : `${audit.cmsReadiness.passed}/${audit.cmsReadiness.total} · ${audit.cmsReadiness.score}`}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <p className="py-6 text-sm text-zinc-500">体检暂不可用，可稍后刷新或继续下一步。</p>
                    )}
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-6">
                    <p className="text-[15px] leading-relaxed text-zinc-600">
                      先选产物路径，再选新建或更新。更新部署是本地与线上的完整同步闸门（沿用域名/项目，推代码与内容）。
                    </p>

                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
                        产物路径
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={!allowStaticDeploy}
                          onClick={() => setPublishMode('static')}
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            publishMode === 'static' && allowStaticDeploy
                              ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                              : allowStaticDeploy
                                ? 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300'
                                : 'cursor-not-allowed border-zinc-100 bg-zinc-50 text-zinc-400'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <CloudUpload className="h-4 w-4" />
                            纯静态部署
                          </div>
                          <p
                            className={`mt-2 text-xs leading-relaxed ${
                              publishMode === 'static' && allowStaticDeploy
                                ? 'text-zinc-300'
                                : 'text-zinc-500'
                            }`}
                          >
                            {allowStaticDeploy
                              ? 'Pages 整站静态；不连 CMS。更新时只推代码与 seed 改动。'
                              : '当前站点类型（问答 / 论坛 / 会员）不支持纯静态。'}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPublishMode('cms')}
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            publishMode === 'cms' || !allowStaticDeploy
                              ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                              : 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <Database className="h-4 w-4" />
                            CMS 部署
                          </div>
                          <p
                            className={`mt-2 text-xs leading-relaxed ${
                              publishMode === 'cms' || !allowStaticDeploy
                                ? 'text-zinc-300'
                                : 'text-zinc-500'
                            }`}
                          >
                            建表灌 seed；Workers SSR + 边缘缓存；CMS 改稿经 /api/revalidate。
                          </p>
                        </button>
                      </div>
                    </div>

                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
                        新建 / 更新
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setDeployMode('create')}
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            deployMode === 'create'
                              ? 'border-zinc-900 bg-white ring-2 ring-zinc-900'
                              : 'border-zinc-200 bg-[#fafaf8] hover:border-zinc-300'
                          }`}
                        >
                          <p className="text-sm font-semibold text-zinc-900">新建部署</p>
                          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                            可改域名、项目名等配置；CMS 还可选清空重构或覆盖写入。
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeployMode('update')}
                          className={`rounded-2xl border px-4 py-4 text-left transition ${
                            deployMode === 'update'
                              ? 'border-zinc-900 bg-white ring-2 ring-zinc-900'
                              : 'border-zinc-200 bg-[#fafaf8] hover:border-zinc-300'
                          }`}
                        >
                          <p className="text-sm font-semibold text-zinc-900">更新部署（同步闸门）</p>
                          <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                            沿用线上配置。静态只更新代码；CMS = 本地 seed/媒体增量同步到线上并重建边缘（完整对齐，非每次编辑自动同步）。
                          </p>
                        </button>
                      </div>
                    </div>

                    {effectivePublishMode === 'cms' && deployMode === 'create' ? (
                      <div>
                        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
                          CMS 新建数据策略
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => setCmsCreatePolicy('overwrite')}
                            className={`rounded-2xl border px-4 py-3.5 text-left transition ${
                              cmsCreatePolicy === 'overwrite'
                                ? 'border-zinc-900 bg-white ring-2 ring-zinc-900'
                                : 'border-zinc-200 bg-[#fafaf8] hover:border-zinc-300'
                            }`}
                          >
                            <p className="text-sm font-semibold text-zinc-900">覆盖写入</p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                              不清空线上资源；模型 / 集合 / seed 有改动时以本地覆盖线上配置。
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCmsCreatePolicy('clear')}
                            className={`rounded-2xl border px-4 py-3.5 text-left transition ${
                              cmsCreatePolicy === 'clear'
                                ? 'border-amber-600 bg-amber-50/80 ring-2 ring-amber-600'
                                : 'border-zinc-200 bg-[#fafaf8] hover:border-zinc-300'
                            }`}
                          >
                            <p className="text-sm font-semibold text-zinc-900">清空重构</p>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                              删除本站已部署的 CMS 资源后按契约与 seed 全量重建。
                            </p>
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {handoff ? (
                      <p className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-900">
                        已接收 Deploy 交接
                        {handoff.mode === 'update' ? ' · 建议更新部署' : ' · 建议新建部署'}
                        {handoff.cmsOrigin ? ` · CMS ${handoff.cmsOrigin}` : ''}
                        {handoff.clearRebuild ? ' · 交接要求清空重建' : ''}
                      </p>
                    ) : null}

                    {effectivePublishMode === 'cms' && !cmsLoggedIn ? (
                      <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
                        CMS 路径需先在顶栏登录 CMS；上线时会自动建表并灌入 seed。
                      </p>
                    ) : null}
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900">
                        <CloudUpload className="h-4 w-4 text-zinc-900" />
                        <span>部署配置</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {configLocked ? (
                          <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-600 ring-1 ring-zinc-200">
                            更新模式 · 配置只读
                          </span>
                        ) : null}
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            cfAuthorized
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                              : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80'
                          }`}
                        >
                          {bridgeOffline
                            ? '能力桥离线'
                            : cfAuthorized
                              ? 'CF 已授权'
                              : '请先在顶栏授权 CF'}
                        </span>
                        {onRefreshContext ? (
                          <button
                            type="button"
                            onClick={refreshAuthContext}
                            disabled={refreshingContext}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50"
                            title="刷新授权态"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${refreshingContext ? 'animate-spin' : ''}`}
                            />
                            刷新状态
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {configLocked ? (
                      <p className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-xs leading-relaxed text-zinc-600">
                        更新部署沿用线上域名与项目名，本步无需修改；可直接继续确认上线。
                        {effectivePublishMode === 'static'
                          ? ' 将只推送代码与静态产物。'
                          : ' 将推送代码，并对 CMS 做增量数据写入（已有数据不覆盖，仅新增）。'}
                      </p>
                    ) : null}

                    {handoff && !configLocked ? (
                      <p className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs leading-relaxed text-emerald-900">
                        域名与项目名已由 Deploy 交接预填
                        {cmsWorkerName ? ` · CMS Worker ${cmsWorkerName}` : ''}
                      </p>
                    ) : null}

                    <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3 text-xs text-zinc-600">
                      <span className="font-medium text-zinc-800">产物形态：</span>
                      {effectiveDeployTarget === 'workers_static_assets'
                        ? effectivePublishMode === 'cms'
                          ? 'Workers SSR + 边缘长缓存（CMS 改稿 → /api/revalidate）'
                          : 'Workers Static Assets'
                        : 'Cloudflare Pages（纯静态烤 HTML）'}
                    </div>

                    <div className="space-y-3">
                      <div className="flex flex-wrap items-end justify-between gap-2">
                        <label className="block text-xs font-medium text-zinc-600">
                          主域名（选填，留空使用默认{' '}
                          {effectiveDeployTarget === 'workers_static_assets'
                            ? '*.workers.dev'
                            : '*.pages.dev'}
                          ）
                        </label>
                        {!configLocked ? (
                          <button
                            type="button"
                            onClick={() => void onOpenHostedDomains?.()}
                            className="cursor-pointer text-[11px] font-medium text-sky-700 underline-offset-2 transition hover:text-sky-900 hover:underline"
                          >
                            添加新主域名（资源 · 托管域名）
                          </button>
                        ) : null}
                      </div>
                      <select
                        value={zoneName}
                        disabled={configLocked}
                        onChange={(e) => {
                          setZoneName(e.target.value);
                          if (!e.target.value) setSubdomain('');
                        }}
                        className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <option value="">不绑定自定义域名</option>
                        {cfZones.map((z) => (
                          <option key={z.id || z.name} value={z.name}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                      {!cfZones.length && !configLocked ? (
                        <p className="text-xs leading-relaxed text-amber-800">
                          {cfAuthorized ? (
                            <>
                              Cloudflare 已授权，但域名列表暂时未拉到（Deploy 偶发空列表）。请点右上角「刷新状态」重试；若仍为空，再到
                              Deploy「资源 · 托管域名」确认后回来刷新。
                            </>
                          ) : (
                            <>
                              暂无可用的 Cloudflare 托管域名。请先在顶栏完成 CF 授权，或在 Deploy「资源 ·
                              托管域名」添加后，再回来刷新状态。
                            </>
                          )}
                        </p>
                      ) : null}
                      {zoneName ? (
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-zinc-600">
                            子域名（空 = www，@ = 根域）
                          </label>
                          <div className="flex overflow-hidden rounded-2xl border border-zinc-200 bg-[#fafaf8] focus-within:border-zinc-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-zinc-900/5">
                            <input
                              value={subdomain}
                              disabled={configLocked}
                              onChange={(e) => setSubdomain(e.target.value)}
                              placeholder="www 或 blog 或 @"
                              className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-[15px] text-zinc-900 outline-none placeholder:text-zinc-400 disabled:cursor-not-allowed disabled:opacity-60"
                            />
                            <span className="flex shrink-0 items-center border-l border-zinc-200 bg-zinc-100/80 px-3 text-sm text-zinc-600">
                              .{zoneName}
                            </span>
                          </div>
                          {resolvedDomain ? (
                            <p className="mt-2 text-xs text-zinc-500">
                              将绑定：
                              <code className="ml-1 text-zinc-800">{resolvedDomain}</code>
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-zinc-600">
                        Cloudflare 项目名
                        {effectiveDeployTarget === 'workers_static_assets'
                          ? '（Worker）'
                          : '（Pages）'}
                      </label>
                      <input
                        value={projectName}
                        disabled={configLocked}
                        onChange={(e) => {
                          setProjectNameTouched(true);
                          setProjectName(e.target.value);
                        }}
                        className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>

                    {effectivePublishMode === 'cms' && !configLocked ? (
                      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-zinc-900">可选：预建表 / 灌 seed</p>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                              cmsLoggedIn
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                                : 'bg-zinc-100 text-zinc-500 ring-1 ring-zinc-200'
                            }`}
                          >
                            {cmsLoggedIn ? 'CMS 已登录' : 'CMS 未登录'}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-500">
                          可跳过；确认上线时也会自动幂等建表并灌入。复杂场景可用 Agent 兜底。
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={
                              !cmsLoggedIn ||
                              busyAction === 'bootstrap-cms' ||
                              Boolean(cmsJob?.running)
                            }
                            onClick={() => void runCmsJob('bootstrap-cms')}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {(busyAction === 'bootstrap-cms' ||
                              (cmsJob?.running && cmsJob.kind === 'bootstrap-cms')) && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            按契约创建模型
                          </button>
                          <button
                            type="button"
                            disabled={
                              !cmsLoggedIn ||
                              busyAction === 'inject-seed' ||
                              Boolean(cmsJob?.running)
                            }
                            onClick={() => void runCmsJob('inject-seed')}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {(busyAction === 'inject-seed' ||
                              (cmsJob?.running && cmsJob.kind === 'inject-seed')) && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            灌入 seed
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onTriggerCmsSetupByAgent();
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white px-3.5 py-2 text-xs font-medium text-zinc-800 transition hover:bg-white"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-zinc-900" />
                            Agent 建表
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {showMemberAuthControls ? (
                      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4">
                        <p className="text-sm font-semibold text-zinc-900">会员登录态挂件</p>
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-700">
                          <input
                            type="checkbox"
                            checked={memberAuthOn}
                            disabled={memberAuthBusy || busyAction === 'widgets'}
                            onChange={(e) => void toggleMemberAuthWidget(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900"
                          />
                          <span>
                            <span className="font-medium text-zinc-900">启用会员登录态</span>
                            <span className="mt-1 block text-xs leading-relaxed text-zinc-500">
                              展示站只读镜像 my 登录状态；发布时会把本站 Origin 写入 CMS
                              前端站点白名单（含 static）。
                            </span>
                          </span>
                        </label>
                      </div>
                    ) : null}

                    {showCrmControls ? (
                      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-zinc-900">CRM 客服挂件</p>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                              crmLoggedIn
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80'
                                : 'bg-zinc-100 text-zinc-500 ring-1 ring-zinc-200'
                            }`}
                          >
                            {crmLoggedIn ? 'CRM 已登录' : 'CRM 未登录'}
                          </span>
                        </div>
                        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm text-zinc-700">
                          <input
                            type="checkbox"
                            checked={crmWidgetOn}
                            disabled={crmToggleBusy || busyAction === 'widgets'}
                            onChange={(e) => void toggleCrmWidget(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900"
                          />
                          <span>
                            <span className="font-medium text-zinc-900">启用 CRM 挂件</span>
                            <span className="mt-1 block text-xs leading-relaxed text-zinc-500">
                              与蓝图「资料与运营」、预览「部件开关 → CRM / 询盘浮层」同一开关。勾选后注入官方挂件；关闭则不注入，也无需域名登记。
                            </span>
                          </span>
                        </label>
                        {crmToggleBusy || busyAction === 'widgets' ? (
                          <p className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            正在同步挂件配置…
                          </p>
                        ) : null}
                        {crmEnabled ? (
                          <>
                            <div className="border-t border-zinc-200 pt-3">
                              <p className="text-sm font-semibold text-zinc-900">CRM 域名登记</p>
                              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                                挂件脚本会写入站点。部署成功后用最终域名登记到 CRM，客服才能在该域名生效。无自定义域名时将使用
                                *.pages.dev / *.workers.dev。
                              </p>
                            </div>
                            {!crmLoggedIn ? (
                              <p className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs leading-relaxed text-amber-900">
                                请先在顶栏 / Deploy 登录 CRM；本次将跳过登记，上线后可重试。
                              </p>
                            ) : (
                              <>
                                <div className="grid gap-2 sm:grid-cols-3">
                                  {(
                                    [
                                      {
                                        id: 'create' as const,
                                        label: '新建监测站',
                                        tip: '用本次域名创建 CRM 站点',
                                      },
                                      {
                                        id: 'attach' as const,
                                        label: '追加到已有站',
                                        tip: '把域名加进已有 CRM 站',
                                      },
                                      {
                                        id: 'skip' as const,
                                        label: '本次跳过',
                                        tip: '仅部署，稍后再登记',
                                      },
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => setCrmRegMode(opt.id)}
                                      className={`rounded-2xl border px-3 py-3 text-left transition ${
                                        crmRegMode === opt.id
                                          ? 'border-zinc-900 bg-white ring-2 ring-zinc-900'
                                          : 'border-zinc-200 bg-white/70 hover:border-zinc-300'
                                      }`}
                                    >
                                      <p className="text-sm font-semibold text-zinc-900">{opt.label}</p>
                                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                                        {opt.tip}
                                      </p>
                                    </button>
                                  ))}
                                </div>
                                {crmRegMode === 'attach' ? (
                                  <div>
                                    <label className="mb-1.5 block text-xs font-medium text-zinc-600">
                                      选择 CRM 站点
                                    </label>
                                    <select
                                      value={crmAttachSiteId}
                                      onChange={(e) => setCrmAttachSiteId(e.target.value)}
                                      className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-900/5"
                                    >
                                      <option value="">
                                        {crmSitesLoading ? '加载中…' : '请选择站点'}
                                      </option>
                                      {crmSites.map((s) => (
                                        <option key={s.id} value={s.id}>
                                          {s.name}
                                          {s.primary_host ? ` · ${s.primary_host}` : ''}
                                        </option>
                                      ))}
                                    </select>
                                    {crmSitesError ? (
                                      <p className="mt-1.5 text-xs text-amber-800">{crmSitesError}</p>
                                    ) : null}
                                  </div>
                                ) : null}
                              </>
                            )}
                          </>
                        ) : (
                          <p className="text-xs leading-relaxed text-zinc-500">
                            未启用挂件时不会注入 CRM 脚本，也无需登记域名。需要客服时再勾选上方开关。
                          </p>
                        )}
                      </div>
                    ) : null}

                    <label
                      className={`flex items-start gap-3 rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-sm text-zinc-700 ${
                        configLocked ? 'cursor-default opacity-70' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={syncObject}
                        disabled={configLocked}
                        onChange={(e) => setSyncObject(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900"
                      />
                      <span>
                        部署成功后同步创建/更新{' '}
                        <code className="text-zinc-900">object/{site.siteKey}</code> 运营项目
                      </span>
                    </label>
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5">
                    <p className="text-[15px] leading-relaxed text-zinc-600">
                      确认下列配置后一键构建并部署。部署过程中请勿关闭本向导。
                    </p>
                    <dl className="space-y-3">
                      {summaryLines.map((row) => (
                        <div
                          key={row.label}
                          className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 pb-3 last:border-0"
                        >
                          <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                            {row.label}
                          </dt>
                          <dd className="text-sm font-medium text-zinc-900">{row.value}</dd>
                        </div>
                      ))}
                    </dl>

                    {!cfAuthorized && (
                      <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
                        Cloudflare 尚未授权，无法执行部署。请先在顶栏完成 CF 授权后再回来上线。
                      </p>
                    )}

                    {effectivePublishMode === 'cms' && !cmsLoggedIn && (
                      <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
                        CMS 部署需先登录 CMS；上线时会自动建表、灌入 seed 并对接前端站点。
                      </p>
                    )}

                    {crmEnabled && crmRegBlocked && (
                      <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
                        已选「追加到已有站」，请先回到部署配置选择目标 CRM 站点。
                      </p>
                    )}

                    {audit && !audit.launchReadiness.ready && (
                      <p className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-900">
                        上线前排雷未通过（含导航 seed / 占位数据等）。请先回到「质量体检」修复警告后再一键上线。
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-zinc-900/5 pt-4">
              <button
                type="button"
                onClick={() => (step === 0 ? onClose() : goStep(step - 1))}
                disabled={busy}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-zinc-600 transition hover:bg-white/80 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {step === 0 ? (
                  '取消'
                ) : (
                  <>
                    <ArrowLeft className="h-4 w-4" />
                    上一步
                  </>
                )}
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  title="关闭向导，按工作台当前链路（轻量=只发布 / 完整=可先门禁）填入短部署说明，确认后再发给 Agent"
                  disabled={busy}
                  onClick={handoffToAgent}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Bot className="h-4 w-4" />
                  Agent 部署
                </button>
                {step < 3 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => goStep(step + 1)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {step === 2 && configLocked ? '跳过配置' : '继续'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <div className="flex flex-col items-end gap-2">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        title="不重新部署站点，仅同步创建或更新 object/ 运营项目"
                        disabled={busyAction === 'sync-object' || publishBusy}
                        onClick={() => void onSyncToObject(site.siteKey, launchOrigin)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300/80 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        {busyAction === 'sync-object' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FolderSync className="h-4 w-4" />
                        )}
                        <span>{busyAction === 'sync-object' ? '同步中…' : '仅同步运营项目'}</span>
                      </button>
                      <button
                        type="button"
                        title={
                          effectivePublishMode === 'cms' && !cmsLoggedIn
                            ? '请先在顶栏完成 CMS 登录'
                            : '按所选方式构建并部署'
                        }
                        disabled={
                          !cfAuthorized ||
                          publishBusy ||
                          !projectName.trim() ||
                          Boolean(audit && !audit.launchReadiness.ready) ||
                          (effectivePublishMode === 'cms' && !cmsLoggedIn) ||
                          crmRegBlocked
                        }
                        onClick={() => runPublish()}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        {publishBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CloudUpload className="h-4 w-4" />
                        )}
                        {publishBusy
                          ? '部署中…'
                          : effectivePublishMode === 'static'
                            ? deployMode === 'update'
                              ? '确认静态更新上线'
                              : '确认静态新建上线'
                            : deployMode === 'update'
                              ? '确认 CMS 更新上线'
                              : cmsCreatePolicy === 'clear'
                                ? '确认清空重构上线'
                                : '确认 CMS 新建上线'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
