import { useState } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import type {
  ChatMessage,
  ChatSessionSummary,
  PickedElementInfo,
  SiteProject,
  UploadedAttachment,
} from '../../types/studio';
import type { LiveBuildState } from '../../hooks/useSiteAgentStream';
import { FloatingPromptBar } from '../composer/FloatingPromptBar';
import { WorkspaceLoadingOverlay } from '../workspace/WorkspaceLoadingOverlay';
import { AgentProcessTimeline } from './AgentProcessTimeline';
import { LivePreviewPane } from './LivePreviewPane';
import { SessionSidebar } from './SessionSidebar';

export interface StudioSplitWorkspaceProps {
  site: SiteProject;
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  messages: ChatMessage[];
  live: LiveBuildState;
  previewOpen: boolean;
  promptValue: string;
  pickedElement: PickedElementInfo | null;
  attachments: UploadedAttachment[];
  uploadingAttachment: boolean;
  previewBusy: boolean;
  restoringCheckpoint: boolean;
  deletingSessionId: string | null;
  /** project switch — full studio overlay */
  loadingWorkspace?: boolean;
  /** conversation switch — chat pane only */
  loadingSession?: boolean;
  fileChangeTick: number;
  onSelectSession: (id: string) => void;
  onStartNewChat: () => void;
  onDeleteSession: (id: string) => void;
  onPromptChange: (val: string) => void;
  onSubmitPrompt: (val: string) => void;
  onCancelBuild: () => void;
  onRestoreCheckpoint: (hash: string) => void;
  onClearPickedElement: () => void;
  onElementPicked: (info: PickedElementInfo) => void;
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (relPath: string) => void;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onClosePreviewPane: () => void;
  onOpenExternal: (url: string) => void;
  onRetryInstall: () => void;
  onActivePathChange: (path: string) => void;
}

const QUICK_ITERATION_PROMPTS = [
  'Upgrade the homepage hero visual quality and whitespace rhythm per ui-ux-design-system',
  'Run webdesign_audit_ui_quality and SEO/GEO checks; fix all failing items',
  'Improve mobile responsive navigation and card grid layout',
  'Replace thin copy with more realistic industry content and FAQ',
];

/**
 * 三栏式 Agent 构建与预览工作台：
 * 左：可折叠的多会话聊天记录栏（新建/切换/删除）；
 * 中：对话与实时思维链 + Checkpoint 回退 + 底部输入框；
 * 右：可关闭/可重新打开的实时预览分栏窗（支持点选元素精准修改）。
 */
export function StudioSplitWorkspace({
  site,
  sessions,
  activeSessionId,
  messages,
  live,
  previewOpen,
  promptValue,
  pickedElement,
  attachments,
  uploadingAttachment,
  previewBusy,
  restoringCheckpoint,
  deletingSessionId,
  loadingWorkspace = false,
  loadingSession = false,
  fileChangeTick,
  onSelectSession,
  onStartNewChat,
  onDeleteSession,
  onPromptChange,
  onSubmitPrompt,
  onCancelBuild,
  onRestoreCheckpoint,
  onClearPickedElement,
  onElementPicked,
  onUploadAttachment,
  onRemoveAttachment,
  onStartPreview,
  onStopPreview,
  onClosePreviewPane,
  onOpenExternal,
  onRetryInstall,
  onActivePathChange,
}: StudioSplitWorkspaceProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const chatPane = (
    <div
      className={`relative flex h-full min-h-0 flex-col ${
        !previewOpen ? 'mx-auto w-full max-w-4xl px-4 py-4 sm:px-6' : ''
      }`}
    >
      {loadingSession && <WorkspaceLoadingOverlay embedded />}
      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
          !previewOpen
            ? 'rounded-[28px] border border-white/70 bg-white/80 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md'
            : 'bg-transparent'
        }`}
      >
        <AgentProcessTimeline
          messages={messages}
          live={live}
          quickPrompts={QUICK_ITERATION_PROMPTS}
          restoringCheckpoint={restoringCheckpoint}
          onPickQuickPrompt={onPromptChange}
          onRestoreCheckpoint={onRestoreCheckpoint}
        />
        <FloatingPromptBar
          mode="docked"
          value={promptValue}
          placeholder="输入构建或修改指令（支持点击右侧「点选元素」精准指改），按 Enter 发送…"
          isBuilding={live.running}
          isStopping={live.stopping}
          pickedElement={pickedElement}
          attachments={attachments}
          uploadingAttachment={uploadingAttachment}
          onChange={onPromptChange}
          onSubmit={onSubmitPrompt}
          onCancel={onCancelBuild}
          onClearPickedElement={onClearPickedElement}
          onUploadAttachment={onUploadAttachment}
          onRemoveAttachment={onRemoveAttachment}
        />
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#f3f1ec]">
      {loadingWorkspace && <WorkspaceLoadingOverlay embedded />}
      <SessionSidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        collapsed={sidebarCollapsed}
        isBuilding={live.running}
        deletingSessionId={deletingSessionId}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onSelectSession={onSelectSession}
        onStartNewChat={onStartNewChat}
        onDeleteSession={onDeleteSession}
      />

      <div className="relative min-w-0 flex-1 overflow-hidden bg-transparent">
        {previewOpen ? (
          <PanelGroup direction="horizontal" className="h-full">
            <Panel defaultSize={42} minSize={28} maxSize={65} className="h-full">
              {chatPane}
            </Panel>

            <PanelResizeHandle className="w-1 bg-zinc-900/5 transition hover:bg-zinc-900/25" />

            <Panel defaultSize={58} minSize={35} className="h-full">
              <LivePreviewPane
                site={site}
                isBuilding={live.running}
                previewBusy={previewBusy}
                fileChangeTick={fileChangeTick}
                onStartPreview={onStartPreview}
                onStopPreview={onStopPreview}
                onClosePane={onClosePreviewPane}
                onOpenExternal={onOpenExternal}
                onRetryInstall={onRetryInstall}
                onActivePathChange={onActivePathChange}
                onElementPicked={onElementPicked}
                onAiPromptDraft={onPromptChange}
              />
            </Panel>
          </PanelGroup>
        ) : (
          <div className="flex h-full justify-center bg-[#f3f1ec]">{chatPane}</div>
        )}
      </div>
    </div>
  );
}
