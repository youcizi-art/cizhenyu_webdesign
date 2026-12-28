import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isAgentThinkingOn,
  resolveThinkingOnEffort,
  useAgentModelCatalog,
  type AgentCheckpointDiffResult,
  type AgentModelSelection,
  type AgentPipelineMode,
  type AgentQueuedMessage,
  type AgentSessionCommandRequest,
  type AgentUploadedAttachment,
  type AgentWorkspaceFileItem,
} from '@cizhenyu/workbench-embeds/agent-chat';
import type { WorkspaceViewMode } from '../components/topbar/SitesTopBar';
import type { PickedElementInfo } from '../types/studio';
import type { useSiteAgentStream } from './useSiteAgentStream';
import { apiJson, type useSitesWorkspace } from './useSitesWorkspace';
import {
  CMS_CRM_DEPLOY_AGENT_PROMPT,
  SITE_PUBLISH_AGENT_PROMPT,
  type SitePublishAgentBrief,
} from '../lib/agentPrompts';
import { flattenAgentModelCatalog } from '../lib/agentModelDefaults';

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
  /** 执行链路：默认 auto=透传；full 才编译门禁合同；light 亦透传 */
  const [pipelineMode, setPipelineMode] = useState<AgentPipelineMode>('auto');
  /** 依赖未就绪时暂存首轮构建指令，安装+预览就绪后自动派发 */
  const [pendingBuildPrompt, setPendingBuildPrompt] = useState<string | null>(null);
  const [pendingTurnKind, setPendingTurnKind] = useState<'blueprint' | 'user_full' | 'pass_through' | null>(
    null,
  );
  const prevRunningRef = useRef<boolean>(false);
  const pendingDispatchRef = useRef(false);
  const modelSelectionRef = useRef<AgentModelSelection | null>(null);
  const pipelineModeRef = useRef<AgentPipelineMode>('auto');
  pipelineModeRef.current = pipelineMode;

  /** 宿主只负责 HTTP + 工程默认思考档；监听/挂起/回焦由 embeds hook 统一处理 */
  const fetchCatalog = useCallback(async (agentId: string) => {
    const catalog = await apiJson<{
      ok?: boolean;
      groups?: Array<{ id?: string; name?: string; models?: Array<{ id?: string; name?: string }> }>;
      default?: { provider?: string; model?: string };
    }>(`/api/agent-models?agentId=${encodeURIComponent(agentId)}`);
    return flattenAgentModelCatalog(catalog);
  }, []);

  const {
    modelOptions,
    modelSelection,
    setModelSelection,
  } = useAgentModelCatalog({
    agentId: ws.selectedAgentId || 'dsh_agent',
    isRunning: stream.live.running,
    fetchCatalog,
  });
  modelSelectionRef.current = modelSelection;

  const resetComposerForSiteChange = useCallback(() => {
    setAttachments([]);
    setPickedElement(null);
    setPromptValue('');
    setQueuedMessages([]);
    setPendingBuildPrompt(null);
    setPipelineMode('auto');
    pendingDispatchRef.current = false;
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

  /** 蓝图首次构建：若当前模型支持思考档，强制切到「思考开启」并同步 UI */
  const enableThinkingForFirstBlueprintBuild = useCallback(() => {
    const sel = modelSelectionRef.current;
    if (!sel) return;
    const hit = modelOptions.find((o) => o.provider === sel.provider && o.model === sel.model);
    const efforts = Array.isArray(hit?.reasoningEfforts) ? hit!.reasoningEfforts! : [];
    if (!efforts.length || isAgentThinkingOn(sel.reasoningEffort)) return;
    const next: AgentModelSelection = {
      ...sel,
      reasoningEffort: resolveThinkingOnEffort(efforts),
    };
    modelSelectionRef.current = next;
    setModelSelection(next);
  }, [modelOptions, setModelSelection]);

  const handleSendChatPrompt = useCallback(
    async (
      rawInput: string,
      options?: {
        forceNewSession?: boolean;
        bypassInstallGate?: boolean;
        /** 本轮覆盖思考档（不改 UI 持久选择时也可只用 ref） */
        reasoningEffort?: string;
        /** 蓝图确认等白名单长指令 */
        turnKind?: 'blueprint' | 'user_full' | 'pass_through';
        /** 本轮覆盖顶栏链路（如全站体检） */
        pipelineMode?: AgentPipelineMode;
      },
    ) => {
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

      // 依赖未就绪：挂起首轮构建，等安装完成后再发（服务端也会 409 双保险）
      if (!options?.bypassInstallGate && ws.currentSite.installStatus !== 'ready') {
        setPendingBuildPrompt(trimmed);
        setPendingTurnKind(options?.turnKind || null);
        setPromptValue('');
        setPreviewOpen(true);
        ws.setNotice({
          kind: 'info',
          text:
            ws.currentSite.installStatus === 'installing'
              ? '依赖仍在安装：已暂存构建指令，安装并启动预览后再自动交给 Agent。'
              : '依赖尚未就绪：已暂存构建指令。请在右侧终端重试/修复安装，就绪后将自动启动 Agent。',
        });
        return;
      }

      // 立即清空输入，避免用户以为未发送而连点；失败时再回填
      const snapshotAttachments = attachments;
      const snapshotPicked = pickedElement;
      setPromptValue('');
      setPickedElement(null);
      setAttachments([]);
      try {
        const sel = modelSelectionRef.current;
        const effort =
          (options?.reasoningEffort && String(options.reasoningEffort).trim()) ||
          sel?.reasoningEffort ||
          undefined;
        const res = await stream.startBuild({
          prompt: trimmed,
          agentId: ws.selectedAgentId,
          modelProvider: sel?.provider,
          modelId: sel?.model,
          reasoningEffort: effort,
          sessionId: options?.forceNewSession ? null : stream.activeSessionId,
          forceNewSession: Boolean(options?.forceNewSession),
          skipInstallGate: Boolean(options?.bypassInstallGate) && ws.currentSite.installStatus !== 'ready',
          activePreviewPath,
          pickedElement: snapshotPicked,
          attachments: snapshotAttachments,
          pipelineMode: options?.pipelineMode || pipelineModeRef.current || 'auto',
          turnKind: options?.turnKind,
        });
        // startBuild 在互斥锁命中时静默返回 null：回填输入避免误丢内容
        if (!res) {
          setPromptValue(trimmed);
          setPickedElement(snapshotPicked);
          setAttachments(snapshotAttachments);
        } else {
          setPendingBuildPrompt(null);
          setPendingTurnKind(null);
          await ws.loadBootstrap(true);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/依赖|安装|预览服务未能启动|install/i.test(msg)) {
          setPendingBuildPrompt(trimmed);
          setPendingTurnKind(options?.turnKind || null);
          setPreviewOpen(true);
          ws.setNotice({ kind: 'info', text: msg });
          return;
        }
        setPromptValue(trimmed);
        setPickedElement(snapshotPicked);
        setAttachments(snapshotAttachments);
        ws.setNotice({ kind: 'error', text: msg });
      }
    },
    [ws, stream, activePreviewPath, pickedElement, attachments, setPreviewOpen],
  );

  // 依赖就绪后：自动启动预览并派发暂存的构建指令
  useEffect(() => {
    const site = ws.currentSite;
    const prompt = pendingBuildPrompt;
    const kind = pendingTurnKind || undefined;
    if (!site || !prompt || site.installStatus !== 'ready') return;
    if (stream.live.running || pendingDispatchRef.current) return;
    pendingDispatchRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        if (!site.preview?.running) {
          await ws.startPreview(site.siteKey, false);
        }
        if (cancelled) return;
        ws.setNotice({ kind: 'info', text: '依赖与预览已就绪，正在启动 Agent 构建…' });
        await handleSendChatPrompt(prompt, {
          forceNewSession: true,
          bypassInstallGate: true,
          turnKind: kind,
        });
      } catch (err) {
        if (!cancelled) {
          ws.setNotice({
            kind: 'error',
            text: err instanceof Error ? err.message : String(err),
          });
        }
      } finally {
        pendingDispatchRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
      pendingDispatchRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gate on installStatus + pending prompt
  }, [
    ws.currentSite?.siteKey,
    ws.currentSite?.installStatus,
    ws.currentSite?.preview?.running,
    pendingBuildPrompt,
    pendingTurnKind,
  ]);

  // 当前回合从运行态转为结束态时：自动取出队首排队指令继续执行（模型目录补刷由 embeds hook 负责）
  useEffect(() => {
    const wasRunning = prevRunningRef.current;
    prevRunningRef.current = stream.live.running;
    if (!(wasRunning && !stream.live.running)) return undefined;
    if (queuedMessages.length > 0) {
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
      const installReady = ws.currentSite?.installStatus === 'ready';
      const updateMode = Boolean(ws.currentSite?.hasBuiltOnce || stream.blueprint?.hasBuiltOnce);
      // 蓝图会话首次构建默认开启思考模式（增量更新沿用用户当前开关）
      if (!updateMode) {
        enableThinkingForFirstBlueprintBuild();
      }
      const engineLabel =
        ws.selectedAgentId === 'opencode_agent' ? 'OpenCode (CLI)' : 'DSH Agent (RPC)';
      if (!installReady) {
        setPendingBuildPrompt(finalPrompt.trim());
        setPendingTurnKind('blueprint');
        ws.setNotice({
          kind: 'info',
          text: `蓝图已确认。正在安装依赖（右侧可看终端日志）；安装并启动预览后，将用 ${engineLabel} 自动开始${updateMode ? '增量更新' : '站点'}构建。`,
        });
        return;
      }
      ws.setNotice({
        kind: 'info',
        text: updateMode
          ? `已使用 ${engineLabel} 创建新对话并启动增量更新构建。`
          : `已使用 ${engineLabel} 自动创建新对话并启动站点构建（默认开启思考）。`,
      });
      void handleSendChatPrompt(finalPrompt, {
        forceNewSession: true,
        bypassInstallGate: true,
        turnKind: 'blueprint',
      });
    },
    [
      ws,
      stream,
      handleSendChatPrompt,
      clearSetupMode,
      setViewMode,
      setPreviewOpen,
      enableThinkingForFirstBlueprintBuild,
    ],
  );

  const handleAskAgentFixInstall = useCallback(
    async (errorText: string) => {
      if (!ws.currentSite) return;
      const logSnippet = errorText.trim().slice(-3500);
      const prompt = [
        `站点依赖安装失败，请在项目目录 \`${ws.currentSite.siteKey}\` 内自行排查并修复，然后重新执行 \`npm install\` 直至成功。`,
        '不要改业务页面文案；优先处理 package.json、lockfile、网络镜像、原生依赖与 Astro 相关问题。',
        '',
        '--- 安装错误/日志（截取）---',
        logSnippet || '(无日志)',
      ].join('\n');
      // 修依赖场景允许在非 ready 时也发起（用户显式请求）；服务端若仍 409 则提示先取消卡住的 install
      if (ws.currentSite.installStatus === 'installing') {
        try {
          await ws.cancelInstall(ws.currentSite.siteKey);
        } catch {
          // ignore
        }
      }
      void handleSendChatPrompt(prompt, { forceNewSession: false, bypassInstallGate: true });
    },
    [ws, handleSendChatPrompt],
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
      // 不同 Agent 会话上下文不互通：切换引擎时强制进入本引擎下的空白新对话，
      // 避免继续挂在另一引擎的会话上发消息造成串话。
      ws.setSelectedAgentId(nextAgentId);
      stream.startNewChat();
      ws.setNotice({
        kind: 'info',
        text: `已切换至 ${nextAgentId === 'opencode_agent' ? 'OpenCode (CLI)' : 'DSH Agent (RPC)'}。已为您打开该引擎的新对话（历史会话按引擎隔离，站点代码仍共享）。`,
      });
    },
    [ws, stream],
  );

  const handleSelectHistorySession = useCallback(
    (sessionId: string) => {
      const target = stream.sessions.find((s) => s.id === sessionId);
      if (!target) return;
      // 禁止在当前 Agent 下点开另一引擎的会话（也不自动切引擎）
      if (target.agentId && target.agentId !== ws.selectedAgentId) {
        ws.setNotice({
          kind: 'info',
          text: `该对话属于 ${target.agentId === 'opencode_agent' ? 'OpenCode' : 'DSH'}，请先切换到对应 Agent 后再打开。`,
        });
        return;
      }
      void stream.selectSession(sessionId);
    },
    [stream, ws],
  );

  const handleTriggerCmsSetupByAgent = useCallback(() => {
    if (!ws.currentSite) return;
    clearSetupMode();
    setViewMode('studio');
    setPromptValue(CMS_CRM_DEPLOY_AGENT_PROMPT(ws.currentSite.siteKey));
    ws.setNotice({
      kind: 'info',
      text: '建表说明已填入输入框，可修改后再发送给 Agent。',
    });
  }, [ws, clearSetupMode, setViewMode]);

  const handleTriggerPublishByAgent = useCallback(
    (brief: SitePublishAgentBrief) => {
      if (!ws.currentSite) return;
      clearSetupMode();
      setViewMode('studio');
      const mode = pipelineModeRef.current || 'auto';
      setPromptValue(
        SITE_PUBLISH_AGENT_PROMPT({
          ...brief,
          siteKey: brief.siteKey || ws.currentSite.siteKey,
          displayName: brief.displayName || ws.currentSite.displayName,
          pipelineMode: mode,
        }),
      );
      ws.setNotice({
        kind: 'info',
        text:
          mode === 'full'
            ? '已关闭上线向导：完整链路部署说明已填入输入框（可先门禁再发布）。'
            : '已关闭上线向导：轻量部署说明已填入输入框（只发布，不跑全套门禁）。可修改后发送。',
      });
    },
    [ws, clearSetupMode, setViewMode],
  );

  const handleElementPicked = useCallback(
    (info: PickedElementInfo) => {
      setPickedElement(info);
      ws.setNotice({
        kind: 'info',
        text: `已定位 <${info.tag}>：请在输入框描述需求后发送（可改文案、布局、样式、换图等）。`,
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
        `/api/sites/${encodeURIComponent(ws.currentSite.siteKey)}/checkpoint/diff?id=${encodeURIComponent(hash)}&hash=${encodeURIComponent(hash)}`,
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

  const [sessionCommandsBusy, setSessionCommandsBusy] = useState(false);

  const degradePromptForSessionCommand = useCallback((req: AgentSessionCommandRequest): string => {
    switch (req.kind) {
      case 'compact':
        return '请先简明总结本会话到目前为止已完成的站点代码与数据改动、关键设计约束及待办项（压缩上下文），便于后续轻量继续迭代。';
      case 'goal':
        return `请将以下内容设为本会话持续目标，并在后续回合中主动推进直至完成：\n${String(req.goalText || '').trim()}`;
      case 'plan':
        return '请先审查相关代码并给出清晰的分步实施计划与影响文件清单，先不要修改代码。';
      case 'permission': {
        const preset = req.permissionPreset || 'workspace-write';
        const tip =
          preset === 'read-only'
            ? '仅可查看：不要修改或写入任何文件，只做只读分析与说明。'
            : preset === 'danger-full-access'
              ? '完全权限：可按需写入工作区并执行必要命令，减少不必要的确认打断。'
              : '工作区内修改：可改工作区文件，对高风险操作先说明影响再执行。';
        return `【权限约束】本引擎无原生权限预设切换，请在本会话按「${tip}」执行。`;
      }
      default:
        return '';
    }
  }, []);

  const handleSessionCommand = useCallback(
    async (req: AgentSessionCommandRequest) => {
      if (!ws.currentSite || sessionCommandsBusy || stream.live.running) return;
      const chatSessionId = stream.activeSessionId;
      if (!chatSessionId) {
        ws.setNotice({ kind: 'info', text: '请先发送一条消息以建立会话后再使用会话命令。' });
        return;
      }
      if (req.kind === 'goal' && !String(req.goalText || '').trim()) {
        ws.setNotice({ kind: 'error', text: '目标内容不能为空。' });
        return;
      }

      setSessionCommandsBusy(true);
      try {
        const agentId = ws.selectedAgentId || 'dsh_agent';
        const res = await apiJson<{
          ok?: boolean;
          unsupported?: boolean;
          degrade?: boolean;
          error?: string;
          kind?: string;
          via?: string;
        }>(`/api/sites/${encodeURIComponent(ws.currentSite.siteKey)}/session-command`, {
          method: 'POST',
          body: JSON.stringify({
            sessionId: chatSessionId,
            agentId,
            kind: req.kind,
            goalText: req.goalText || '',
            permissionPreset: req.permissionPreset || '',
          }),
        });

        if (res?.unsupported || res?.degrade) {
          const prompt = degradePromptForSessionCommand(req);
          if (!prompt) {
            ws.setNotice({
              kind: 'error',
              text: res?.error || '当前引擎不支持该会话命令',
            });
            return;
          }
          ws.setNotice({
            kind: 'info',
            text:
              agentId === 'opencode_agent'
                ? 'OpenCode 无原生会话命令，已降级为提示词执行。'
                : '已降级为提示词执行。',
          });
          await handleSendChatPrompt(prompt);
          return;
        }

        const labels: Record<string, string> = {
          compact: '已触发上下文压缩',
          goal: '已设置会话目标',
          plan: '已进入计划模式',
          permission: '已切换会话权限',
        };
        ws.setNotice({
          kind: 'info',
          text: `${labels[req.kind] || '会话命令已执行'}${res?.via ? `（${res.via}）` : ''}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        // Deploy 旧版无 /v1/site-agent/command 时降级
        if (/404|not found|未知|command/i.test(msg) || ws.selectedAgentId === 'opencode_agent') {
          const prompt = degradePromptForSessionCommand(req);
          if (prompt) {
            ws.setNotice({ kind: 'info', text: '会话命令桥不可用，已降级为提示词执行。' });
            await handleSendChatPrompt(prompt);
            return;
          }
        }
        ws.setNotice({ kind: 'error', text: msg });
      } finally {
        setSessionCommandsBusy(false);
      }
    },
    [
      ws,
      stream.activeSessionId,
      stream.live.running,
      sessionCommandsBusy,
      degradePromptForSessionCommand,
      handleSendChatPrompt,
    ],
  );

  const handleCompactSession = useCallback(() => {
    void handleSessionCommand({ kind: 'compact' });
  }, [handleSessionCommand]);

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
    pipelineMode,
    setPipelineMode,
    modelOptions,
    modelSelection,
    setModelSelection,
    sessionCommandsBusy,
    resetComposerForSiteChange,
    handleUploadAttachment,
    handleSendChatPrompt,
    handleSteerNow,
    handleRemoveQueued,
    handleConfirmBlueprintAndBuild,
    pendingBuildPrompt,
    handleAskAgentFixInstall,
    handleRestoreCheckpoint,
    handleInspectCheckpointDiff,
    handleSearchWorkspaceFiles,
    handleRenameSession,
    handleCompactSession,
    handleSessionCommand,
    handleForkFromMessage,
    handleSelectAgentEngine,
    handleSelectHistorySession,
    handleTriggerCmsSetupByAgent,
    handleTriggerPublishByAgent,
    handleElementPicked,
    handleDeleteSession,
  };
}
