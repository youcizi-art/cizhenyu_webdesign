import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { BlueprintConfirmModal } from './components/blueprint/BlueprintConfirmModal';
import { StudioSplitWorkspace } from './components/studio/StudioSplitWorkspace';
import { SitesTopBar, type WorkspaceViewMode } from './components/topbar/SitesTopBar';
import { SitePublishWizard } from './components/wizard/SitePublishWizard';
import { SiteSetupWizard } from './components/wizard/SiteSetupWizard';
import { DeletingSiteOverlay } from './components/workspace/DeletingSiteOverlay';
import { EmptySitesState } from './components/workspace/EmptySitesState';
import { WorkspaceNotice } from './components/workspace/WorkspaceNotice';
import { useSiteAgentStream } from './hooks/useSiteAgentStream';
import { useSiteSetupFlow } from './hooks/useSiteSetupFlow';
import { useSitesWorkspace } from './hooks/useSitesWorkspace';
import { useStudioComposer } from './hooks/useStudioComposer';
import './styles/globals.css';

/**
 * 磁帧鱼 WebDesign Studio 组合根：
 * 工作区 / Agent 流 / 建站向导 / 工作台编排 由 hooks 分层；本文件只接线与布局。
 */
export function App() {
  const ws = useSitesWorkspace();
  const [publishOpen, setPublishOpen] = useState(false);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('studio');
  const [previewOpen, setPreviewOpen] = useState(true);
  const [fileChangeTick, setFileChangeTick] = useState(0);
  /** Deploy 深链：选站后需立刻打开发布向导，避免被 siteKey 切换 effect 关掉 */
  const pendingPublishOpen = useRef(false);
  const deepLinkApplied = useRef(false);

  const bumpFileChange = useCallback(() => {
    setFileChangeTick((t) => t + 1);
  }, []);

  const handleTurnSettled = useCallback(() => {
    void ws.loadBootstrap(true);
    bumpFileChange();
  }, [ws.loadBootstrap, bumpFileChange]);

  const stream = useSiteAgentStream(ws.selectedSiteKey, bumpFileChange, handleTurnSettled);

  const setup = useSiteSetupFlow({ ws, stream, setViewMode });
  const studio = useStudioComposer({
    ws,
    stream,
    setViewMode,
    clearSetupMode: setup.clearSetupMode,
    setPreviewOpen,
    bumpFileChange,
  });

  useEffect(() => {
    if (window.parent === window) return;
    const siteName = ws.currentSite?.siteKey || '未选择站点';
    const phase = setup.setupMode ? `向导(${setup.setupMode})` : viewMode;
    window.parent.postMessage(
      { type: 'cizhenyu:context', summary: `WebDesign 站点：${siteName} · ${phase}` },
      '*',
    );
  }, [ws.currentSite?.siteKey, viewMode, setup.setupMode]);

  useEffect(() => {
    const onMsg = (evt: MessageEvent) => {
      if (evt.data?.type === 'cizhenyu:refresh') {
        void ws.loadBootstrap(true);
        bumpFileChange();
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [ws.loadBootstrap, bumpFileChange]);

  // 站点切换时清空工作台编排态（向导态由 useSiteSetupFlow 处理）
  useEffect(() => {
    if (pendingPublishOpen.current) {
      pendingPublishOpen.current = false;
      setPublishOpen(true);
    } else {
      setPublishOpen(false);
    }
    studio.resetComposerForSiteChange();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: siteKey gate
  }, [ws.currentSite?.siteKey]);

  // Deploy 交接深链：?siteKey=&view=publish
  useEffect(() => {
    if (deepLinkApplied.current || !ws.bootstrap) return;
    const params = new URLSearchParams(window.location.search);
    const siteKey = (params.get('siteKey') || '').trim();
    const view = (params.get('view') || '').trim();
    if (!siteKey) {
      deepLinkApplied.current = true;
      return;
    }
    const exists = (ws.bootstrap.sites || []).some((s) => s.siteKey === siteKey);
    if (!exists) return;
    deepLinkApplied.current = true;
    setup.clearSetupMode();
    if (view === 'publish') {
      if (ws.selectedSiteKey === siteKey) {
        setPublishOpen(true);
      } else {
        pendingPublishOpen.current = true;
        ws.setSelectedSiteKey(siteKey);
      }
    } else if (ws.selectedSiteKey !== siteKey) {
      ws.setSelectedSiteKey(siteKey);
    }
  }, [ws.bootstrap, ws.selectedSiteKey, ws.setSelectedSiteKey, setup.clearSetupMode]);

  // 打开交付向导时强制刷新 CMS/CRM/CF；zones 偶发为空时再拉一次
  useEffect(() => {
    if (!publishOpen) return;
    let cancelled = false;
    void (async () => {
      const first = await ws.refreshContext();
      if (cancelled) return;
      const zones = first?.cf?.zones;
      if (first?.cf?.authorized && (!Array.isArray(zones) || zones.length === 0)) {
        await new Promise((r) => setTimeout(r, 500));
        if (!cancelled) await ws.refreshContext();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [publishOpen, ws.refreshContext]);

  const deletingSiteKey = ws.busyAction?.startsWith('delete:')
    ? ws.busyAction.slice('delete:'.length)
    : null;

  // 历史会话按当前 Agent 隔离：侧栏只展示本引擎对话，避免误点串话
  const agentScopedSessions = useMemo(
    () =>
      (stream.sessions || []).filter(
        (s) => !s.agentId || s.agentId === ws.selectedAgentId,
      ),
    [stream.sessions, ws.selectedAgentId],
  );

  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#18181b', borderRadius: 12 } }}>
      <div className="relative flex h-screen flex-col overflow-hidden bg-[#f3f1ec] text-zinc-900">
        {deletingSiteKey && <DeletingSiteOverlay siteKey={deletingSiteKey} />}

        <SitesTopBar
          sites={ws.bootstrap?.sites || []}
          currentSite={ws.currentSite}
          agents={ws.bootstrap?.agents || []}
          selectedAgentId={ws.selectedAgentId}
          viewMode={setup.showWizard ? 'blueprint' : 'studio'}
          previewOpen={previewOpen}
          busyAction={ws.busyAction}
          cmsLoggedIn={Boolean(ws.bootstrap?.context?.cms?.loggedIn)}
          onSelectSite={(k) => {
            setup.clearSetupMode();
            ws.setSelectedSiteKey(k);
          }}
          onOpenCreateModal={setup.openCreateWizard}
          onTogglePreviewPane={() => setPreviewOpen((v) => !v)}
          onReopenBlueprint={setup.openConfigureWizard}
          onSelectAgent={studio.handleSelectAgentEngine}
          onOpenPublishDrawer={() => setPublishOpen(true)}
          onOpenFolder={(k) => void ws.openFolder(k)}
          onOpenNativeAgent={(k) =>
            void ws.openNativeAgentUi(k, { sessionId: stream.activeSessionId }).then(() => {
              // 从原生窗口返回后刷新，同步原生侧新增/续写的对话
              void stream.refreshWorkspace(stream.activeSessionId || undefined, {
                silent: true,
              });
            })
          }
          onRetryInstall={(k) => void ws.retryInstall(k)}
          onDeleteSite={(k) => ws.deleteSite(k)}
          onSetContentMode={(k, mode) => {
            if (mode === 'live' && !ws.bootstrap?.context?.cms?.loggedIn) {
              ws.setNotice({
                kind: 'error',
                text: '直连线上前请先在工作台顶栏登录 CMS',
              });
              void ws.refreshContext();
              return;
            }
            void ws.setContentMode(k, mode);
          }}
        />

        {ws.notice && (
          <WorkspaceNotice notice={ws.notice} onDismiss={() => ws.setNotice(null)} />
        )}

        {setup.showWizard ? (
          <SiteSetupWizard
            mode={setup.setupMode!}
            site={setup.wizardSite}
            draft={setup.setupDraft}
            onChangeDraft={setup.updateDraft}
            blueprint={setup.wizardBlueprint}
            catalog={setup.catalog!}
            availableModules={setup.availableModules}
            currentSiteType={setup.currentSiteType || null}
            currentIndustry={setup.currentIndustry}
            objectProjects={ws.bootstrap?.objectProjects || []}
            existingSiteKeys={(ws.bootstrap?.sites || []).map((s) => s.siteKey)}
            crmLoggedIn={Boolean(ws.bootstrap?.context?.crm?.loggedIn)}
            uploadingLogo={setup.uploadingLogo}
            uploadingMaterial={setup.uploadingMaterial}
            creating={ws.busyAction === 'create'}
            generating={ws.busyAction === 'generate-blueprint'}
            ensuringSite={setup.ensuringSite}
            onSelectSiteType={setup.handleSelectSiteType}
            onSelectIndustry={setup.handleSelectIndustry}
            onToggleModule={setup.handleToggleModule}
            onChangeBlueprint={setup.updateBlueprintLocal}
            onUploadLogo={setup.handleUploadLogo}
            onClearLogo={setup.handleClearLogo}
            onUploadMaterial={setup.handleUploadMaterial}
            onRemoveMaterial={setup.handleRemoveMaterial}
            onEnsureSiteCreated={setup.ensureSiteCreated}
            onEnsureProvisionalBlueprint={setup.ensureProvisionalBlueprint}
            onGenerateBlueprint={setup.handleSaveAndGenerateBlueprint}
            onClose={setup.closeSetupWizard}
            initialStep={setup.setupInitialStep}
          />
        ) : publishOpen && ws.currentSite ? (
          <SitePublishWizard
            site={ws.currentSite}
            context={ws.bootstrap?.context}
            busyAction={ws.busyAction}
            onClose={() => setPublishOpen(false)}
            onRefreshContext={ws.refreshContext}
            onRunAudit={ws.runAudit}
            onTriggerCmsSetupByAgent={() => {
              setPublishOpen(false);
              studio.handleTriggerCmsSetupByAgent();
            }}
            onTriggerPublishByAgent={(brief) => {
              setPublishOpen(false);
              studio.handleTriggerPublishByAgent(brief);
            }}
            onInjectSeed={(k, opts) => ws.injectSeed(k, false, opts)}
            onBootstrapCms={(k, opts) => ws.bootstrapCms(k, opts)}
            onLoadHandoff={ws.loadDeployHandoff}
            onPublishSite={async (k, domain, proj, syncObj, extra) => {
              const res = await ws.publishSite(k, domain, proj, syncObj, extra);
              if (res) setPublishOpen(false);
            }}
            onSyncToObject={async (k, origin) => {
              const res = await ws.syncToObjectProject(k, origin);
              if (res) setPublishOpen(false);
            }}
            onOpenHostedDomains={() => ws.openHostedDomains()}
            onToggleCrmWidget={async (enabled) => {
              const res = await ws.patchSiteBlueprint(
                ws.currentSite!.siteKey,
                { enableCrmWidget: enabled },
                {
                  noticeText: enabled
                    ? '已启用 CRM 挂件（已尝试绑定预览站点；刷新预览后应可见）'
                    : '已关闭 CRM 挂件（蓝图 / 预览部件 / 部署同源）',
                },
              );
              if (res?.blueprint) stream.setBlueprint(res.blueprint);
              if (!res) throw new Error('同步 CRM 开关失败');
              // 开启后刷新预览 iframe，使页面重新加载挂件脚本 / siteId
              if (enabled) bumpFileChange();
            }}
            onToggleMemberAuthWidget={async (enabled) => {
              const res = await ws.patchSiteBlueprint(
                ws.currentSite!.siteKey,
                { enableMemberAuthWidget: enabled },
                {
                  noticeText: enabled
                    ? '已启用会员登录态挂件（请确认顶栏已登录 CMS；刷新预览后应可见）'
                    : '已关闭会员登录态挂件',
                },
              );
              if (res?.blueprint) stream.setBlueprint(res.blueprint);
              if (!res) throw new Error('同步会员登录态开关失败');
              if (enabled) bumpFileChange();
            }}
          />
        ) : !ws.currentSite ? (
          <EmptySitesState
            sitesRoot={ws.bootstrap?.sitesRoot}
            hasExistingSites={(ws.bootstrap?.sites || []).length > 0}
            onCreate={setup.openCreateWizard}
          />
        ) : (
          <StudioSplitWorkspace
            site={ws.currentSite}
            blueprint={stream.blueprint}
            widgetsBusy={ws.busyAction === 'widgets'}
            sessions={agentScopedSessions}
            activeSessionId={stream.activeSessionId}
            messages={stream.messages}
            live={stream.live}
            previewOpen={previewOpen}
            promptValue={studio.promptValue}
            pickedElement={studio.pickedElement}
            attachments={studio.attachments}
            uploadingAttachment={studio.uploadingAttachment}
            queuedMessages={studio.queuedMessages}
            previewBusy={ws.busyAction === 'preview'}
            restoringCheckpoint={ws.busyAction === 'restore'}
            deletingSessionId={stream.deletingSessionId}
            loadingWorkspace={stream.loadingWorkspace}
            loadingSession={stream.loadingSession}
            fileChangeTick={fileChangeTick}
            pendingBuildPrompt={studio.pendingBuildPrompt}
            onSelectSession={studio.handleSelectHistorySession}
            onStartNewChat={() => stream.startNewChat()}
            onDeleteSession={studio.handleDeleteSession}
            onRenameSession={studio.handleRenameSession}
            onPromptChange={studio.setPromptValue}
            onSubmitPrompt={(val) => void studio.handleSendChatPrompt(val)}
            pipelineMode={studio.pipelineMode}
            onPipelineModeChange={studio.setPipelineMode}
            modelOptions={studio.modelOptions}
            modelSelection={studio.modelSelection}
            onModelSelectionChange={studio.setModelSelection}
            onSteerNow={(val) => void studio.handleSteerNow(val)}
            onRemoveQueued={studio.handleRemoveQueued}
            onCancelBuild={() => void stream.stopBuild()}
            onRestoreCheckpoint={(hash) => void studio.handleRestoreCheckpoint(hash)}
            onInspectCheckpointDiff={studio.handleInspectCheckpointDiff}
            onCompactSession={studio.handleCompactSession}
            onSessionCommand={studio.handleSessionCommand}
            sessionCommandsBusy={studio.sessionCommandsBusy}
            onForkFromMessage={studio.handleForkFromMessage}
            onClearPickedElement={() => studio.setPickedElement(null)}
            onElementPicked={studio.handleElementPicked}
            onUploadAttachment={studio.handleUploadAttachment}
            onRemoveAttachment={(rel) =>
              studio.setAttachments((prev) => prev.filter((a) => a.relPath !== rel))
            }
            onSearchWorkspaceFiles={studio.handleSearchWorkspaceFiles}
            onStartPreview={() => void ws.startPreview(ws.currentSite!.siteKey, false)}
            onStopPreview={() => void ws.stopPreview(ws.currentSite!.siteKey)}
            onClosePreviewPane={() => setPreviewOpen(false)}
            onOpenExternal={(u) => void ws.openExternalUrl(u)}
            onRetryInstall={() => void ws.retryInstall(ws.currentSite!.siteKey)}
            onCancelInstall={() => void ws.cancelInstall(ws.currentSite!.siteKey)}
            onFetchInstallLog={async () => {
              const res = await ws.fetchInstallLog(ws.currentSite!.siteKey);
              return { log: res.log || '', error: res.error, state: res.state };
            }}
            onAskAgentFixInstall={(text) => void studio.handleAskAgentFixInstall(text)}
            onActivePathChange={studio.setActivePreviewPath}
            onPatchWidgets={async (patch) => {
              const res = await ws.patchSiteBlueprint(ws.currentSite!.siteKey, patch);
              if (res?.blueprint) stream.setBlueprint(res.blueprint);
              bumpFileChange();
            }}
          />
        )}

        <BlueprintConfirmModal
          open={Boolean(setup.confirmModalResult)}
          result={setup.confirmModalResult}
          agents={ws.bootstrap?.agents || []}
          selectedAgentId={ws.selectedAgentId}
          onSelectAgent={studio.handleSelectAgentEngine}
          onClose={() => setup.setConfirmModalResult(null)}
          onConfirmAndStartBuild={(prompt) => {
            setup.setConfirmModalResult(null);
            studio.handleConfirmBlueprintAndBuild(prompt);
          }}
        />
      </div>
    </ConfigProvider>
  );
}
