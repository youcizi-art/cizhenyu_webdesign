import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WorkspaceViewMode } from '../components/topbar/SitesTopBar';
import {
  buildProvisionalBlueprint,
  mergeProvisionalIntoSiteBlueprint,
} from '../lib/provisionalBlueprint';
import {
  draftFromSiteBlueprint,
  emptySetupDraft,
  type SetupWizardMode,
  type SiteSetupDraft,
} from '../lib/setupDraft';
import type {
  B2bIndustryPreset,
  BlueprintGenerateResponse,
  SiteBlueprint,
  SiteTypeSpec,
} from '../types/studio';
import type { useSiteAgentStream } from './useSiteAgentStream';
import { apiJson, type useSitesWorkspace } from './useSitesWorkspace';

type SitesWorkspace = ReturnType<typeof useSitesWorkspace>;
type SiteAgentStream = ReturnType<typeof useSiteAgentStream>;

export interface UseSiteSetupFlowOptions {
  ws: SitesWorkspace;
  stream: SiteAgentStream;
  setViewMode: (mode: WorkspaceViewMode) => void;
}

/**
 * 建站向导会话：
 * - 步骤 3 可继续编辑蓝图（本地临时蓝图），或二次确认后拉取模板；
 * - 进入 Agent 仅在模板已拉取之后（第 3 步拉取后，或完成步骤后生成蓝图）。
 */
export function useSiteSetupFlow({ ws, stream, setViewMode }: UseSiteSetupFlowOptions) {
  const [setupMode, setSetupMode] = useState<SetupWizardMode | null>(null);
  const [setupDraft, setSetupDraft] = useState<SiteSetupDraft>(() => emptySetupDraft());
  const [setupInitialStep, setSetupInitialStep] = useState(0);
  const [ensuringSite, setEnsuringSite] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingMaterial, setUploadingMaterial] = useState(false);
  const [confirmModalResult, setConfirmModalResult] = useState<BlueprintGenerateResponse | null>(
    null,
  );
  const [provisionalBlueprint, setProvisionalBlueprint] = useState<SiteBlueprint | null>(null);
  const mergedProvisionalForKeyRef = useRef<string | null>(null);
  /** 暂存 Logo 当前落在哪个 siteKey 目录下（建站前可随标识变更迁移） */
  const stagedLogoKeyRef = useRef<string>('');
  /** 已建站时蓝图本地编辑防抖落盘，避免 refreshWorkspace 冲掉未保存字段 */
  const persistTimerRef = useRef<number | null>(null);
  const latestBlueprintRef = useRef<SiteBlueprint | null>(null);

  const catalog = ws.bootstrap?.catalog;
  const streamBlueprint = stream.blueprint;

  const draftKey = setupDraft.siteKey.trim().toLowerCase();
  const wizardSite =
    setupMode === 'configure'
      ? ws.currentSite
      : ws.currentSite && draftKey && ws.currentSite.siteKey === draftKey
        ? ws.currentSite
        : null;
  const templatePulled = Boolean(wizardSite);

  // 切换站点：已构建 → 工作台；未构建 → 配置向导；无站点则清空
  useEffect(() => {
    if (!ws.currentSite) {
      setConfirmModalResult(null);
      if (setupMode !== 'create') {
        setSetupMode(null);
        setProvisionalBlueprint(null);
        mergedProvisionalForKeyRef.current = null;
      }
      return;
    }
    setConfirmModalResult(null);

    if (setupMode === 'create') {
      // 刚在向导内拉取模板：保持 create 会话
      return;
    }

    if (ws.currentSite.hasBuiltOnce || stream.live.running) {
      setSetupMode(null);
      setProvisionalBlueprint(null);
      setViewMode('studio');
    } else {
      setSetupDraft(draftFromSiteBlueprint(ws.currentSite, stream.blueprint));
      setProvisionalBlueprint(null);
      setSetupInitialStep(3);
      setSetupMode('configure');
      setViewMode('blueprint');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: siteKey gate
  }, [ws.currentSite?.siteKey]);

  // 创建成功后 draft 与蓝图对齐（仅 draft 已指向当前站时）
  useEffect(() => {
    if (setupMode !== 'create' || !ws.currentSite || !stream.blueprint) return;
    setSetupDraft((prev) => {
      const key = prev.siteKey.trim().toLowerCase();
      if (!key || key !== ws.currentSite!.siteKey) return prev;
      return {
        ...prev,
        siteKey: ws.currentSite!.siteKey,
        displayName: stream.blueprint?.displayName || prev.displayName,
        topic: stream.blueprint?.topic || prev.topic,
        siteType: stream.blueprint?.siteType || prev.siteType,
        industryId: stream.blueprint?.industryId || prev.industryId,
        customIndustryName: stream.blueprint?.customIndustryName || prev.customIndustryName,
      };
    });
  }, [setupMode, ws.currentSite?.siteKey, stream.blueprint?.updatedAt]);

  const activeBlueprint = wizardSite ? streamBlueprint : provisionalBlueprint;
  latestBlueprintRef.current = activeBlueprint;

  const schedulePersistBlueprint = useCallback(
    (siteKey: string) => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = window.setTimeout(() => {
        const bp = latestBlueprintRef.current;
        if (!bp || bp.siteKey.replace(/_/g, '-') !== siteKey.replace(/_/g, '-')) return;
        void apiJson<{ ok: boolean; blueprint: SiteBlueprint }>(
          `/api/sites/${encodeURIComponent(siteKey)}/blueprint`,
          { method: 'PATCH', body: JSON.stringify(bp) },
        )
          .then((res) => {
            if (!res?.blueprint) return;
            stream.setBlueprint((prev) => {
              if (!prev) return res.blueprint;
              const localT = Date.parse(String(prev.updatedAt || '')) || 0;
              const remoteT = Date.parse(String(res.blueprint.updatedAt || '')) || 0;
              // 落盘返回期间又有更新：保留本地，等待下一轮防抖
              if (localT > remoteT) return prev;
              return res.blueprint;
            });
          })
          .catch(() => {
            // 落盘失败不打断向导编辑；下次编辑或生成蓝图时再写
          });
      }, 450);
    },
    [stream.setBlueprint],
  );

  useEffect(() => {
    return () => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    };
  }, []);

  // 拉取模板后：把临时蓝图可编辑字段叠到服务端蓝图（只合并一次）
  useEffect(() => {
    if (!wizardSite || !stream.blueprint || !provisionalBlueprint) return;
    if (mergedProvisionalForKeyRef.current === wizardSite.siteKey) return;
    mergedProvisionalForKeyRef.current = wizardSite.siteKey;
    const merged = {
      ...mergeProvisionalIntoSiteBlueprint(stream.blueprint, provisionalBlueprint),
      updatedAt: new Date().toISOString(),
    };
    stream.setBlueprint(merged);
    setProvisionalBlueprint(null);
    latestBlueprintRef.current = merged;
    schedulePersistBlueprint(wizardSite.siteKey);
  }, [
    wizardSite?.siteKey,
    stream.blueprint?.updatedAt,
    provisionalBlueprint,
    stream.setBlueprint,
    schedulePersistBlueprint,
  ]);

  const updateBlueprintLocal = useCallback(
    (patch: Partial<SiteBlueprint>) => {
      const stamped = { ...patch, updatedAt: new Date().toISOString() };
      if (wizardSite) {
        stream.setBlueprint((prev) => {
          const next = prev ? { ...prev, ...stamped } : prev;
          latestBlueprintRef.current = next;
          return next;
        });
        schedulePersistBlueprint(wizardSite.siteKey);
        return;
      }
      setProvisionalBlueprint((prev) => {
        const next = prev ? { ...prev, ...stamped } : prev;
        latestBlueprintRef.current = next;
        return next;
      });
    },
    [wizardSite, stream.setBlueprint, schedulePersistBlueprint],
  );

  const updateDraft = useCallback((patch: Partial<SiteSetupDraft>) => {
    setSetupDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const currentSiteType = useMemo(() => {
    const typeId = activeBlueprint?.siteType || setupDraft.siteType;
    return catalog?.siteTypes.find((t) => t.id === typeId) || catalog?.siteTypes[0];
  }, [catalog, activeBlueprint?.siteType, setupDraft.siteType]);

  const currentIndustry = useMemo(() => {
    const id = activeBlueprint?.industryId || setupDraft.industryId;
    return catalog?.industries.find((i) => i.id === id) || null;
  }, [catalog, activeBlueprint?.industryId, setupDraft.industryId]);

  const availableModules = useMemo(() => {
    if (!catalog) return [];
    const siteType = activeBlueprint?.siteType || setupDraft.siteType;
    return catalog.modules.filter(
      (m) =>
        m.siteTypes.includes('all') ||
        m.siteTypes.includes(siteType) ||
        siteType === 'custom',
    );
  }, [catalog, activeBlueprint?.siteType, setupDraft.siteType]);

  const syncDraftIntoBlueprint = useCallback(() => {
    if (!activeBlueprint) return;
    updateBlueprintLocal({
      topic: setupDraft.topic.trim(),
      displayName: setupDraft.displayName.trim() || activeBlueprint.displayName,
      industryId: setupDraft.industryId,
      customIndustryName: setupDraft.customIndustryName,
    });
  }, [activeBlueprint, setupDraft, updateBlueprintLocal]);

  const ensureProvisionalBlueprint = useCallback(() => {
    if (!catalog) return null;
    setProvisionalBlueprint((prev) => {
      if (prev) {
        return {
          ...prev,
          siteKey: setupDraft.siteKey.trim().toLowerCase() || prev.siteKey,
          topic: setupDraft.topic.trim(),
          displayName: setupDraft.displayName.trim() || prev.displayName,
          siteType: setupDraft.siteType || prev.siteType,
          industryId: setupDraft.industryId,
          customIndustryName: setupDraft.customIndustryName,
        };
      }
      return buildProvisionalBlueprint(setupDraft, catalog);
    });
    return true;
  }, [catalog, setupDraft]);

  const handleSelectSiteType = useCallback(
    (spec: SiteTypeSpec) => {
      if (templatePulled) return;
      const industry =
        spec.id === 'b2b'
          ? catalog?.industries.find((i) => i.id === setupDraft.industryId)
          : null;
      const nextModules = industry ? industry.defaultModules : spec.defaultModules;
      updateDraft({
        siteType: spec.id,
        industryId: spec.supportsIndustryPresets ? setupDraft.industryId : '',
        customIndustryName: spec.supportsIndustryPresets ? setupDraft.customIndustryName : '',
      });
      updateBlueprintLocal({
        siteType: spec.id,
        selectedModules: nextModules,
        templateId: industry?.recommendedTemplate || spec.recommendedTemplate,
        industryId: spec.supportsIndustryPresets ? setupDraft.industryId : '',
        customIndustryName: spec.supportsIndustryPresets ? setupDraft.customIndustryName : '',
      });
    },
    [
      templatePulled,
      catalog,
      setupDraft.industryId,
      setupDraft.customIndustryName,
      updateDraft,
      updateBlueprintLocal,
    ],
  );

  const handleSelectIndustry = useCallback(
    (ind: B2bIndustryPreset) => {
      updateDraft({ industryId: ind.id });
      updateBlueprintLocal({
        industryId: ind.id,
        primaryColor: ind.primaryColor,
        accentColor: ind.accentColor,
        surfaceMode: ind.surfaceMode,
        daisyTheme: ind.defaultTheme,
        selectedModules: ind.defaultModules,
        templateId: ind.recommendedTemplate,
      });
    },
    [updateDraft, updateBlueprintLocal],
  );

  const handleToggleModule = useCallback(
    (moduleId: string) => {
      if (!activeBlueprint) return;
      const target = availableModules.find((m) => m.id === moduleId);
      if (!target || target.locked) return;
      const cur = new Set(activeBlueprint.selectedModules);
      if (cur.has(moduleId)) {
        cur.delete(moduleId);
        for (const m of availableModules) {
          if (m.requires?.includes(moduleId)) cur.delete(m.id);
        }
      } else {
        cur.add(moduleId);
        for (const req of target.requires || []) cur.add(req);
        for (const pair of target.pairedWith || []) cur.add(pair);
      }
      updateBlueprintLocal({ selectedModules: [...cur] });
    },
    [activeBlueprint, availableModules, updateBlueprintLocal],
  );

  const handleUploadLogo = useCallback(
    async (file: File) => {
      const targetKey = (
        wizardSite?.siteKey ||
        setupDraft.siteKey.trim().toLowerCase()
      ).trim();
      if (!targetKey) {
        ws.setNotice({
          kind: 'error',
          text: '请先填写站点标识，再上传品牌 Logo。',
        });
        return;
      }
      setUploadingLogo(true);
      try {
        const res = await ws.uploadSiteFile(targetKey, 'logo', file);
        if (res.staged) {
          stagedLogoKeyRef.current = targetKey;
        } else {
          stagedLogoKeyRef.current = '';
        }
        updateBlueprintLocal({ logoPath: res.relPath });
        ws.setNotice({
          kind: 'success',
          text: res.staged
            ? `品牌 Logo 已暂存，创建站点后将自动写入 ${res.relPath}`
            : `品牌 Logo 已保存至 ${res.relPath}`,
        });
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setUploadingLogo(false);
      }
    },
    [ws, wizardSite, setupDraft.siteKey, updateBlueprintLocal],
  );

  const handleClearLogo = useCallback(async () => {
    const targetKey = (
      wizardSite?.siteKey ||
      stagedLogoKeyRef.current ||
      setupDraft.siteKey.trim().toLowerCase()
    ).trim();
    if (!targetKey) {
      updateBlueprintLocal({ logoPath: '' });
      stagedLogoKeyRef.current = '';
      return;
    }
    setUploadingLogo(true);
    try {
      await ws.removeSiteLogo(targetKey);
      stagedLogoKeyRef.current = '';
      updateBlueprintLocal({ logoPath: '' });
      ws.setNotice({ kind: 'success', text: '已清除品牌 Logo 文件。' });
    } catch (err) {
      ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setUploadingLogo(false);
    }
  }, [ws, wizardSite, setupDraft.siteKey, updateBlueprintLocal]);

  const handleUploadMaterial = useCallback(
    async (file: File) => {
      const targetKey = (
        wizardSite?.siteKey ||
        setupDraft.siteKey.trim().toLowerCase()
      ).trim();
      if (!targetKey) {
        ws.setNotice({
          kind: 'error',
          text: '请先填写站点标识，再上传业务资料。',
        });
        return;
      }
      const existing = activeBlueprint?.materialDocs || [];
      if (existing.length >= 5) {
        ws.setNotice({ kind: 'error', text: '每站最多上传 5 份业务资料。' });
        return;
      }
      setUploadingMaterial(true);
      try {
        const res = await ws.uploadSiteFile(targetKey, 'material', file);
        const entry = {
          id: String(res.id || ''),
          name: String(res.name || file.name),
          relPath: String(res.relPath || ''),
          mdRelPath: String(res.mdRelPath || ''),
          status: String(res.status || 'ok'),
          error: String(res.error || ''),
          chars: Number(res.chars || 0),
          staged: Boolean(res.staged),
        };
        const nextDocs = [...existing.filter((d) => d.id !== entry.id), entry];
        updateBlueprintLocal({
          materialDocs: nextDocs,
          contentSourceMode: 'materials',
        });
        ws.setNotice({
          kind: 'success',
          text: res.staged
            ? `已本地转换并暂存「${entry.name}」，创建站点后写入资料包`
            : `已本地转换「${entry.name}」（${entry.chars} 字）`,
        });
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setUploadingMaterial(false);
      }
    },
    [ws, wizardSite, setupDraft.siteKey, activeBlueprint?.materialDocs, updateBlueprintLocal],
  );

  const handleRemoveMaterial = useCallback(
    async (materialId: string) => {
      const targetKey = (
        wizardSite?.siteKey ||
        setupDraft.siteKey.trim().toLowerCase()
      ).trim();
      if (!targetKey || !materialId) return;
      setUploadingMaterial(true);
      try {
        const res = await ws.removeSiteMaterial(targetKey, materialId);
        const nextDocs = Array.isArray(res.materialDocs)
          ? res.materialDocs
          : (activeBlueprint?.materialDocs || []).filter((d) => d.id !== materialId);
        updateBlueprintLocal({
          materialDocs: nextDocs,
          contentSourceMode:
            nextDocs.length > 0 || String(activeBlueprint?.realBusinessMaterials || '').trim()
              ? activeBlueprint?.contentSourceMode || 'materials'
              : 'agent',
        });
        ws.setNotice({ kind: 'success', text: '已移除业务资料。' });
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setUploadingMaterial(false);
      }
    },
    [
      ws,
      wizardSite,
      setupDraft.siteKey,
      activeBlueprint?.materialDocs,
      activeBlueprint?.realBusinessMaterials,
      activeBlueprint?.contentSourceMode,
      updateBlueprintLocal,
    ],
  );

  // 向导中修改站点标识时，迁移尚未建站的暂存 Logo
  useEffect(() => {
    const next = setupDraft.siteKey.trim().toLowerCase();
    const from = stagedLogoKeyRef.current;
    if (!from || !next || from === next || wizardSite) return;
    if (!provisionalBlueprint?.logoPath) return;
    void ws
      .relocateStagedLogo(from, next)
      .then((res) => {
        if (res?.moved || res?.ok) stagedLogoKeyRef.current = next;
      })
      .catch(() => {
        // 迁移失败不阻断向导；创建前会再尝试一次对齐
      });
  }, [setupDraft.siteKey, wizardSite, provisionalBlueprint?.logoPath, ws]);

  const openCreateWizard = useCallback(() => {
    setSetupDraft(emptySetupDraft(catalog?.siteTypes[0]?.id || 'b2b'));
    setProvisionalBlueprint(null);
    mergedProvisionalForKeyRef.current = null;
    stagedLogoKeyRef.current = '';
    setSetupInitialStep(0);
    setSetupMode('create');
    setViewMode('blueprint');
  }, [catalog?.siteTypes, setViewMode]);

  const openConfigureWizard = useCallback(() => {
    if (!ws.currentSite) return;
    setSetupDraft(draftFromSiteBlueprint(ws.currentSite, stream.blueprint));
    setProvisionalBlueprint(null);
    setSetupInitialStep(3);
    setSetupMode('configure');
    setViewMode('blueprint');
  }, [ws.currentSite, stream.blueprint, setViewMode]);

  const closeSetupWizard = useCallback(() => {
    setSetupMode(null);
    setViewMode('studio');
  }, [setViewMode]);

  /** 拉取站点类型模板（创建工程）；已存在则仅同步 draft */
  const ensureSiteCreated = useCallback(async () => {
    const targetSiteKey = setupDraft.siteKey.trim().toLowerCase();
    const isExistingCurrent =
      (ws.currentSite && ws.currentSite.siteKey === targetSiteKey) ||
      (setupMode === 'configure' && Boolean(ws.currentSite));

    if (isExistingCurrent && ws.currentSite) {
      syncDraftIntoBlueprint();
      return true;
    }

    setEnsuringSite(true);
    try {
      // 建站前把暂存 Logo 对齐到最终 siteKey，避免标识中途改过导致迁入失败
      const stagedFrom = stagedLogoKeyRef.current.trim();
      if (stagedFrom && stagedFrom !== targetSiteKey && provisionalBlueprint?.logoPath) {
        try {
          await ws.relocateStagedLogo(stagedFrom, targetSiteKey);
          stagedLogoKeyRef.current = targetSiteKey;
        } catch {
          // createSite 内仍会按最终 key 尝试 promote
        }
      }
      const bp = provisionalBlueprint || activeBlueprint;
      const created = await ws.createSite({
        siteKey: targetSiteKey,
        displayName: setupDraft.displayName.trim(),
        topic: setupDraft.topic.trim(),
        siteType: setupDraft.siteType,
        industryId: setupDraft.industryId,
        customIndustryName: setupDraft.customIndustryName,
        realBusinessMaterials: bp?.realBusinessMaterials || '',
        contentSourceMode: bp?.contentSourceMode || 'agent',
        materialDocs: Array.isArray(bp?.materialDocs) ? bp.materialDocs : [],
        referenceSites: Array.isArray(bp?.referenceSites) ? bp.referenceSites : [],
      });
      if (created) stagedLogoKeyRef.current = '';
      return Boolean(created);
    } finally {
      setEnsuringSite(false);
    }
  }, [
    ws,
    setupDraft,
    setupMode,
    syncDraftIntoBlueprint,
    provisionalBlueprint,
    activeBlueprint,
  ]);

  const resolveBlueprintForGenerate = useCallback(
    async (siteKey: string): Promise<SiteBlueprint | null> => {
      let bp = stream.blueprint;
      if (!bp || bp.siteKey.replace(/_/g, '-') !== siteKey) {
        try {
          const wsData = await apiJson<{ blueprint: SiteBlueprint }>(
            `/api/sites/${encodeURIComponent(siteKey)}/workspace`,
          );
          bp = wsData.blueprint;
          stream.setBlueprint(bp);
        } catch {
          bp = stream.blueprint;
        }
      }
      if (!bp) return null;

      const fromProvisional = provisionalBlueprint
        ? mergeProvisionalIntoSiteBlueprint(bp, provisionalBlueprint)
        : bp;

      return {
        ...fromProvisional,
        topic: setupDraft.topic.trim() || fromProvisional.topic,
        displayName: setupDraft.displayName.trim() || fromProvisional.displayName,
        industryId: setupDraft.industryId || fromProvisional.industryId,
        customIndustryName: setupDraft.customIndustryName || fromProvisional.customIndustryName,
        // 站点类型以已拉取模板为准
        siteType: fromProvisional.siteType || setupDraft.siteType,
      };
    },
    [stream, provisionalBlueprint, setupDraft],
  );

  /** 模板已拉取后：保存并生成蓝图，打开确认弹窗以进入 Agent */
  const handleSaveAndGenerateBlueprint = useCallback(async () => {
    const ok = await ensureSiteCreated();
    const siteKey = setupDraft.siteKey.trim().toLowerCase() || ws.selectedSiteKey;
    if (!ok || !siteKey) return;

    const merged = await resolveBlueprintForGenerate(siteKey);
    if (!merged) {
      ws.setNotice({ kind: 'error', text: '站点蓝图尚未就绪，请稍后重试。' });
      return;
    }
    if (!merged.topic.trim()) {
      ws.setNotice({ kind: 'error', text: '请先填写网站描述。' });
      return;
    }

    try {
      const res = await ws.generateBlueprint(siteKey, merged);
      stream.setBlueprint(res.blueprint);
      setProvisionalBlueprint(null);
      setConfirmModalResult(res);
    } catch (err) {
      ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  }, [ensureSiteCreated, resolveBlueprintForGenerate, ws, stream, setupDraft]);

  const clearSetupMode = useCallback(() => setSetupMode(null), []);

  const showWizard = Boolean(setupMode && catalog);
  const wizardBlueprint = activeBlueprint;

  return {
    setupMode,
    setupDraft,
    setupInitialStep,
    ensuringSite,
    uploadingLogo,
    uploadingMaterial,
    confirmModalResult,
    catalog,
    blueprint: activeBlueprint,
    currentSiteType,
    currentIndustry,
    availableModules,
    showWizard,
    wizardSite,
    wizardBlueprint,
    templatePulled,
    setSetupMode,
    setConfirmModalResult,
    clearSetupMode,
    updateDraft,
    updateBlueprintLocal,
    ensureProvisionalBlueprint,
    handleSelectSiteType,
    handleSelectIndustry,
    handleToggleModule,
    handleUploadLogo,
    handleClearLogo,
    handleUploadMaterial,
    handleRemoveMaterial,
    openCreateWizard,
    openConfigureWizard,
    closeSetupWizard,
    ensureSiteCreated,
    handleSaveAndGenerateBlueprint,
  };
}
