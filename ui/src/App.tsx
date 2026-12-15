import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { FolderPlus, Layers, Loader2, X } from 'lucide-react';
import { BlueprintConfirmModal } from './components/blueprint/BlueprintConfirmModal';
import { PublishDrawer } from './components/studio/PublishDrawer';
import { StudioSplitWorkspace } from './components/studio/StudioSplitWorkspace';
import { SitesTopBar, type WorkspaceViewMode } from './components/topbar/SitesTopBar';
import {
  draftFromSiteBlueprint,
  emptySetupDraft,
  SiteSetupWizard,
  type SetupWizardMode,
  type SiteSetupDraft,
} from './components/wizard/SiteSetupWizard';
import { useSiteAgentStream } from './hooks/useSiteAgentStream';
import { apiJson, useSitesWorkspace } from './hooks/useSitesWorkspace';
import type {
  B2bIndustryPreset,
  BlueprintGenerateResponse,
  PickedElementInfo,
  SiteBlueprint,
  SiteTypeSpec,
  UploadedAttachment,
} from './types/studio';
import './styles/globals.css';

/**
 * 磁帧鱼 WebDesign Studio：
 * 统一 6 步建站向导（身份→描述→类型→视觉→模块→资料）→ 确认后进入三栏 Agent 工作台。
 */
export function App() {
  const ws = useSitesWorkspace();
  const [publishOpen, setPublishOpen] = useState(false);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('studio');
  const [setupMode, setSetupMode] = useState<SetupWizardMode | null>(null);
  const [setupDraft, setSetupDraft] = useState<SiteSetupDraft>(() => emptySetupDraft());
  const [setupInitialStep, setSetupInitialStep] = useState(0);
  const [ensuringSite, setEnsuringSite] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);
  const [promptValue, setPromptValue] = useState('');
  const [pickedElement, setPickedElement] = useState<PickedElementInfo | null>(null);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [fileChangeTick, setFileChangeTick] = useState(0);
  const [activePreviewPath, setActivePreviewPath] = useState('');
  const [confirmModalResult, setConfirmModalResult] = useState<BlueprintGenerateResponse | null>(null);

  const handleFileChanged = useCallback(() => {
    setFileChangeTick((t) => t + 1);
  }, []);

  const handleTurnSettled = useCallback(() => {
    void ws.loadBootstrap(true);
    setFileChangeTick((t) => t + 1);
  }, [ws.loadBootstrap]);

  const stream = useSiteAgentStream(ws.selectedSiteKey, handleFileChanged, handleTurnSettled);

  useEffect(() => {
    if (window.parent === window) return;
    const siteName = ws.currentSite?.siteKey || '未选择站点';
    const phase = setupMode ? `向导(${setupMode})` : viewMode;
    window.parent.postMessage(
      { type: 'cizhenyu:context', summary: `WebDesign 站点：${siteName} · ${phase}` },
      '*',
    );
  }, [ws.currentSite?.siteKey, viewMode, setupMode]);

  useEffect(() => {
    const onMsg = (evt: MessageEvent) => {
      if (evt.data?.type === 'cizhenyu:refresh') {
        void ws.loadBootstrap(true);
        setFileChangeTick((t) => t + 1);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [ws.loadBootstrap]);

  // 切换站点：已构建 → 工作台；未构建 → 配置向导（从视觉步起）；无站点则清空
  useEffect(() => {
    if (!ws.currentSite) {
      setPublishOpen(false);
      setConfirmModalResult(null);
      setAttachments([]);
      setPickedElement(null);
      setPromptValue('');
      if (setupMode !== 'create') setSetupMode(null);
      return;
    }
    setAttachments([]);
    setPickedElement(null);
    setPromptValue('');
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

  const catalog = ws.bootstrap?.catalog;
  const blueprint = stream.blueprint;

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
    [catalog, setupDraft.industryId, setupDraft.customIndustryName, blueprint, updateDraft, updateBlueprintLocal],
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

  const handleUploadAttachment = useCallback(
    async (file: File) => {
      if (!ws.currentSite) return;
      setUploadingAttachment(true);
      try {
        const res = await ws.uploadSiteFile(ws.currentSite.siteKey, 'attachment', file);
        setAttachments((prev) => [...prev, { name: res.name, relPath: res.relPath, size: res.size }]);
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      } finally {
        setUploadingAttachment(false);
      }
    },
    [ws],
  );

  const openCreateWizard = useCallback(() => {
    setSetupDraft(emptySetupDraft(catalog?.siteTypes[0]?.id || 'b2b'));
    setSetupInitialStep(0);
    setSetupMode('create');
    setViewMode('blueprint');
  }, [catalog?.siteTypes]);

  const openConfigureWizard = useCallback(() => {
    if (!ws.currentSite) return;
    setSetupDraft(draftFromSiteBlueprint(ws.currentSite, stream.blueprint));
    setSetupInitialStep(3);
    setSetupMode('configure');
    setViewMode('blueprint');
  }, [ws.currentSite, stream.blueprint]);

  const closeSetupWizard = useCallback(() => {
    setSetupMode(null);
    if (ws.currentSite?.hasBuiltOnce) {
      setViewMode('studio');
    } else if (ws.currentSite) {
      setViewMode('studio');
    } else {
      setViewMode('studio');
    }
  }, [ws.currentSite]);

  const ensureSiteCreated = useCallback(async () => {
    if (ws.currentSite && ws.currentSite.siteKey === setupDraft.siteKey.trim().toLowerCase()) {
      syncDraftIntoBlueprint();
      return true;
    }
    if (setupMode === 'configure' && ws.currentSite) {
      syncDraftIntoBlueprint();
      return true;
    }
    setEnsuringSite(true);
    try {
      const created = await ws.createSite({
        siteKey: setupDraft.siteKey.trim().toLowerCase(),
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
  }, [ws, setupDraft, setupMode, syncDraftIntoBlueprint]);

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

  const handleSendChatPrompt = useCallback(
    async (rawInput: string, options?: { forceNewSession?: boolean }) => {
      if (!ws.currentSite) return;
      if (stream.live.running) {
        ws.setNotice({ kind: 'info', text: '当前已有构建任务正在运行，请等待完成或先点击停止。' });
        return;
      }
      const trimmed = rawInput.trim();
      if (!trimmed) return;
      try {
        await stream.startBuild({
          prompt: trimmed,
          agentId: ws.selectedAgentId,
          sessionId: options?.forceNewSession ? null : stream.activeSessionId,
          forceNewSession: Boolean(options?.forceNewSession),
          activePreviewPath,
          pickedElement,
          attachments,
        });
        setPromptValue('');
        setPickedElement(null);
        setAttachments([]);
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      }
    },
    [ws, stream, activePreviewPath, pickedElement, attachments],
  );

  const handleConfirmBlueprintAndBuild = useCallback(
    (finalPrompt: string) => {
      setConfirmModalResult(null);
      setSetupMode(null);
      setViewMode('studio');
      setPreviewOpen(true);
      stream.startNewChat();
      ws.setNotice({
        kind: 'info',
        text: `已使用 ${ws.selectedAgentId === 'opencode_agent' ? 'OpenCode (CLI)' : 'DSH Agent (RPC)'} 自动创建新对话并启动站点构建。`,
      });
      void handleSendChatPrompt(finalPrompt, { forceNewSession: true });
    },
    [ws, stream, handleSendChatPrompt],
  );

  const handleRestoreCheckpoint = useCallback(
    async (hash: string) => {
      if (!ws.currentSite) return;
      const res = await ws.restoreCheckpoint(ws.currentSite.siteKey, hash);
      if (res) setFileChangeTick((t) => t + 1);
    },
    [ws],
  );

  const handleSelectAgentEngine = useCallback(
    (nextAgentId: string) => {
      if (nextAgentId === ws.selectedAgentId) return;
      ws.setSelectedAgentId(nextAgentId);
      if (stream.activeSessionId) {
        stream.startNewChat();
        ws.setNotice({
          kind: 'info',
          text: `已切换至 ${nextAgentId === 'opencode_agent' ? 'OpenCode (CLI)' : 'DSH Agent (RPC)'}。由于不同 Agent 的会话上下文不互通，已为您切换到新对话（站点代码文件共享）。`,
        });
      }
    },
    [ws, stream],
  );

  const handleSelectHistorySession = useCallback(
    (sessionId: string) => {
      const target = stream.sessions.find((s) => s.id === sessionId);
      if (target?.agentId && target.agentId !== ws.selectedAgentId) {
        ws.setSelectedAgentId(target.agentId);
      }
      void stream.selectSession(sessionId);
    },
    [stream, ws],
  );

  const handleTriggerCmsSetupByAgent = useCallback(() => {
    if (!ws.currentSite) return;
    setSetupMode(null);
    setViewMode('studio');
    void handleSendChatPrompt(
      `请严格按照 cms-crm-deploy-workflow 规范：先校验 collections.contract.ts，调用 cmsmcp 为站点 ${ws.currentSite.siteKey} 幂等创建导航分组、所需模型与全部集合（按站点类型配置公开/提交/会员策略），然后调用 deploy_inject_seed（confirm: true）将 seed/ 多语种数据与媒体灌入 CMS，并将 dataSource 切换为 "cms"。`,
    );
  }, [ws.currentSite, handleSendChatPrompt]);

  const deletingSiteKey = ws.busyAction?.startsWith('delete:')
    ? ws.busyAction.slice('delete:'.length)
    : null;

  const showWizard = Boolean(setupMode && catalog);
  const draftKey = setupDraft.siteKey.trim().toLowerCase();
  const wizardSite =
    setupMode === 'configure'
      ? ws.currentSite
      : ws.currentSite && ws.currentSite.siteKey === draftKey
        ? ws.currentSite
        : null;
  const wizardBlueprint = wizardSite ? blueprint : null;

  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#2563eb', borderRadius: 10 } }}>
      <div className="relative flex h-screen flex-col overflow-hidden bg-[#fafafa] text-zinc-900">
        {deletingSiteKey && (
          <div
            role="status"
            aria-live="assertive"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/40 backdrop-blur-xs"
          >
            <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-2xl border border-zinc-200/80 bg-white px-6 py-7 text-center shadow-2xl">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900">
                正在物理删除站点「{deletingSiteKey}」…
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                正在停止关联进程、同步清理底层 Agent 会话并移除本地磁盘目录，请稍候。
              </p>
            </div>
          </div>
        )}

        <SitesTopBar
          sites={ws.bootstrap?.sites || []}
          currentSite={ws.currentSite}
          agents={ws.bootstrap?.agents || []}
          selectedAgentId={ws.selectedAgentId}
          viewMode={showWizard ? 'blueprint' : 'studio'}
          previewOpen={previewOpen}
          busyAction={ws.busyAction}
          onSelectSite={(k) => {
            setSetupMode(null);
            ws.setSelectedSiteKey(k);
          }}
          onOpenCreateModal={openCreateWizard}
          onTogglePreviewPane={() => setPreviewOpen((v) => !v)}
          onReopenBlueprint={openConfigureWizard}
          onSelectAgent={handleSelectAgentEngine}
          onOpenPublishDrawer={() => setPublishOpen(true)}
          onOpenFolder={(k) => void ws.openFolder(k)}
          onOpenNativeAgent={(k) => void ws.openNativeAgentUi(k)}
          onRetryInstall={(k) => void ws.retryInstall(k)}
          onDeleteSite={(k) => ws.deleteSite(k)}
          onRefresh={() => void ws.loadBootstrap(false)}
        />

        {ws.notice && (
          <div
            className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs font-medium ${
              ws.notice.kind === 'error'
                ? 'border-red-200 bg-red-50 text-red-700'
                : ws.notice.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-blue-200 bg-blue-50 text-blue-800'
            }`}
          >
            <span>{ws.notice.text}</span>
            <button type="button" onClick={() => ws.setNotice(null)} className="rounded p-0.5 hover:bg-black/5">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {showWizard ? (
          <SiteSetupWizard
            mode={setupMode!}
            site={wizardSite}
            draft={setupDraft}
            onChangeDraft={updateDraft}
            blueprint={wizardBlueprint}
            catalog={catalog!}
            availableModules={availableModules}
            currentSiteType={currentSiteType || null}
            currentIndustry={currentIndustry}
            objectProjects={ws.bootstrap?.objectProjects || []}
            crmLoggedIn={Boolean(ws.bootstrap?.context?.crm?.loggedIn)}
            uploadingLogo={uploadingLogo}
            creating={ws.busyAction === 'create'}
            generating={ws.busyAction === 'generate-blueprint'}
            ensuringSite={ensuringSite}
            onSelectSiteType={handleSelectSiteType}
            onSelectIndustry={handleSelectIndustry}
            onToggleModule={handleToggleModule}
            onChangeBlueprint={updateBlueprintLocal}
            onUploadLogo={handleUploadLogo}
            onEnsureSiteCreated={ensureSiteCreated}
            onSkipToAgent={handleSkipToAgent}
            onGenerateBlueprint={handleSaveAndGenerateBlueprint}
            onClose={closeSetupWizard}
            initialStep={setupInitialStep}
          />
        ) : !ws.currentSite ? (
          <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md rounded-3xl border border-zinc-200/80 bg-white p-10 shadow-sm">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-sm">
                <Layers className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900">开始构建你的下一代站点</h1>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                统一向导完成定位与蓝图配置，也可在类型步骤直接进入 Agent。站点目录：{' '}
                <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-700">
                  {ws.bootstrap?.sitesRoot || '{workRoot}/sites'}
                </code>
              </p>
              <button
                type="button"
                onClick={openCreateWizard}
                className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                <FolderPlus className="h-4 w-4" />
                <span>新建站点项目</span>
              </button>
            </div>
          </main>
        ) : (
          <StudioSplitWorkspace
            site={ws.currentSite}
            sessions={stream.sessions}
            activeSessionId={stream.activeSessionId}
            messages={stream.messages}
            live={stream.live}
            previewOpen={previewOpen}
            promptValue={promptValue}
            pickedElement={pickedElement}
            attachments={attachments}
            uploadingAttachment={uploadingAttachment}
            previewBusy={ws.busyAction === 'preview'}
            restoringCheckpoint={ws.busyAction === 'restore'}
            deletingSessionId={stream.deletingSessionId}
            fileChangeTick={fileChangeTick}
            onSelectSession={handleSelectHistorySession}
            onStartNewChat={() => stream.startNewChat()}
            onDeleteSession={(id) => {
              void stream.deleteSession(id).then(() => {
                ws.setNotice({ kind: 'info', text: '已删除该对话并同步清理底层 Agent 会话记录。' });
              });
            }}
            onPromptChange={setPromptValue}
            onSubmitPrompt={(val) => void handleSendChatPrompt(val)}
            onCancelBuild={() => void stream.stopBuild()}
            onRestoreCheckpoint={(hash) => void handleRestoreCheckpoint(hash)}
            onClearPickedElement={() => setPickedElement(null)}
            onElementPicked={(info) => {
              setPickedElement(info);
              ws.setNotice({
                kind: 'info',
                text: `已定位元素 <${info.tag}>，请输入你想要调整的样式或文案。`,
              });
            }}
            onUploadAttachment={handleUploadAttachment}
            onRemoveAttachment={(rel) =>
              setAttachments((prev) => prev.filter((a) => a.relPath !== rel))
            }
            onStartPreview={() => void ws.startPreview(ws.currentSite!.siteKey, false)}
            onStopPreview={() => void ws.stopPreview(ws.currentSite!.siteKey)}
            onClosePreviewPane={() => setPreviewOpen(false)}
            onOpenExternal={(u) => void ws.openExternalUrl(u)}
            onRetryInstall={() => void ws.retryInstall(ws.currentSite!.siteKey)}
            onActivePathChange={setActivePreviewPath}
          />
        )}

        <BlueprintConfirmModal
          open={Boolean(confirmModalResult)}
          result={confirmModalResult}
          agents={ws.bootstrap?.agents || []}
          selectedAgentId={ws.selectedAgentId}
          onSelectAgent={handleSelectAgentEngine}
          onClose={() => setConfirmModalResult(null)}
          onConfirmAndStartBuild={handleConfirmBlueprintAndBuild}
        />

        <PublishDrawer
          open={publishOpen}
          site={ws.currentSite}
          context={ws.bootstrap?.context}
          busyAction={ws.busyAction}
          onClose={() => setPublishOpen(false)}
          onRunAudit={ws.runAudit}
          onTriggerCmsSetupByAgent={handleTriggerCmsSetupByAgent}
          onInjectSeed={async (k) => {
            await ws.injectSeed(k, false);
          }}
          onPublishSite={async (k, domain, proj, syncObj) => {
            await ws.publishSite(k, domain, proj, syncObj);
          }}
          onSyncToObject={async (k, origin) => {
            await ws.syncToObjectProject(k, origin);
          }}
        />
      </div>
    </ConfigProvider>
  );
}
