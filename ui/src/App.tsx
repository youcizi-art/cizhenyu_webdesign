import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfigProvider, Select } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { ArrowRight, Bot, FolderPlus, Layers, Loader2, Sparkles, X } from 'lucide-react';
import { BlueprintConfirmModal } from './components/blueprint/BlueprintConfirmModal';
import { ModuleSelectorCard } from './components/blueprint/ModuleSelectorCard';
import { SiteBasicSettingsCard } from './components/blueprint/SiteBasicSettingsCard';
import { SiteTypeSelectorCard } from './components/blueprint/SiteTypeSelectorCard';
import { TemplateGalleryCard } from './components/blueprint/TemplateGalleryCard';
import { PublishDrawer } from './components/studio/PublishDrawer';
import { StudioSplitWorkspace } from './components/studio/StudioSplitWorkspace';
import { CreateSiteModal } from './components/topbar/CreateSiteModal';
import { ModelSettingsModal } from './components/topbar/ModelSettingsModal';
import { SitesTopBar, type WorkspaceViewMode } from './components/topbar/SitesTopBar';
import { useAgentModels } from './hooks/useAgentModels';
import { useSiteAgentStream } from './hooks/useSiteAgentStream';
import { useSitesWorkspace } from './hooks/useSitesWorkspace';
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
 * WebDesign Studio v2 主应用：
 * - 单向初始化流转：新站点默认进入建站蓝图（8 大站点类型 + 12+1 B2B 行业 + 多参考站）→ 保存同步生成 Skill & 提示词 → 弹窗确认自动填入对话框；
 * - 首次构建后永久以「三栏式构建与预览工作台」为首页（左：多会话记录新建/切换/删除；中：对话思维链 + Checkpoint 回退；右：可开关且支持点选元素的实时预览窗）。
 */
export function App() {
  const ws = useSitesWorkspace();
  const [createOpen, setCreateOpen] = useState(false);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('blueprint');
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
  const agentModels = useAgentModels(ws.selectedAgentId, ws.setNotice);

  // 切换站点时的单向首页路由：已执行过首次构建的站点永久直达三栏工作台；新站点进蓝图初始化；无站点时重置弹窗状态
  useEffect(() => {
    if (!ws.currentSite) {
      setPublishOpen(false);
      setConfirmModalResult(null);
      setAttachments([]);
      setPickedElement(null);
      setPromptValue('');
      return;
    }
    setAttachments([]);
    setPickedElement(null);
    setPromptValue('');
    setConfirmModalResult(null);
    if (ws.currentSite.hasBuiltOnce || stream.live.running) {
      setViewMode('studio');
    } else {
      setViewMode('blueprint');
    }
  }, [ws.currentSite?.siteKey]);

  const catalog = ws.bootstrap?.catalog;
  const blueprint = stream.blueprint;

  const updateBlueprintLocal = useCallback(
    (patch: Partial<SiteBlueprint>) => {
      stream.setBlueprint((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [stream.setBlueprint],
  );

  const currentSiteType = useMemo(
    () => catalog?.siteTypes.find((t) => t.id === blueprint?.siteType) || catalog?.siteTypes[0],
    [catalog, blueprint?.siteType],
  );

  const currentIndustry = useMemo(
    () => catalog?.industries.find((i) => i.id === blueprint?.industryId) || catalog?.industries[0],
    [catalog, blueprint?.industryId],
  );

  const availableModules = useMemo(() => {
    if (!catalog || !blueprint) return [];
    return catalog.modules.filter(
      (m) =>
        m.siteTypes.includes('all') ||
        m.siteTypes.includes(blueprint.siteType) ||
        blueprint.siteType === 'custom',
    );
  }, [catalog, blueprint]);

  const handleSelectSiteType = useCallback(
    (spec: SiteTypeSpec) => {
      const nextModules =
        spec.id === 'b2b' && currentIndustry ? currentIndustry.defaultModules : spec.defaultModules;
      updateBlueprintLocal({
        siteType: spec.id,
        selectedModules: nextModules,
        templateId: spec.recommendedTemplate,
      });
    },
    [currentIndustry, updateBlueprintLocal],
  );

  const handleSelectIndustry = useCallback(
    (ind: B2bIndustryPreset) => {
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
    [updateBlueprintLocal],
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

  /** 保存蓝图并同步生成 SKILL.md + 首轮提示词，弹出确认弹窗 */
  const handleSaveAndGenerateBlueprint = useCallback(async () => {
    if (!ws.currentSite || !blueprint) return;
    if (!blueprint.topic.trim()) {
      ws.setNotice({ kind: 'error', text: '请先填写「站点主题 / 核心业务描述」（唯一必填项）。' });
      return;
    }
    try {
      const res = await ws.generateBlueprint(ws.currentSite.siteKey, blueprint);
      stream.setBlueprint(res.blueprint);
      setConfirmModalResult(res);
    } catch (err) {
      ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  }, [ws, blueprint, stream]);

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
          modelProvider: agentModels.currentProvider || undefined,
          modelId: agentModels.currentModel || undefined,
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
    [ws, stream, agentModels.currentProvider, agentModels.currentModel, activePreviewPath, pickedElement, attachments],
  );

  /** 蓝图弹窗确认后：进入三栏工作台、自动新建聊天记录并立即自动执行首轮构建 */
  const handleConfirmBlueprintAndBuild = useCallback(
    (finalPrompt: string) => {
      setConfirmModalResult(null);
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
      if (res) {
        setFileChangeTick((t) => t + 1);
      }
    },
    [ws],
  );

  /** 切换顶栏 Agent 引擎：因 DSH RPC 与 OpenCode CLI 会话上下文不互通，若当前处于已有历史会话则自动切到唯一新对话态 */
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

  /** 点击左侧历史对话：自动对齐该对话所属的 Agent 引擎，确保上下文续聊不串线 */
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
    setViewMode('studio');
    void handleSendChatPrompt(
      `请严格按照 cms-crm-deploy-workflow 规范：先校验 collections.contract.ts，调用 cmsmcp 为站点 ${ws.currentSite.siteKey} 幂等创建导航分组、所需模型与全部集合（按站点类型配置公开/提交/会员策略），然后调用 deploy_inject_seed（confirm: true）将 seed/ 多语种数据与媒体灌入 CMS，并将 dataSource 切换为 "cms"。`,
    );
  }, [ws.currentSite, handleSendChatPrompt]);

  const deletingSiteKey = ws.busyAction?.startsWith('delete:')
    ? ws.busyAction.slice('delete:'.length)
    : null;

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
                正在停止关联进程、同步清理底层 Agent 会话并移除本地磁盘目录，请稍候，期间请勿进行其他操作。
              </p>
            </div>
          </div>
        )}
        <SitesTopBar
          sites={ws.bootstrap?.sites || []}
          currentSite={ws.currentSite}
          agents={ws.bootstrap?.agents || []}
          selectedAgentId={ws.selectedAgentId}
          currentModelLabel={agentModels.currentModel || undefined}
          viewMode={viewMode}
          previewOpen={previewOpen}
          busyAction={ws.busyAction}
          onSelectSite={(k) => ws.setSelectedSiteKey(k)}
          onOpenCreateModal={() => setCreateOpen(true)}
          onOpenModelModal={() => {
            setModelModalOpen(true);
            void agentModels.refreshModels();
          }}
          onTogglePreviewPane={() => setPreviewOpen((v) => !v)}
          onReopenBlueprint={() => setViewMode('blueprint')}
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

        {!ws.currentSite ? (
          <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md rounded-3xl border border-zinc-200/80 bg-white p-10 shadow-sm">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-sm">
                <Layers className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900">开始构建你的下一代站点</h1>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                支持 B2B 官网、资讯媒体、独立博客、轻论坛社区、问答知识库、联盟导购与单页落地页。先在{' '}
                <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-700">
                  {ws.bootstrap?.sitesRoot || '{workRoot}/sites'}
                </code>{' '}
                中创建一个站点项目即可开始。
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                <FolderPlus className="h-4 w-4" />
                <span>新建第一个 sites 站点</span>
              </button>
            </div>
          </main>
        ) : viewMode === 'blueprint' && blueprint && catalog ? (
          <main className="relative flex-1 overflow-y-auto">
            <div className="mx-auto max-w-5xl space-y-6 px-4 pb-36 pt-7 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                    初始化「{ws.currentSite.displayName}」建站蓝图
                  </h1>
                  <p className="mt-1 text-xs text-zinc-500">
                    只需填写【站点主题】即可点击底部按钮生成专属 Skill 与首轮提示词并进入构建工作台；首次构建后将直接以此工作台为首页。
                  </p>
                </div>
                {ws.currentSite.hasBuiltOnce && (
                  <button
                    type="button"
                    onClick={() => setViewMode('studio')}
                    className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                  >
                    返回构建与预览工作台
                  </button>
                )}
              </div>

              <SiteTypeSelectorCard
                siteTypes={catalog.siteTypes}
                selectedTypeId={blueprint.siteType}
                onSelectSiteType={handleSelectSiteType}
              />

              <SiteBasicSettingsCard
                blueprint={blueprint}
                showIndustrySelector={Boolean(currentSiteType?.supportsIndustryPresets)}
                industries={catalog.industries}
                palettes={catalog.palettes}
                localeOptions={catalog.locales}
                objectProjects={ws.bootstrap?.objectProjects || []}
                crmLoggedIn={Boolean(ws.bootstrap?.context?.crm?.loggedIn)}
                uploadingLogo={uploadingLogo}
                onChangeBlueprint={updateBlueprintLocal}
                onSelectIndustry={handleSelectIndustry}
                onUploadLogo={handleUploadLogo}
              />

              <ModuleSelectorCard
                siteTypeName={currentSiteType?.name || 'B2B 官网'}
                groups={catalog.moduleGroups}
                modules={availableModules}
                selectedModules={blueprint.selectedModules}
                presetLabel={
                  blueprint.siteType === 'b2b'
                    ? currentIndustry?.name || 'B2B 行业默认'
                    : currentSiteType?.name || '默认推荐'
                }
                onToggleModule={handleToggleModule}
                onSelectAll={() =>
                  updateBlueprintLocal({ selectedModules: availableModules.map((m) => m.id) })
                }
                onResetPreset={() => {
                  const def =
                    blueprint.siteType === 'b2b' && currentIndustry
                      ? currentIndustry.defaultModules
                      : currentSiteType?.defaultModules || [];
                  updateBlueprintLocal({ selectedModules: def });
                }}
              />

              <TemplateGalleryCard
                templates={catalog.templates}
                selectedTemplateId={blueprint.templateId}
                currentIndustryId={blueprint.industryId}
                onSelectTemplate={(id) => updateBlueprintLocal({ templateId: id })}
              />
            </div>

            {/* 蓝图底部悬浮保存与确认栏 */}
            <div className="fixed inset-x-0 bottom-5 z-40 mx-auto w-[calc(100%-2rem)] max-w-4xl">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white/92 px-4 py-3 shadow-xl shadow-zinc-900/10 ring-1 ring-black/5 backdrop-blur-xl">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-semibold text-blue-700 ring-1 ring-blue-200/80">
                    <Sparkles className="h-3 w-3" />
                    {currentSiteType?.name || 'B2B 官网'}
                  </span>
                  {blueprint.siteType === 'b2b' && currentIndustry && (
                    <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium text-zinc-700">
                      {blueprint.industryId === 'custom' && blueprint.customIndustryName
                        ? blueprint.customIndustryName
                        : currentIndustry.name}
                    </span>
                  )}
                  <span className="rounded-full bg-zinc-100 px-2.5 py-1 font-medium text-zinc-700">
                    已选 {blueprint.selectedModules.length} 个模块
                  </span>
                  {blueprint.referenceSites.length > 0 && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-medium text-indigo-700">
                      {blueprint.referenceSites.length} 个参考站
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] text-zinc-600">
                    <Bot className="h-3.5 w-3.5 text-blue-600" />
                    <Select
                      size="small"
                      variant="borderless"
                      value={ws.selectedAgentId}
                      onChange={handleSelectAgentEngine}
                      options={[
                        { value: 'dsh_agent', label: 'DSH Agent (RPC)' },
                        { value: 'opencode_agent', label: 'OpenCode (CLI)' },
                      ]}
                      className="w-[140px]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!blueprint.topic.trim() || ws.busyAction === 'generate-blueprint'}
                    onClick={() => void handleSaveAndGenerateBlueprint()}
                    className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {ws.busyAction === 'generate-blueprint' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-blue-400" />
                    )}
                    <span>保存蓝图并准备构建</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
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
            onOpenModelSettings={() => {
              setModelModalOpen(true);
              void agentModels.refreshModels();
            }}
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

        <CreateSiteModal
          open={createOpen}
          loading={ws.busyAction === 'create'}
          onClose={() => setCreateOpen(false)}
          onSubmit={async (siteKey, displayName) => {
            const created = await ws.createSite(siteKey, displayName);
            if (created) {
              setCreateOpen(false);
              setViewMode('blueprint');
            }
          }}
        />

        <ModelSettingsModal
          open={modelModalOpen}
          agentId={ws.selectedAgentId}
          catalog={agentModels.catalog}
          loading={agentModels.loading}
          errorText={agentModels.errorText}
          onClose={() => setModelModalOpen(false)}
          onRefresh={agentModels.refreshModels}
          onSelectModel={agentModels.selectModel}
          onSaveProvider={agentModels.saveProvider}
          onDeleteProvider={agentModels.deleteProvider}
          onFreeTokenAction={agentModels.runFreeToken}
        />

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
