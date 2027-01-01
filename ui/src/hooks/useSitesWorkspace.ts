import { useCallback, useEffect, useState } from 'react';
import type {
  BlueprintGenerateResponse,
  BootstrapResponse,
  SiteAuditResponse,
  SiteBlueprint,
  SiteProject,
  UploadedAttachment,
} from '../types/studio';

export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
      ...init,
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    if (/failed to fetch|networkerror|load failed|connection refused/i.test(raw)) {
      throw new Error('WebDesign 本机服务未运行或已断开连接，请从工作台重新打开或重启 WebDesign 服务后重试');
    }
    throw err;
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.ok === false)) {
    throw new Error(data?.error || data?.message || `请求失败 (${res.status})`);
  }
  return data as T;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取本地文件失败'));
    reader.readAsDataURL(file);
  });
}

/**
 * 管理 WebDesign Sites 项目列表、当前站点、蓝图生成、快照回退、预览控制与运营交付。
 */
export function useSitesWorkspace() {
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [selectedSiteKey, setSelectedSiteKey] = useState<string>('');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('dsh_agent');
  const [loading, setLoading] = useState<boolean>(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);

  const loadBootstrap = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await apiJson<BootstrapResponse>('/api/bootstrap');
      setBootstrap(data);

      setSelectedAgentId((prev) => {
        const list = data.agents || [];
        if (list.some((a) => a.id === prev && a.installed !== false)) return prev;
        const dsh = list.find((a) => a.id === 'dsh_agent' && a.installed !== false);
        if (dsh) return dsh.id;
        const oc = list.find((a) => a.id === 'opencode_agent' && a.installed !== false);
        if (oc) return oc.id;
        return 'dsh_agent';
      });

      // 不自动选中首个站点：无选择或所选已不存在时保持「请选择」
      setSelectedSiteKey((prev) => {
        const sites = data.sites || [];
        if (prev && sites.some((s) => s.siteKey === prev)) return prev;
        return '';
      });
    } catch (err) {
      if (!silent) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap(false);
  }, [loadBootstrap]);

  useEffect(() => {
    const hasInstalling = (bootstrap?.sites || []).some(
      (s) => s.installStatus === 'installing' || s.installStatus === 'pending',
    );
    if (!hasInstalling) return undefined;
    const timer = setInterval(() => void loadBootstrap(true), 2500);
    return () => clearInterval(timer);
  }, [bootstrap?.sites, loadBootstrap]);

  /** 仅刷新 Deploy 环境摘要（CMS/CRM/CF），供交付向导与顶栏对齐 */
  const refreshContext = useCallback(async () => {
    try {
      const data = await apiJson<{ ok: boolean; context: BootstrapResponse['context'] }>('/api/context');
      setBootstrap((prev) => (prev ? { ...prev, context: data.context } : prev));
      return data.context;
    } catch {
      return null;
    }
  }, []);

  const currentSite: SiteProject | null =
    (bootstrap?.sites || []).find((s) => s.siteKey === selectedSiteKey) || null;

  const createSite = useCallback(
    async (input: {
      siteKey: string;
      displayName: string;
      topic: string;
      siteType: string;
      industryId: string;
      customIndustryName: string;
      realBusinessMaterials?: string;
      contentSourceMode?: 'agent' | 'materials';
      materialDocs?: unknown[];
      referenceSites?: Array<{ url: string; aspects: string[] }>;
    }) => {
      setBusyAction('create');
      try {
        const res = await apiJson<{ ok: boolean; site: SiteProject }>('/api/sites', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        await loadBootstrap(true);
        setSelectedSiteKey(res.site.siteKey);
        setNotice({
          kind: 'success',
          text: `站点「${res.site.displayName}」已创建并拉取模板，站点类型已锁定；可继续完善蓝图或生成蓝图进入 Agent。`,
        });
        return res.site;
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const deleteSite = useCallback(
    async (siteKey: string) => {
      setBusyAction(`delete:${siteKey}`);
      try {
        await apiJson(`/api/sites/${encodeURIComponent(siteKey)}`, { method: 'DELETE' });
        setSelectedSiteKey((prev) => (prev === siteKey ? '' : prev));
        await loadBootstrap(true);
        setNotice({ kind: 'info', text: `已删除站点 ${siteKey}` });
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  /** 保存蓝图并同步生成 SKILL.md + 首轮提示词（供弹窗确认后填入对话框） */
  const generateBlueprint = useCallback(
    async (siteKey: string, blueprint: SiteBlueprint) => {
      setBusyAction('generate-blueprint');
      try {
        const res = await apiJson<BlueprintGenerateResponse>(
          `/api/sites/${encodeURIComponent(siteKey)}/blueprint/generate`,
          {
            method: 'POST',
            body: JSON.stringify(blueprint),
          },
        );
        await loadBootstrap(true);
        return res;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const restoreCheckpoint = useCallback(async (siteKey: string, hash: string) => {
    setBusyAction('restore');
    try {
      const res = await apiJson<{ ok: boolean; restoredTo: string }>(
        `/api/sites/${encodeURIComponent(siteKey)}/checkpoint/restore`,
        {
          method: 'POST',
          body: JSON.stringify({ id: hash, hash }),
        },
      );
      setNotice({ kind: 'success', text: `已将站点工作区回退至快照 ${res.restoredTo}` });
      return res;
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      return null;
    } finally {
      setBusyAction(null);
    }
  }, []);

  const uploadSiteFile = useCallback(
    async (siteKey: string, kind: 'logo' | 'attachment' | 'material', file: File) => {
      const dataBase64 = await readFileAsBase64(file);
      return apiJson<
        UploadedAttachment & {
          publicUrl?: string;
          staged?: boolean;
          id?: string;
          mdRelPath?: string;
          status?: string;
          error?: string;
          chars?: number;
          kind?: string;
        }
      >(`/api/sites/${encodeURIComponent(siteKey)}/upload`, {
        method: 'POST',
        body: JSON.stringify({ kind, fileName: file.name, dataBase64 }),
      });
    },
    [],
  );

  const removeSiteLogo = useCallback(async (siteKey: string) => {
    return apiJson<{ ok: boolean; removed: string[]; staged?: boolean }>(
      `/api/sites/${encodeURIComponent(siteKey)}/logo`,
      { method: 'DELETE' },
    );
  }, []);

  const removeSiteMaterial = useCallback(async (siteKey: string, materialId: string) => {
    return apiJson<{
      ok: boolean;
      removed: string[];
      materialDocs: Array<{
        id: string;
        name: string;
        relPath: string;
        mdRelPath: string;
        status: string;
        error?: string;
        chars?: number;
      }>;
      staged?: boolean;
      blueprint?: unknown;
    }>(
      `/api/sites/${encodeURIComponent(siteKey)}/material?id=${encodeURIComponent(materialId)}`,
      { method: 'DELETE' },
    );
  }, []);

  /** 向导修改 siteKey 时迁移建站前暂存的 Logo */
  const relocateStagedLogo = useCallback(async (fromKey: string, toKey: string) => {
    const from = fromKey.trim().toLowerCase();
    const to = toKey.trim().toLowerCase();
    if (!from || !to || from === to) return { ok: true, moved: false };
    return apiJson<{ ok: boolean; moved: boolean }>(
      `/api/sites/${encodeURIComponent(to)}/staged-logo/relocate`,
      { method: 'POST', body: JSON.stringify({ fromKey: from }) },
    );
  }, []);

  const startPreview = useCallback(
    async (siteKey: string, openBrowser = false) => {
      setBusyAction('preview');
      try {
        const res = await apiJson<{ ok: boolean; preview: SiteProject['preview'] }>(
          `/api/sites/${encodeURIComponent(siteKey)}/preview-start`,
          {
            method: 'POST',
            body: JSON.stringify({ openBrowser }),
          },
        );
        await loadBootstrap(true);
        return res.preview;
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  /** 切换内容模式：local（seed）↔ live（CMS 直连） */
  const setContentMode = useCallback(
    async (siteKey: string, mode: 'local' | 'live') => {
      setBusyAction('content-mode');
      try {
        const res = await apiJson<{
          ok: boolean;
          mode: string;
          dataSource: string;
          site: SiteProject;
          previewRestarted?: boolean;
          warnings?: string[];
        }>(`/api/sites/${encodeURIComponent(siteKey)}/content-mode`, {
          method: 'POST',
          body: JSON.stringify({ mode, restartPreview: true }),
        });
        await loadBootstrap(true);
        const label = mode === 'live' ? '直连线上' : '本地';
        const extra =
          res.warnings && res.warnings.length
            ? `（${res.warnings[0]}）`
            : res.previewRestarted
              ? '，已按新模式重启预览'
              : '';
        setNotice({
          kind: 'success',
          text: `已切换为「${label}」${extra}`,
        });
        return res;
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const stopPreview = useCallback(
    async (siteKey: string) => {
      setBusyAction('preview');
      try {
        await apiJson(`/api/sites/${encodeURIComponent(siteKey)}/preview-stop`, { method: 'POST' });
        await loadBootstrap(true);
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const retryInstall = useCallback(
    async (siteKey: string) => {
      setBusyAction('install');
      try {
        await apiJson(`/api/sites/${encodeURIComponent(siteKey)}/install`, { method: 'POST' });
        await loadBootstrap(true);
        setNotice({ kind: 'info', text: '已触发依赖重新安装…' });
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const cancelInstall = useCallback(
    async (siteKey: string) => {
      setBusyAction('install-cancel');
      try {
        await apiJson(`/api/sites/${encodeURIComponent(siteKey)}/install-cancel`, {
          method: 'POST',
        });
        await loadBootstrap(true);
        setNotice({ kind: 'info', text: '已取消依赖安装（可随时重试）。' });
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const fetchInstallLog = useCallback(async (siteKey: string) => {
    return apiJson<{
      ok: boolean;
      siteKey: string;
      state: string | null;
      log: string;
      error: string | null;
      startedAt: string | null;
      site?: SiteProject;
    }>(`/api/sites/${encodeURIComponent(siteKey)}/install-log`);
  }, []);

  const openFolder = useCallback(async (siteKey: string) => {
    try {
      await apiJson('/api/open-folder', { method: 'POST', body: JSON.stringify({ siteKey }) });
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  const openExternalUrl = useCallback(async (url: string) => {
    await apiJson('/api/open-url', { method: 'POST', body: JSON.stringify({ url }) }).catch(() => {});
  }, []);

  const openHostedDomains = useCallback(async () => {
    try {
      await apiJson('/api/navigate-deploy', {
        method: 'POST',
        body: JSON.stringify({ nav: 'resources', tab: 'zones' }),
      });
      setNotice({
        kind: 'info',
        text: '已请求打开 Deploy「资源 · 托管域名」。添加完成后请回到本向导并刷新状态。',
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : '无法打开托管域名页，请手动在 Deploy 打开「资源 → 托管域名」',
      });
    }
  }, []);

  const openNativeAgentUi = useCallback(
    async (siteKey: string, options?: { sessionId?: string | null }) => {
      setBusyAction('open-agent');
      try {
        await apiJson(`/api/sites/${encodeURIComponent(siteKey)}/open-agent`, {
          method: 'POST',
          body: JSON.stringify({
            agentId: selectedAgentId,
            sessionId: options?.sessionId || undefined,
          }),
        });
        setNotice({
          kind: 'success',
          text: `已在原生 ${selectedAgentId} 窗口中打开站点 ${siteKey}（与项目对话共用会话）`,
        });
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setBusyAction(null);
      }
    },
    [selectedAgentId],
  );

  const runAudit = useCallback(async (siteKey: string) => {
    return apiJson<SiteAuditResponse>(`/api/sites/${encodeURIComponent(siteKey)}/audit`);
  }, []);

  const injectSeed = useCallback(
    async (
      siteKey: string,
      skipExisting = false,
      opts?: { silent?: boolean },
    ): Promise<{ ok: boolean; result?: unknown; error?: string } | null> => {
      setBusyAction('inject-seed');
      try {
        const res = await apiJson<{ ok: boolean; result: unknown }>(
          `/api/sites/${encodeURIComponent(siteKey)}/inject-seed`,
          { method: 'POST', body: JSON.stringify({ skipExisting }) },
        );
        if (!opts?.silent) {
          setNotice({ kind: 'success', text: '站点 seed/ 多语种数据与媒体已成功灌入 CMS！' });
        }
        return res;
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        if (!opts?.silent) setNotice({ kind: 'error', text: error });
        return { ok: false, error };
      } finally {
        setBusyAction(null);
      }
    },
    [],
  );

  const loadDeployHandoff = useCallback(async (siteKey: string) => {
    const res = await apiJson<{
      ok: boolean;
      handoff: {
        siteKey?: string;
        mode?: string;
        cmsWorkerName?: string;
        cmsOrigin?: string;
        hostnames?: string[];
        primaryHost?: string;
        projectName?: string;
        displayName?: string;
        clearRebuild?: boolean;
        consumedAt?: string;
      } | null;
    }>(`/api/sites/${encodeURIComponent(siteKey)}/handoff`);
    return res.handoff;
  }, []);

  const bootstrapCms = useCallback(
    async (
      siteKey: string,
      opts?: { clearRebuild?: boolean; silent?: boolean },
    ): Promise<{ ok: boolean; result?: { logs?: string[] }; error?: string } | null> => {
      setBusyAction('bootstrap-cms');
      try {
        const res = await apiJson<{ ok: boolean; result?: { logs?: string[] } }>(
          `/api/sites/${encodeURIComponent(siteKey)}/bootstrap-cms`,
          {
            method: 'POST',
            body: JSON.stringify({
              skipExisting: true,
              clearRebuild: Boolean(opts?.clearRebuild),
            }),
          },
        );
        if (!opts?.silent) {
          setNotice({
            kind: 'success',
            text: '已按集合契约幂等创建模型/集合，并将 dataSource 切换为 cms，可继续灌入 seed。',
          });
        }
        await loadBootstrap(true);
        return res;
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        if (!opts?.silent) setNotice({ kind: 'error', text: error });
        return { ok: false, error };
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const publishSite = useCallback(
    async (
      siteKey: string,
      domain: string,
      projectName: string,
      syncObject = true,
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
    ) => {
      const mode = extra?.publishMode === 'static' ? 'static' : 'cms';
      const deployMode = extra?.deployMode === 'update' ? 'update' : 'create';
      setBusyAction(mode === 'static' ? 'publish-static' : 'publish');
      try {
        const res = await apiJson<{
          ok: boolean;
          deploy?: {
            siteUrl?: string;
            url?: string;
            pagesDevUrl?: string;
            cmsRegistered?: boolean;
            deployTarget?: string;
          };
          cache?: {
            htmlCacheEpoch?: number;
            ensureHtmlCacheRules?: boolean;
            cacheRules?: {
              ok?: boolean;
              skipped?: boolean;
              detail?: string;
              results?: Array<{ ok?: boolean; skipped?: boolean; detail?: string; host?: string }>;
            } | null;
          };
          objectSync?: { objectProjectId?: string } | null;
          crmRegistration?: {
            ok?: boolean;
            skipped?: boolean;
            mode?: string;
            hostname?: string;
            site_id?: string;
            error?: string;
          } | null;
        }>(`/api/sites/${encodeURIComponent(siteKey)}/publish`, {
          method: 'POST',
          body: JSON.stringify({
            domain,
            projectName,
            syncObject,
            hostnames: extra?.hostnames,
            cmsWorkerName: mode === 'static' ? undefined : extra?.cmsWorkerName,
            publishMode: mode,
            deployMode,
            clearRebuild: mode === 'cms' && deployMode === 'create' ? Boolean(extra?.clearRebuild) : false,
            skipExistingSeed:
              mode === 'cms'
                ? deployMode === 'update' || extra?.skipExistingSeed === true
                : undefined,
            enableCrmWidget: extra?.enableCrmWidget,
            enableMemberAuthWidget: extra?.enableMemberAuthWidget,
            crmRegistration: extra?.crmRegistration,
          }),
        });
        const url = res.deploy?.siteUrl || res.deploy?.url || res.deploy?.pagesDevUrl;
        const objTip = res.objectSync?.objectProjectId
          ? `，并已同步孵化运营项目 object/${res.objectSync.objectProjectId}`
          : '';
        const modeTip =
          mode === 'static'
            ? deployMode === 'update'
              ? '（纯静态 · 更新）'
              : '（纯静态 · 新建）'
            : deployMode === 'update'
              ? '（CMS · 更新：代码+增量数据）'
              : extra?.clearRebuild
                ? '（CMS · 新建 · 清空重构）'
                : '（CMS · 新建 · 覆盖）';
        const crm = res.crmRegistration;
        let crmTip = '';
        if (crm && !crm.skipped) {
          if (crm.ok) {
            crmTip =
              crm.mode === 'create'
                ? `；CRM 已建站并登记 ${crm.hostname || domain || ''}`.trim()
                : `；CRM 已追加域名 ${crm.hostname || domain || ''}`.trim();
          } else {
            crmTip = `；CRM 域名登记失败：${crm.error || '未知错误'}（可重试）`;
          }
        }
        const warnTips: string[] = [];
        const cacheRules = res.cache?.cacheRules;
        if (cacheRules && cacheRules.ok === false) {
          const failDetail =
            cacheRules.detail ||
            cacheRules.results?.find((r) => r.ok === false)?.detail ||
            '请检查 Deploy 桥与 Zone Cache Rules 权限';
          warnTips.push(`边缘 Cache Rules 未就绪：${failDetail}`);
        }
        if (
          mode === 'cms' &&
          res.deploy?.deployTarget === 'workers_static_assets' &&
          res.deploy?.cmsRegistered === false
        ) {
          warnTips.push(
            'CMS FrontendSite 未登记：改稿 webhook 不会即时刷缓存，请到 CMS 补登或在 Deploy 中按 URL 刷新',
          );
        }
        const crmFailed = Boolean(crm && !crm.skipped && !crm.ok);
        const hasWarn = warnTips.length > 0;
        setNotice({
          kind: crmFailed || hasWarn ? 'error' : 'success',
          text: `${url ? `站点已上线${modeTip}：${url}` : `站点已部署至 Cloudflare${modeTip}`}${objTip}${crmTip}${
            hasWarn ? `。注意：${warnTips.join('；')}` : ''
          }`,
        });
        await loadBootstrap(true);
        return res;
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  const syncToObjectProject = useCallback(
    async (siteKey: string, siteOrigin = '') => {
      setBusyAction('sync-object');
      try {
        const res = await apiJson<{ ok: boolean; objectProjectId: string }>(
          `/api/sites/${encodeURIComponent(siteKey)}/sync-object`,
          { method: 'POST', body: JSON.stringify({ siteOrigin }) },
        );
        setNotice({
          kind: 'success',
          text: `已同步创建/更新运营项目 object/${res.objectProjectId}，可直接前往 GEO/业务模型开展运营。`,
        });
        await loadBootstrap(true);
        return res;
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  /** 工作台/部署共用：PATCH 蓝图并 rematerialize site.config（CRM 等开关同源） */
  const patchSiteBlueprint = useCallback(
    async (
      siteKey: string,
      patch: Record<string, unknown>,
      opts?: { silent?: boolean; noticeText?: string },
    ) => {
      setBusyAction('widgets');
      try {
        const res = await apiJson<{
          ok: boolean;
          blueprint: SiteBlueprint;
          site: SiteProject;
          crmPreviewWarning?: string;
        }>(`/api/sites/${encodeURIComponent(siteKey)}/blueprint`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        if (!opts?.silent) {
          if (res.crmPreviewWarning) {
            setNotice({ kind: 'error', text: res.crmPreviewWarning });
          } else {
            setNotice({
              kind: 'success',
              text: opts?.noticeText || '部件配置已更新，预览将按新配置加载。',
            });
          }
        }
        await loadBootstrap(true);
        return res;
      } catch (err) {
        setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
        return null;
      } finally {
        setBusyAction(null);
      }
    },
    [loadBootstrap],
  );

  return {
    bootstrap,
    selectedSiteKey,
    setSelectedSiteKey,
    currentSite,
    selectedAgentId,
    setSelectedAgentId,
    loading,
    busyAction,
    notice,
    setNotice,
    loadBootstrap,
    refreshContext,
    createSite,
    deleteSite,
    generateBlueprint,
    restoreCheckpoint,
    uploadSiteFile,
    removeSiteMaterial,
    removeSiteLogo,
    relocateStagedLogo,
    startPreview,
    stopPreview,
    setContentMode,
    retryInstall,
    cancelInstall,
    fetchInstallLog,
    openFolder,
    openExternalUrl,
    openHostedDomains,
    openNativeAgentUi,
    runAudit,
    injectSeed,
    loadDeployHandoff,
    bootstrapCms,
    publishSite,
    syncToObjectProject,
    patchSiteBlueprint,
  };
}
