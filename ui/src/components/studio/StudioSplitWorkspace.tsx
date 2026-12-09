import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import type { ChatMessage, SiteProject, UploadedAttachment } from '../../types/studio';
import type { LiveBuildState } from '../../hooks/useSiteAgentStream';
import { FloatingPromptBar } from '../composer/FloatingPromptBar';
import { AgentProcessTimeline } from './AgentProcessTimeline';
import { LivePreviewPane } from './LivePreviewPane';

export interface StudioSplitWorkspaceProps {
  site: SiteProject;
  messages: ChatMessage[];
  live: LiveBuildState;
  promptValue: string;
  attachments: UploadedAttachment[];
  uploadingAttachment: boolean;
  previewBusy: boolean;
  fileChangeTick: number;
  onPromptChange: (val: string) => void;
  onSubmitPrompt: (val: string) => void;
  onCancelBuild: () => void;
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (relPath: string) => void;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onOpenExternal: (url: string) => void;
  onRetryInstall: () => void;
  onActivePathChange: (path: string) => void;
}

const QUICK_ITERATION_PROMPTS = [
  '优化首页首屏视觉层级，突出核心 B2B 实力数据与主 CTA',
  '为产品详情页补充完整的规格参数表与询盘引导卡片',
  '运行 SEO/GEO 合规体检并修复所有未通过项',
  '将站点配色微调为更沉稳的高级商务质感',
];

/**
 * Manus.im 风格双栏分屏构建工作台：
 * 左栏（36%）：实时 Agent 思考/工具调用轨迹 + 吸底改站输入框；
 * 右栏（64%）：实时 Astro Dev Server 响应式预览画布。
 */
export function StudioSplitWorkspace({
  site,
  messages,
  live,
  promptValue,
  attachments,
  uploadingAttachment,
  previewBusy,
  fileChangeTick,
  onPromptChange,
  onSubmitPrompt,
  onCancelBuild,
  onUploadAttachment,
  onRemoveAttachment,
  onStartPreview,
  onStopPreview,
  onOpenExternal,
  onRetryInstall,
  onActivePathChange,
}: StudioSplitWorkspaceProps) {
  return (
    <div className="min-h-0 flex-1 overflow-hidden">
      <PanelGroup direction="horizontal" className="h-full">
        <Panel defaultSize={38} minSize={28} maxSize={58} className="flex flex-col bg-white">
          <AgentProcessTimeline
            messages={messages}
            live={live}
            quickPrompts={QUICK_ITERATION_PROMPTS}
            onPickQuickPrompt={(txt) => onPromptChange(txt)}
          />
          <FloatingPromptBar
            mode="docked"
            value={promptValue}
            placeholder="继续输入修改要求，例如：把首屏背景改为深蓝并增加客户案例区块…"
            isBuilding={live.running}
            attachments={attachments}
            uploadingAttachment={uploadingAttachment}
            onChange={onPromptChange}
            onSubmit={onSubmitPrompt}
            onCancel={onCancelBuild}
            onUploadAttachment={onUploadAttachment}
            onRemoveAttachment={onRemoveAttachment}
          />
        </Panel>

        <PanelResizeHandle className="w-1 bg-zinc-200/80 transition hover:bg-blue-500/60" />

        <Panel defaultSize={62} minSize={40} className="h-full">
          <LivePreviewPane
            site={site}
            isBuilding={live.running}
            previewBusy={previewBusy}
            fileChangeTick={fileChangeTick}
            onStartPreview={onStartPreview}
            onStopPreview={onStopPreview}
            onOpenExternal={onOpenExternal}
            onRetryInstall={onRetryInstall}
            onActivePathChange={onActivePathChange}
          />
        </Panel>
      </PanelGroup>
    </div>
  );
}
