import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AgentCheckpointDiffResult,
  AgentQueuedMessage,
  AgentUploadedAttachment,
  AgentWorkspaceFileItem,
} from '@cizhenyu/workbench-embeds/agent-chat';
import type { WorkspaceViewMode } from '../components/topbar/SitesTopBar';
import type { PickedElementInfo } from '../types/studio';
import type { useSiteAgentStream } from './useSiteAgentStream';
import { apiJson, type useSitesWorkspace } from './useSitesWorkspace';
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
  const [attachments, setAttachments] = useState<AgentUploadedAttachment[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [activePreviewPath, setActivePreviewPath] = useState('');
  const [queuedMessages, setQueuedMessages] = useState<AgentQueuedMessage[]>([]);
  const prevRunningRef = useRef<boolean>(false);

  const resetComposerForSiteChange = useCallback(() => {
    setAttachments([]);
    setPickedElement(null);
    setPromptValue('');
    setQueuedMessages([]);
  }, []);

  const handleUploadAttachment = useCallback(
    async (file: File) => {
      if (!ws.currentSite) return;
      setUploadingAttachment(true);
      try {
        const res = await ws.uploadSiteFile(ws.currentSite.siteKey, 'attachment', file);
        const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
        setAttachments((prev) => [
          ...prev,
          { name: res.name, relPath: res.relPath, size: res.size, previewUrl },
        ]);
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
      const trimmed = rawInput.trim();
      if (!trimmed) return;

      // 运行中不再锁死：自动加入排队队列，当前回合完成后无缝接续执行
      if (stream.live.running && !options?.forceNewSession) {
        setQueuedMessages((prev) => [
          ...prev,
          { id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, content: trimmed, createdAt: Date.now() },
        ]);
        setPromptValue('');
        ws.setNotice({ kind: 'info', text: '指令已加入排队，当前回合结束后将自动继续执行。' });
        return;
      }
      // 立即清空输入，避免用户以为未发送而连点；失败时再回填
      const snapshotAttachments = attachments;
      const snapshotPicked = pickedElement;
      setPromptValue('');
      setPickedElement(null);
      setAttachments([]);
      try {
        const res = await stream.startBuild({
          prompt: trimmed,
          agentId: ws.selectedAgentId,
          sessionId: options?.forceNewSession ? null : stream.activeSessionId,
          forceNewSession: Boolean(options?.forceNewSession),
          activePreviewPath,
          pickedElement: snapshotPicked,
          attachments: snapshotAttachments,
        });
        // startBuild 在互斥锁命中时静默返回 null：回填输入避免误丢内容
        if (!res) {
          setPromptValue(trimmed);
          setPickedElement(snapshotPicked);
          setAttachments(snapshotAttachments);
        }
      } catch (err) {
        setPromptValue(trimmed);
        setPickedElement(snapshotPicked);
        setAttachments(snapshotAttachments);
        ws.setNotice({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
      }
    },
    [ws, stream, activePreviewPath, pickedElement, attachments],
  );

  // 当前回合从运行态转为结束态时，自动取出队首排队指令继续执行
  useEffect(() => {
    const wasRunning = prevRunningRef.current;
    prevRunningRef.current = stream.live.running;
    if (wasRunning && !stream.live.running && queuedMessages.length > 0) {
      const [head, ...rest] = queuedMessages;
      setQueuedMessages(rest);
      const timer = window.setTimeout(() => {
        void handleSendChatPrompt(head.content);
      }, 280);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [stream.live.running, queuedMessages, handleSendChatPrompt]);

  /** 运行中立即插话纠偏：中止当前回合并立刻派发新指令 */
  const handleSteerNow = useCallback(
    async (nextInstruction: string) => {
      const trimmed = nextInstruction.trim();
      if (!trimmed || !ws.currentSite) return;
      setPromptValue('');
      await stream.stopBuild();
      window.setTimeout(() => {
        void handleSendChatPrompt(trimmed);
      }, 320);
    },
    [ws.currentSite, stream, handleSendChatPrompt],
  );

  const handleRemoveQueued = useCallback((id: string) => {
    setQueuedMessages((prev) => prev.filter((item) => item.id !== id));
  }, []);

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
        text: `已定位 <${info.tag}>：在输入区上方点「改文案 / 调布局 / 调样式」生成指令（文案请走 AI，勿在预览里直接改字）。`,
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

  const handleRenameSession = useCallback(
    async (sessionId: string, nextTitle: string) => {
      if (!ws.currentSite) return;
      await apiJson(
        `/api/sites/${encodeURIComponent(ws.currentSite.siteKey)}/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ title: nextTitle }),
        },
      );
      await stream.refreshWorkspace(stream.activeSessionId || undefined, { silent: true });
    },
    [ws.currentSite, stream],
  );

  const handleInspectCheckpointDiff = useCallback(
    async (hash: string): Promise<AgentCheckpointDiffResult | null> => {
      if (!ws.currentSite) return null;
      return apiJson<AgentCheckpointDiffResult>(
        `/api/sites/${encodeURIComponent(ws.currentSite.siteKey)}/checkpoint/diff?hash=${encodeURIComponent(hash)}`,
      );
    },
    [ws.currentSite],
  );

  const handleSearchWorkspaceFiles = useCallback(
    async (query: string): Promise<AgentWorkspaceFileItem[]> => {
      if (!ws.currentSite) return [];
      const res = await apiJson<{ ok: boolean; files: AgentWorkspaceFileItem[] }>(
        `/api/sites/${encodeURIComponent(ws.currentSite.siteKey)}/files?q=${encodeURIComponent(query)}`,
      );
      return res.files || [];
    },
    [ws.currentSite],
  );

  const handleCompactSession = useCallback(() => {
    void handleSendChatPrompt(
      '请先简明总结本会话到目前为止已完成的站点代码与数据改动、关键设计约束及待办项（压缩上下文），便于后续轻量继续迭代。',
    );
  }, [handleSendChatPrompt]);

  const handleForkFromMessage = useCallback(
    (content: string) => {
      stream.startNewChat();
      void handleSendChatPrompt(content, { forceNewSession: true });
    },
    [stream, handleSendChatPrompt],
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
    queuedMessages,
    resetComposerForSiteChange,
    handleUploadAttachment,
    handleSendChatPrompt,
    handleSteerNow,
    handleRemoveQueued,
    handleConfirmBlueprintAndBuild,
    handleRestoreCheckpoint,
    handleInspectCheckpointDiff,
    handleSearchWorkspaceFiles,
    handleRenameSession,
    handleCompactSession,
    handleForkFromMessage,
    handleSelectAgentEngine,
    handleSelectHistorySession,
    handleTriggerCmsSetupByAgent,
    handleElementPicked,
    handleDeleteSession,
  };
}
