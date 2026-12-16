import { useCallback, useState } from 'react';
import type { WorkspaceViewMode } from '../components/topbar/SitesTopBar';
import type { PickedElementInfo, UploadedAttachment } from '../types/studio';
import type { useSiteAgentStream } from './useSiteAgentStream';
import type { useSitesWorkspace } from './useSitesWorkspace';
import { CMS_CRM_DEPLOY_AGENT_PROMPT } from '../lib/agentPrompts';

type SitesWorkspace = ReturnType<typeof useSitesWorkspace>;
type SiteAgentStream = ReturnType<typeof useSiteAgentStream>;

export interface UseStudioComposerOptions {
  ws: SitesWorkspace;
  stream: SiteAgentStream;
  setViewMode: (mode: WorkspaceViewMode) => void;
  clearSetupMode: () => void;
  setPreviewOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  bumpFileChange: () => void;
}

/**
 * Agent 工作台编排态：提示词、附件、元素拾取、发消息、引擎切换与 CMS 灌入触发。
 */
export function useStudioComposer({
  ws,
  stream,
  setViewMode,
  clearSetupMode,
  setPreviewOpen,
  bumpFileChange,
}: UseStudioComposerOptions) {
  const [promptValue, setPromptValue] = useState('');
  const [pickedElement, setPickedElement] = useState<PickedElementInfo | null>(null);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [activePreviewPath, setActivePreviewPath] = useState('');

  const resetComposerForSiteChange = useCallback(() => {
    setAttachments([]);
    setPickedElement(null);
    setPromptValue('');
  }, []);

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

  const handleSendChatPrompt = useCallback(
    async (rawInput: string, options?: { forceNewSession?: boolean }) => {
      if (!ws.currentSite) return;
      if (stream.live.running) {
        ws.setNotice({
          kind: 'info',
          text: '当前已有构建任务正在运行，请等待完成或先点击停止。',
        });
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
      clearSetupMode();
      setViewMode('studio');
      setPreviewOpen(true);
      stream.startNewChat();
      const updateMode = Boolean(ws.currentSite?.hasBuiltOnce || stream.blueprint?.hasBuiltOnce);
      ws.setNotice({
        kind: 'info',
        text: updateMode
          ? `已使用 ${ws.selectedAgentId === 'opencode_agent' ? 'OpenCode (CLI)' : 'DSH Agent (RPC)'} 创建新对话并启动增量更新构建。`
          : `已使用 ${ws.selectedAgentId === 'opencode_agent' ? 'OpenCode (CLI)' : 'DSH Agent (RPC)'} 自动创建新对话并启动站点构建。`,
      });
      void handleSendChatPrompt(finalPrompt, { forceNewSession: true });
    },
    [ws, stream, handleSendChatPrompt, clearSetupMode, setViewMode, setPreviewOpen],
  );

  const handleRestoreCheckpoint = useCallback(
    async (hash: string) => {
      if (!ws.currentSite) return;
      const res = await ws.restoreCheckpoint(ws.currentSite.siteKey, hash);
      if (res) bumpFileChange();
    },
    [ws, bumpFileChange],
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
    clearSetupMode();
    setViewMode('studio');
    void handleSendChatPrompt(CMS_CRM_DEPLOY_AGENT_PROMPT(ws.currentSite.siteKey));
  }, [ws.currentSite, handleSendChatPrompt, clearSetupMode, setViewMode]);

  const handleElementPicked = useCallback(
    (info: PickedElementInfo) => {
      setPickedElement(info);
      ws.setNotice({
        kind: 'info',
        text: `已定位元素 <${info.tag}>，请输入你想要调整的样式或文案。`,
      });
    },
    [ws],
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      void stream.deleteSession(id).then(() => {
        ws.setNotice({ kind: 'info', text: '已删除该对话并同步清理底层 Agent 会话记录。' });
      });
    },
    [stream, ws],
  );

  return {
    promptValue,
    setPromptValue,
    pickedElement,
    setPickedElement,
    attachments,
    setAttachments,
    uploadingAttachment,
    activePreviewPath,
    setActivePreviewPath,
    resetComposerForSiteChange,
    handleUploadAttachment,
    handleSendChatPrompt,
    handleConfirmBlueprintAndBuild,
    handleRestoreCheckpoint,
    handleSelectAgentEngine,
    handleSelectHistorySession,
    handleTriggerCmsSetupByAgent,
    handleElementPicked,
    handleDeleteSession,
  };
}
