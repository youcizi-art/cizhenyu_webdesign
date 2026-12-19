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
  SiteBlueprint,
  SiteProject,
} from '../../types/studio';
import type { LiveBuildState } from '../../hooks/useSiteAgentStream';
import { LivePreviewPane } from './LivePreviewPane';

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
  'Upgrade the homepage hero visual quality and whitespace rhythm per ui-ux-design-system',
  'Run webdesign_audit_ui_quality and SEO/GEO checks; fix all failing items',
  'Improve mobile responsive navigation and card grid layout',
  'Replace thin copy with more realistic industry content and FAQ',
];

const WEBDESIGN_SLASH_COMMANDS: AgentSlashCommand[] = [
  ...DEFAULT_SLASH_COMMANDS,
  {
    command: '/audit',
    label: '全站质量与 SEO/GEO 体检',
    description: '运行 astro check、UI 质量审计与 SEO/GEO 审计并自动修复不达标项',
    promptTemplate:
      '请运行 npx astro check、webdesign_audit_ui_quality 和 webdesign_audit_seo_geo，并自动修复所有报错和警告项。',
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

  return (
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
      welcomeDescription="右侧眼睛旁开启点选后，点击任意元素完成定位，再在输入框写清需求并发送；部件开关在预览工具栏。"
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
  );
}
