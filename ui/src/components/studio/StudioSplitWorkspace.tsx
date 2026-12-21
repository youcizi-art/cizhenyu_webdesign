import { useMemo } from 'react';
import {
  AgentChatWorkspace,
  DEFAULT_SLASH_COMMANDS,
  createAgentMediaUrlResolver,
  type AgentCheckpointDiffResult,
  type AgentContextBadge,
  type AgentModelOption,
  type AgentModelSelection,
  type AgentQueuedMessage,
  type AgentSlashCommand,
  type AgentUploadedAttachment,
  type AgentWorkspaceFileItem,
} from '@cizhenyu/workbench-embeds/agent-chat';
import type {
  ChatMessage,
  ChatSessionSummary,
  PickedElementInfo,
  PipelineMode,
  SiteBlueprint,
  SiteProject,
} from '../../types/studio';
import type { LiveBuildState } from '../../hooks/useSiteAgentStream';
import { LivePreviewPane } from './LivePreviewPane';
import { PipelineModePicker } from './PipelineModePicker';

export interface StudioSplitWorkspaceProps {
  site: SiteProject;
  blueprint?: SiteBlueprint | null;
  widgetsBusy?: boolean;
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  messages: ChatMessage[];
  live: LiveBuildState;
  previewOpen: boolean;
  promptValue: string;
  pickedElement: PickedElementInfo | null;
  attachments: AgentUploadedAttachment[];
  uploadingAttachment: boolean;
  queuedMessages?: AgentQueuedMessage[];
  previewBusy: boolean;
  restoringCheckpoint: boolean;
  deletingSessionId: string | null;
  /** project switch — full studio overlay */
  loadingWorkspace?: boolean;
  /** conversation switch — chat pane only */
  loadingSession?: boolean;
  fileChangeTick: number;
  pendingBuildPrompt?: string | null;
  onSelectSession: (id: string) => void;
  onStartNewChat: () => void;
  onDeleteSession: (id: string) => void;
  onRenameSession?: (id: string, nextTitle: string) => Promise<void> | void;
  onPromptChange: (val: string) => void;
  onSubmitPrompt: (val: string) => void;
  pipelineMode?: PipelineMode;
  onPipelineModeChange?: (mode: PipelineMode) => void;
  modelOptions?: AgentModelOption[];
  modelSelection?: AgentModelSelection | null;
  onModelSelectionChange?: (next: AgentModelSelection) => void;
  onSteerNow?: (val: string) => void;
  onRemoveQueued?: (id: string) => void;
  onCancelBuild: () => void;
  onRestoreCheckpoint: (hash: string) => void;
  onInspectCheckpointDiff?: (hash: string) => Promise<AgentCheckpointDiffResult | null>;
  onCompactSession?: () => void;
  onForkFromMessage?: (content: string) => void;
  onClearPickedElement: () => void;
  onElementPicked: (info: PickedElementInfo) => void;
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (relPath: string) => void;
  onSearchWorkspaceFiles?: (query: string) => Promise<AgentWorkspaceFileItem[]>;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onClosePreviewPane: () => void;
  onOpenExternal: (url: string) => void;
  onRetryInstall: () => void;
  onCancelInstall?: () => void;
  onFetchInstallLog?: () => Promise<{ log: string; error?: string | null; state?: string | null }>;
  onAskAgentFixInstall?: (errorText: string) => void;
  onActivePathChange: (path: string) => void;
  onPatchWidgets?: (patch: Partial<SiteBlueprint>) => Promise<void> | void;
}

const QUICK_ITERATION_PROMPTS = [
  '【视觉精修 · Polish】统一全站 1px 细线边框、卡片对齐与间距节奏，消费 brand-tokens.css 的 OKLCH 与缓动变量（严禁丢失现有导航、表单与 loader 绑定）',
  '【强化首屏 · Bolder Hero】提升首屏视觉张力与 H1/正文尺寸对比，确保标题+一句副标+主 CTA 完整落入 1280×800 首屏，搭配 [data-wd-slot] 开源摄影或旗舰展台框',
  '【留白降噪 · Quieter】减少多余装饰卡片与文案密度，增大章节呼吸留白，强化出版级排版层次',
  '【全站体检 · Audit】按完整链路运行 npx astro check、webdesign_audit_ui_quality（确需时再 includeRender）与 SEO/GEO 审计并修复不达标项',
];

const WEBDESIGN_SLASH_COMMANDS: AgentSlashCommand[] = [
  ...DEFAULT_SLASH_COMMANDS,
  {
    command: '/polish',
    label: '视觉精修 (Polish)',
    description: '统一边框、间距、字体层级与 Emil 级微交互质感，保持内容与路由零丢失',
    promptTemplate:
      '执行视觉精修（Polish）：检查并统一全站 1px 细线边框、卡片内边距、字号层级与 --wd-ease-out 微交互过渡；确保严格消费 src/styles/brand-tokens.css 中的 OKLCH 变量，严禁删除或破坏任何现有导航链接、表单与 seed/loader 绑定。改完即停；仅在你判定需要时再跑静态 webdesign_audit_ui_quality（不要默认 includeRender）。',
  },
  {
    command: '/bolder',
    label: '强化首屏张力 (Bolder)',
    description: '拉开 H1/正文对比、强化首屏视觉焦点与深浅层次（1280×800 首屏完整可见）',
    promptTemplate:
      '执行首屏视觉强化（Bolder）：放大首屏核心标题与视觉记忆锚点（可使用 webdesign_search_open_photos 检索合规摄影并套用 [data-wd-slot]，或使用 WdSignatureFrame 规格展台），确保 H1 + 一句支撑文案 + 主 CTA 完整落入 1280×800 折叠线内，同时保留所有既有路由与 CMS loader 接线。',
  },
  {
    command: '/quieter',
    label: '呼吸留白与降噪 (Quieter)',
    description: '剔除冗余视觉噪音、卡片套卡片与过密文案，提升克制高级感',
    promptTemplate:
      '执行视觉降噪（Quieter）：合并或精简过密卡片与重复徽章，消除 card-in-card 与 eyebrow 陋习，增大章节留白呼吸感，保持现有页面结构与所有业务数据绑定完整无损。',
  },
  {
    command: '/audit',
    label: '全站渲染与 SEO/GEO 体检',
    description: '运行 astro check、真浏览器 UI 渲染门禁与 SEO/GEO 审计并自动修复',
    promptTemplate:
      '请按完整链路运行 npx astro check、webdesign_audit_ui_quality（includeCraft=true；仅在确需渲染体检时再 includeRender=true）和 webdesign_audit_seo_geo，并自动修复报错、对比度不足或首屏溢出问题。',
  },
];

/**
 * WebDesign 三栏式构建与预览工作台：
 * - 直接复用平台通用 CLI Agent 会话套件 <AgentChatWorkspace />；
 * - 通过 rightPane 挂载实时预览（点选定位 + 部件开关）；意图浮层在 iframe 内，指令填入对话。
 */
export function StudioSplitWorkspace({
  site,
  blueprint = null,
  widgetsBusy = false,
  sessions,
  activeSessionId,
  messages,
  live,
  previewOpen,
  promptValue,
  pickedElement,
  attachments,
  uploadingAttachment,
  queuedMessages = [],
  previewBusy,
  restoringCheckpoint,
  deletingSessionId,
  loadingWorkspace = false,
  loadingSession = false,
  fileChangeTick,
  pendingBuildPrompt = null,
  onSelectSession,
  onStartNewChat,
  onDeleteSession,
  onRenameSession,
  onPromptChange,
  onSubmitPrompt,
  pipelineMode = 'auto',
  onPipelineModeChange,
  modelOptions,
  modelSelection = null,
  onModelSelectionChange,
  onSteerNow,
  onRemoveQueued,
  onCancelBuild,
  onRestoreCheckpoint,
  onInspectCheckpointDiff,
  onCompactSession,
  onForkFromMessage,
  onClearPickedElement,
  onElementPicked,
  onUploadAttachment,
  onRemoveAttachment,
  onSearchWorkspaceFiles,
  onStartPreview,
  onStopPreview,
  onClosePreviewPane,
  onOpenExternal,
  onRetryInstall,
  onCancelInstall,
  onFetchInstallLog,
  onAskAgentFixInstall,
  onActivePathChange,
  onPatchWidgets,
}: StudioSplitWorkspaceProps) {
  const contextBadges = useMemo<AgentContextBadge[]>(() => {
    if (!pickedElement) return [];
    const label = pickedElement.sourceFile
      ? `${pickedElement.sourceFile.split(/[\\/]/).slice(-2).join('/')}${pickedElement.sourceLoc ? `:${pickedElement.sourceLoc}` : ''} <${pickedElement.tag}>`
      : `<${pickedElement.tag}> ${pickedElement.text.slice(0, 24)}`;
    return [
      {
        key: 'picked-element',
        label: `已定位：${label}`,
        highlight: true,
        onRemove: onClearPickedElement,
      },
    ];
  }, [pickedElement, onClearPickedElement]);

  // 仅注入 WebDesign 自己的 asset API；路径规范化等通用逻辑在 embeds 内
  const resolveMediaUrl = useMemo(
    () =>
      createAgentMediaUrlResolver({
        toAssetUrl: (path) =>
          `/api/sites/${encodeURIComponent(site.siteKey)}/asset?path=${encodeURIComponent(path)}`,
        previewOrigin: site.preview?.url || null,
        assetUrlMarker: `/api/sites/${encodeURIComponent(site.siteKey)}/asset`,
      }),
    [site.siteKey, site.preview?.url],
  );

  const pipelineLabel =
    pipelineMode === 'full' ? '完整链路（用户指定）' : pipelineMode === 'light' ? '轻量改动（用户指定）' : '自动（Agent 判定）';

  return (
    <div className="studio-agent-shell">
      <div className="studio-pipeline-bar">
        <PipelineModePicker
          value={pipelineMode}
          onChange={(m) => onPipelineModeChange?.(m)}
          disabled={live.running}
        />
        <span className="studio-pipeline-bar__hint">本回合：{pipelineLabel}</span>
      </div>
      <div className="studio-agent-shell__body">
        <AgentChatWorkspace
          sessions={sessions}
          activeSessionId={activeSessionId}
          messages={messages}
          live={live}
          promptValue={promptValue}
          attachments={attachments}
          uploadingAttachment={uploadingAttachment}
          queuedMessages={queuedMessages}
          contextBadges={contextBadges}
          slashCommands={WEBDESIGN_SLASH_COMMANDS}
          welcomeTitle="站点 AI 构建与改版对话"
          welcomeDescription="右侧眼睛旁开启点选后，点击任意元素完成定位，再在输入框写清需求并发送；部件开关在预览工具栏。默认「自动」链路由 Agent 判定深浅。"
          quickPrompts={QUICK_ITERATION_PROMPTS}
          placeholder="输入构建或修改指令（支持 Ctrl+V 粘贴截图、@引用文件、/audit 体检），按 Enter 发送…"
          restoringCheckpoint={restoringCheckpoint}
          deletingSessionId={deletingSessionId}
          loadingWorkspace={loadingWorkspace}
          loadingSession={loadingSession}
          rightPaneOpen={previewOpen}
          rightPane={
            <LivePreviewPane
              site={site}
              blueprint={blueprint}
              widgetsBusy={widgetsBusy}
              isBuilding={live.running}
              previewBusy={previewBusy}
              fileChangeTick={fileChangeTick}
              pendingBuildPrompt={pendingBuildPrompt}
              onStartPreview={onStartPreview}
              onStopPreview={onStopPreview}
              onClosePane={onClosePreviewPane}
              onOpenExternal={onOpenExternal}
              onRetryInstall={onRetryInstall}
              onCancelInstall={onCancelInstall}
              onFetchInstallLog={onFetchInstallLog}
              onAskAgentFixInstall={onAskAgentFixInstall}
              onActivePathChange={onActivePathChange}
              onElementPicked={onElementPicked}
              onPatchWidgets={onPatchWidgets}
            />
          }
          onSelectSession={onSelectSession}
          onStartNewChat={onStartNewChat}
          onDeleteSession={onDeleteSession}
          onRenameSession={onRenameSession}
          onPromptChange={onPromptChange}
          onSubmitPrompt={onSubmitPrompt}
          modelOptions={modelOptions}
          modelSelection={modelSelection}
          onModelSelectionChange={onModelSelectionChange}
          onSteerNow={onSteerNow}
          onRemoveQueued={onRemoveQueued}
          onCancelTurn={onCancelBuild}
          onRestoreCheckpoint={onRestoreCheckpoint}
          onInspectCheckpointDiff={onInspectCheckpointDiff}
          onCompactSession={onCompactSession}
          onForkFromMessage={onForkFromMessage}
          onUploadAttachment={onUploadAttachment}
          onRemoveAttachment={onRemoveAttachment}
          onSearchWorkspaceFiles={onSearchWorkspaceFiles}
          resolveMediaUrl={resolveMediaUrl}
          onOpenMediaUrl={onOpenExternal}
        />
      </div>
    </div>
  );
}
