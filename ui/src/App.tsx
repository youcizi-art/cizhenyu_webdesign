import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { FolderPlus, Layers, X } from 'lucide-react';
import { B2bModuleSelectorCard } from './components/blueprint/B2bModuleSelectorCard';
import { SiteBasicSettingsCard } from './components/blueprint/SiteBasicSettingsCard';
import { TemplateGalleryCard } from './components/blueprint/TemplateGalleryCard';
import { FloatingPromptBar } from './components/composer/FloatingPromptBar';
import { PublishDrawer } from './components/studio/PublishDrawer';
import { StudioSplitWorkspace } from './components/studio/StudioSplitWorkspace';
import { CreateSiteModal } from './components/topbar/CreateSiteModal';
import { SitesTopBar, type WorkspaceViewMode } from './components/topbar/SitesTopBar';
import { useSiteAgentStream } from './hooks/useSiteAgentStream';
import { useSitesWorkspace } from './hooks/useSitesWorkspace';
import type { B2bIndustryPreset, SiteBlueprint, UploadedAttachment } from './types/studio';
import './styles/globals.css';

/**
 * WebDesign Studio 主应用：
 * - 顶部：sites/ 站点项目切换、新建站点弹窗、视图模式（建站蓝图 / 构建与预览）、无头 Agent 选择与交付上线；
 * - 蓝图态：站点基本信息（仅主题必填）+ B2B 全量 19 集合行业预设勾选 + 视觉参考模板卡片 + 底部悬浮输入舱；
 * - 构建态：Manus.im 风格左栏实时思维链与工具调用流 + 右栏 Astro 实时预览画布。
 */
export function App() {
  const ws = useSitesWorkspace();
  const [createOpen, setCreateOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('blueprint');
  const [promptValue, setPromptValue] = useState('');
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [fileChangeTick, setFileChangeTick] = useState(0);
  const [activePreviewPath, setActivePreviewPath] = useState('');

  const handleFileChanged = useCallback(() => {
    setFileChangeTick((t) => t + 1);
  }, []);

  const handleTurnSettled = useCallback(() => {
    void ws.loadBootstrap(true);
    setFileChangeTick((t) => t + 1);
  }, [ws.loadBootstrap]);

  const stream = useSiteAgentStream(ws.selectedSiteKey, handleFileChanged, handleTurnSettled);

  // 切换站点时智能决定默认视图：已构建/存量带历史站点直接进双栏预览态，新建站点进蓝图配置态
  useEffect(() => {
    if (!ws.currentSite) return;
    setAttachments([]);
    setPromptValue('');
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
      if (!blueprint || !catalog) return;
      const target = catalog.modules.find((m) => m.id === moduleId);
      if (!target || target.locked) return;
      const cur = new Set(blueprint.selectedModules);
      if (cur.has(moduleId)) {
        cur.delete(moduleId);
        // 同步取消依赖它的模块
        for (const m of catalog.modules) {
          if (m.requires?.includes(moduleId)) cur.delete(m.id);
        }
      } else {
        cur.add(moduleId);
        for (const req of target.requires || []) cur.add(req);
        for (const pair of target.pairedWith || []) cur.add(pair);
      }
      updateBlueprintLocal({ selectedModules: [...cur] });
    },
    [blueprint, catalog, updateBlueprintLocal],
  );

  const handleResetIndustryModules = useCallback(() => {
    if (!blueprint || !catalog) return;
    const ind = catalog.industries.find((i) => i.id === blueprint.industryId);
    if (!ind) return;
    updateBlueprintLocal({ selectedModules: ind.defaultModules });
  }, [blueprint, catalog, updateBlueprintLocal]);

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

  const handleStartBuildOrIterate = useCallback(
    async (rawInput: string) => {
      if (!ws.currentSite || !blueprint) return;
      const trimmed = rawInput.trim();
      const isInitial = viewMode === 'blueprint' || !blueprint.hasBuiltOnce;
      const effectiveTopic = blueprint.topic.trim() || trimmed;

      if (isInitial && !effectiveTopic) {
        ws.setNotice({
          kind: 'error',
          text: '请先填写「站点主题」或在底部输入框描述你要构建的 B2B 网站主题。',
        });
        return;
      }

      const nextBlueprint: SiteBlueprint = {
        ...blueprint,
        topic: effectiveTopic,
      };
      stream.setBlueprint(nextBlueprint);

      try {
        await stream.startBuild({
          prompt: trimmed || effectiveTopic,
          agentId: ws.selectedAgentId,
          blueprint: isInitial ? nextBlueprint : undefined,
          isInitialBuild: isInitial,
          activePreviewPath,
          attachments,
        });
        setPromptValue('');
        setAttachments([]);
        setViewMode('studio');
      } catch (err) {
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      }
    },
    [ws, blueprint, viewMode, stream, activePreviewPath, attachments],
  );

  const handleTriggerCmsSetupByAgent = useCallback(() => {
    if (!ws.currentSite) return;
    setViewMode('studio');
    void handleStartBuildOrIterate(
      `请严格按照 cms-crm-deploy-workflow 规范：先校验 collections.contract.ts，调用 cmsmcp 为站点 ${ws.currentSite.siteKey} 幂等创建导航分组与全部集合，然后调用 deploy_inject_seed（confirm: true）将 seed/ 多语种数据与媒体灌入 CMS，并将 dataSource 切换为 "cms"。`,
    );
  }, [ws.currentSite, handleStartBuildOrIterate]);

  const currentIndustry = useMemo(
    () => catalog?.industries.find((i) => i.id === blueprint?.industryId) || catalog?.industries[0],
    [catalog, blueprint?.industryId],
  );

  const currentTemplate = useMemo(
    () => catalog?.templates.find((t) => t.id === blueprint?.templateId) || null,
    [catalog, blueprint?.templateId],
  );

  const floatingSummaryBadges = useMemo(() => {
    if (!blueprint) return [];
    const list: Array<{ label: string; highlight?: boolean }> = [];
    if (currentIndustry) list.push({ label: currentIndustry.name });
    list.push({ label: `已选 ${blueprint.selectedModules.length} 个模块`, highlight: true });
    if (currentTemplate) list.push({ label: `参考：${currentTemplate.name}` });
    return list;
  }, [blueprint, currentIndustry, currentTemplate]);

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#2563eb',
          borderRadius: 10,
        },
      }}
    >
      <div className="flex h-screen flex-col overflow-hidden bg-[#fafafa] text-zinc-900">
        <SitesTopBar
          sites={ws.bootstrap?.sites || []}
          currentSite={ws.currentSite}
          agents={ws.bootstrap?.agents || []}
          selectedAgentId={ws.selectedAgentId}
          viewMode={viewMode}
          busyAction={ws.busyAction}
          isBuilding={stream.live.running}
          onSelectSite={(k) => ws.setSelectedSiteKey(k)}
          onOpenCreateModal={() => setCreateOpen(true)}
          onChangeViewMode={setViewMode}
          onSelectAgent={ws.setSelectedAgentId}
          onOpenPublishDrawer={() => setPublishOpen(true)}
          onOpenFolder={(k) => void ws.openFolder(k)}
          onOpenNativeAgent={(k) => void ws.openNativeAgentUi(k)}
          onRetryInstall={(k) => void ws.retryInstall(k)}
          onDeleteSite={(k) => void ws.deleteSite(k)}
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
            <button
              type="button"
              onClick={() => ws.setNotice(null)}
              className="rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 主工作区 */}
        {!ws.currentSite ? (
          <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="max-w-md rounded-3xl border border-zinc-200/80 bg-white p-10 shadow-sm">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-sm">
                <Layers className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-zinc-900">
                开始构建你的 B2B 独立站
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                在 <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-700">{ws.bootstrap?.sitesRoot || '{workRoot}/sites'}</code> 中创建一个站点项目，选择行业模块与视觉模板，即可由内置无头 Agent 实时为你完成构建与预览。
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
            <div className="mx-auto max-w-5xl space-y-6 px-4 pb-44 pt-7 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-zinc-900">
                    配置「{ws.currentSite.displayName}」建站蓝图
                  </h1>
                  <p className="mt-1 text-xs text-zinc-500">
                    内核已预置 Astro v7 + SEO/GEO + 48h 边缘缓存。选好行业栏目与参考模板后，在底部输入需求即可一键启动无头 Agent 构建。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void ws
                      .saveBlueprint(ws.currentSite!.siteKey, blueprint)
                      .then(() => ws.setNotice({ kind: 'success', text: '站点蓝图与 CMS 集合契约已保存生效' }))
                      .catch((e) =>
                        ws.setNotice({ kind: 'error', text: e instanceof Error ? e.message : String(e) }),
                      );
                  }}
                  className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs transition hover:bg-zinc-50"
                >
                  仅保存配置与契约
                </button>
              </div>

              <SiteBasicSettingsCard
                blueprint={blueprint}
                industries={catalog.industries}
                palettes={catalog.palettes}
                localeOptions={catalog.locales}
                crmLoggedIn={Boolean(ws.bootstrap?.context?.crm?.loggedIn)}
                uploadingLogo={uploadingLogo}
                onChangeBlueprint={updateBlueprintLocal}
                onSelectIndustry={handleSelectIndustry}
                onUploadLogo={handleUploadLogo}
              />

              <B2bModuleSelectorCard
                groups={catalog.moduleGroups}
                modules={catalog.modules}
                selectedModules={blueprint.selectedModules}
                industryName={currentIndustry?.name || 'B2B 行业'}
                onToggleModule={handleToggleModule}
                onResetToIndustry={handleResetIndustryModules}
              />

              <TemplateGalleryCard
                templates={catalog.templates}
                selectedTemplateId={blueprint.templateId}
                currentIndustryId={blueprint.industryId}
                onSelectTemplate={(id) => updateBlueprintLocal({ templateId: id })}
              />
            </div>

            <FloatingPromptBar
              mode="floating"
              value={promptValue}
              placeholder="补充你的建站想法（例如：首屏展示核心产能指标，产品详情页突出规格对比表），按 Enter 立即开始构建…"
              isBuilding={stream.live.running}
              summaryBadges={floatingSummaryBadges}
              attachments={attachments}
              uploadingAttachment={uploadingAttachment}
              onChange={setPromptValue}
              onSubmit={(val) => void handleStartBuildOrIterate(val)}
              onCancel={() => void stream.stopBuild()}
              onUploadAttachment={handleUploadAttachment}
              onRemoveAttachment={(rel) =>
                setAttachments((prev) => prev.filter((a) => a.relPath !== rel))
              }
            />
          </main>
        ) : (
          <StudioSplitWorkspace
            site={ws.currentSite}
            messages={stream.messages}
            live={stream.live}
            promptValue={promptValue}
            attachments={attachments}
            uploadingAttachment={uploadingAttachment}
            previewBusy={ws.busyAction === 'preview'}
            fileChangeTick={fileChangeTick}
            onPromptChange={setPromptValue}
            onSubmitPrompt={(val) => void handleStartBuildOrIterate(val)}
            onCancelBuild={() => void stream.stopBuild()}
            onUploadAttachment={handleUploadAttachment}
            onRemoveAttachment={(rel) =>
              setAttachments((prev) => prev.filter((a) => a.relPath !== rel))
            }
            onStartPreview={() => void ws.startPreview(ws.currentSite!.siteKey, false)}
            onStopPreview={() => void ws.stopPreview(ws.currentSite!.siteKey)}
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
          onPublishSite={async (k, domain, proj) => {
            await ws.publishSite(k, domain, proj);
          }}
        />
      </div>
    </ConfigProvider>
  );
}
