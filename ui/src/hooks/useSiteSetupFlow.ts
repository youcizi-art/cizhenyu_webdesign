import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorkspaceViewMode } from '../components/topbar/SitesTopBar';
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
 * 建站向导会话：创建 / 配置模式、draft、蓝图选择与「确保站点已创建 → 生成蓝图」。
 * App 只做组合；向导副作用与业务动作集中在此。
 */
export function useSiteSetupFlow({ ws, stream, setViewMode }: UseSiteSetupFlowOptions) {
  const [setupMode, setSetupMode] = useState<SetupWizardMode | null>(null);
  const [setupDraft, setSetupDraft] = useState<SiteSetupDraft>(() => emptySetupDraft());
  const [setupInitialStep, setSetupInitialStep] = useState(0);
  const [ensuringSite, setEnsuringSite] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [confirmModalResult, setConfirmModalResult] = useState<BlueprintGenerateResponse | null>(
    null,
  );

  const catalog = ws.bootstrap?.catalog;
  const blueprint = stream.blueprint;

  // 切换站点：已构建 → 工作台；未构建 → 配置向导（从视觉步起）；无站点则清空
  useEffect(() => {
    if (!ws.currentSite) {
      setConfirmModalResult(null);
      if (setupMode !== 'create') setSetupMode(null);
      return;
    }
    setConfirmModalResult(null);

    if (setupMode === 'create') {
      // 刚在向导内创建成功：保持 create 会话，等待蓝图加载后继续步骤 4+
      return;
    }

    if (ws.currentSite.hasBuiltOnce || stream.live.running) {
      setSetupMode(null);
      setViewMode('studio');
    } else {
      setSetupDraft(draftFromSiteBlueprint(ws.currentSite, stream.blueprint));
      setSetupInitialStep(3);
      setSetupMode('configure');
      setViewMode('blueprint');
    }
    // 仅随站点切换驱动；setupMode / stream 取当前闭包值
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: siteKey gate
  }, [ws.currentSite?.siteKey]);

  // 创建成功后 draft 与蓝图对齐（尤其 displayName）
  // 仅当 draft 已指向当前站点时同步；空 draft 的「添加」新建不得用旧站信息预填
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

  const updateBlueprintLocal = useCallback(
    (patch: Partial<SiteBlueprint>) => {
      stream.setBlueprint((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [stream.setBlueprint],
  );

  const updateDraft = useCallback((patch: Partial<SiteSetupDraft>) => {
    setSetupDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const currentSiteType = useMemo(() => {
    const typeId = blueprint?.siteType || setupDraft.siteType;
    return catalog?.siteTypes.find((t) => t.id === typeId) || catalog?.siteTypes[0];
  }, [catalog, blueprint?.siteType, setupDraft.siteType]);

  const currentIndustry = useMemo(() => {
    const id = blueprint?.industryId || setupDraft.industryId;
    return catalog?.industries.find((i) => i.id === id) || null;
  }, [catalog, blueprint?.industryId, setupDraft.industryId]);

  const availableModules = useMemo(() => {
    if (!catalog) return [];
    const siteType = blueprint?.siteType || setupDraft.siteType;
    return catalog.modules.filter(
      (m) =>
        m.siteTypes.includes('all') ||
        m.siteTypes.includes(siteType) ||
        siteType === 'custom',
    );
  }, [catalog, blueprint?.siteType, setupDraft.siteType]);

  const syncDraftIntoBlueprint = useCallback(() => {
    if (!blueprint) return;
    updateBlueprintLocal({
      topic: setupDraft.topic.trim(),
      displayName: setupDraft.displayName.trim() || blueprint.displayName,
      siteType: setupDraft.siteType,
      industryId: setupDraft.industryId,
      customIndustryName: setupDraft.customIndustryName,
    });
  }, [blueprint, setupDraft, updateBlueprintLocal]);

  const handleSelectSiteType = useCallback(
    (spec: SiteTypeSpec) => {
      if (setupMode === 'configure' && ws.currentSite?.hasBuiltOnce) {
        return;
      }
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
      if (blueprint) {
        updateBlueprintLocal({
          siteType: spec.id,
          selectedModules: nextModules,
          templateId: industry?.recommendedTemplate || spec.recommendedTemplate,
          industryId: spec.supportsIndustryPresets ? setupDraft.industryId : '',
          customIndustryName: spec.supportsIndustryPresets ? setupDraft.customIndustryName : '',
        });
      }
    },
    [
      setupMode,
      ws.currentSite?.hasBuiltOnce,
      catalog,
      setupDraft.industryId,
      setupDraft.customIndustryName,
      blueprint,
      updateDraft,
      updateBlueprintLocal,
    ],
  );

  const handleSelectIndustry = useCallback(
    (ind: B2bIndustryPreset) => {
      updateDraft({ industryId: ind.id });
      if (blueprint) {
        updateBlueprintLocal({
          industryId: ind.id,
          primaryColor: ind.primaryColor,
          accentColor: ind.accentColor,
          surfaceMode: ind.surfaceMode,
          daisyTheme: ind.defaultTheme,
          selectedModules: ind.defaultModules,
          templateId: ind.recommendedTemplate,
        });
      }
    },
    [blueprint, updateDraft, updateBlueprintLocal],
  );

  const handleToggleModule = useCallback(
    (moduleId: string) => {
      if (!blueprint) return;
      const target = availableModules.find((m) => m.id === moduleId);
      if (!target || target.locked) return;
      const cur = new Set(blueprint.selectedModules);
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
    [blueprint, availableModules, updateBlueprintLocal],
  );

  const handleUploadLogo = useCallback(
    async (file: File) => {
      if (!ws.currentSite) return;
      setUploadingLogo(true);
      try {
        const res = await ws.uploadSiteFile(ws.currentSite.siteKey, 'logo', file);
        updateBlueprintLocal({ logoPath: res.relPath });
        ws.setNotice({ kind: 'success', text: `品牌 Logo 已保存至 ${res.relPath}` });
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setUploadingLogo(false);
      }
    },
    [ws, updateBlueprintLocal],
  );

  const openCreateWizard = useCallback(() => {
    setSetupDraft(emptySetupDraft(catalog?.siteTypes[0]?.id || 'b2b'));
    setSetupInitialStep(0);
    setSetupMode('create');
    setViewMode('blueprint');
  }, [catalog?.siteTypes, setViewMode]);

  const openConfigureWizard = useCallback(() => {
    if (!ws.currentSite) return;
    setSetupDraft(draftFromSiteBlueprint(ws.currentSite, stream.blueprint));
    setSetupInitialStep(3);
    setSetupMode('configure');
    setViewMode('blueprint');
  }, [ws.currentSite, stream.blueprint, setViewMode]);

  const closeSetupWizard = useCallback(() => {
    setSetupMode(null);
    setViewMode('studio');
  }, [setViewMode]);

  const ensureSiteCreated = useCallback(async () => {
    const targetSiteKey = setupDraft.siteKey.trim().toLowerCase();
    const isExistingCurrent =
      (ws.currentSite && ws.currentSite.siteKey === targetSiteKey) ||
      (setupMode === 'configure' && Boolean(ws.currentSite));

    if (isExistingCurrent && ws.currentSite) {
      // 未构建前若用户退回 Step 03 切换了站点类型，自动调用后端无损重装目标独立模板
      const targetSpec = catalog?.siteTypes.find((t) => t.id === setupDraft.siteType);
      const needsReinstall =
        !ws.currentSite.hasBuiltOnce &&
        Boolean(setupDraft.siteType) &&
        Boolean(targetSpec?.templateDir) &&
        ws.currentSite.installedTemplateDir !== targetSpec?.templateDir;

      if (needsReinstall) {
        setEnsuringSite(true);
        try {
          const res = await apiJson<{
            ok: boolean;
            switched: boolean;
            blueprint?: SiteBlueprint;
          }>(`/api/sites/${encodeURIComponent(ws.currentSite.siteKey)}/switch-template`, {
            method: 'POST',
            body: JSON.stringify({ siteType: setupDraft.siteType }),
          });
          if (res.blueprint) {
            stream.setBlueprint(res.blueprint);
          }
          await ws.loadBootstrap(true);
          ws.setNotice({
            kind: 'info',
            text: `已切换并安装「${targetSpec?.name || setupDraft.siteType}」独立模板工程。`,
          });
          return true;
        } catch (err) {
          ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
          return false;
        } finally {
          setEnsuringSite(false);
        }
      }

      syncDraftIntoBlueprint();
      return true;
    }

    setEnsuringSite(true);
    try {
      const created = await ws.createSite({
        siteKey: targetSiteKey,
        displayName: setupDraft.displayName.trim(),
        topic: setupDraft.topic.trim(),
        siteType: setupDraft.siteType,
        industryId: setupDraft.industryId,
        customIndustryName: setupDraft.customIndustryName,
      });
      return Boolean(created);
    } finally {
      setEnsuringSite(false);
    }
  }, [ws, stream, catalog, setupDraft, setupMode, syncDraftIntoBlueprint]);

  const handleSaveAndGenerateBlueprint = useCallback(async () => {
    const ok = await ensureSiteCreated();
    const siteKey = setupDraft.siteKey.trim().toLowerCase() || ws.selectedSiteKey;
    if (!ok || !siteKey) return;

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
    if (!bp) {
      ws.setNotice({ kind: 'error', text: '站点蓝图尚未就绪，请稍后重试。' });
      return;
    }

    const merged: SiteBlueprint = {
      ...bp,
      topic: setupDraft.topic.trim() || bp.topic,
      displayName: setupDraft.displayName.trim() || bp.displayName,
      siteType: setupDraft.siteType || bp.siteType,
      industryId: setupDraft.industryId,
      customIndustryName: setupDraft.customIndustryName,
    };

    if (!merged.topic.trim()) {
      ws.setNotice({ kind: 'error', text: '请先填写网站描述。' });
      return;
    }

    try {
      const res = await ws.generateBlueprint(siteKey, merged);
      stream.setBlueprint(res.blueprint);
      setConfirmModalResult(res);
    } catch (err) {
      ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  }, [ensureSiteCreated, ws, stream, setupDraft]);

  const handleSkipToAgent = useCallback(async () => {
    await handleSaveAndGenerateBlueprint();
  }, [handleSaveAndGenerateBlueprint]);

  const clearSetupMode = useCallback(() => setSetupMode(null), []);

  const draftKey = setupDraft.siteKey.trim().toLowerCase();
  const showWizard = Boolean(setupMode && catalog);
  const wizardSite =
    setupMode === 'configure'
      ? ws.currentSite
      : ws.currentSite && ws.currentSite.siteKey === draftKey
        ? ws.currentSite
        : null;
  const wizardBlueprint = wizardSite ? blueprint : null;

  return {
    setupMode,
    setupDraft,
    setupInitialStep,
    ensuringSite,
    uploadingLogo,
    confirmModalResult,
    catalog,
    blueprint,
    currentSiteType,
    currentIndustry,
    availableModules,
    showWizard,
    wizardSite,
    wizardBlueprint,
    setSetupMode,
    setConfirmModalResult,
    clearSetupMode,
    updateDraft,
    updateBlueprintLocal,
    handleSelectSiteType,
    handleSelectIndustry,
    handleToggleModule,
    handleUploadLogo,
    openCreateWizard,
    openConfigureWizard,
    closeSetupWizard,
    ensureSiteCreated,
    handleSaveAndGenerateBlueprint,
    handleSkipToAgent,
  };
}
