import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AgentStreamEvent,
  ChatMessage,
  ChatSessionSummary,
  PickedElementInfo,
  SiteBlueprint,
  SiteWorkspaceResponse,
  UploadedAttachment,
} from '../types/studio';
import type { AgentPipelineMode } from '@cizhenyu/workbench-embeds/agent-chat';
import { apiJson } from './useSitesWorkspace';

export interface LiveBuildState {
  running: boolean;
  stopping: boolean;
  turnId: string | null;
  sessionId: string | null;
  agentId: string | null;
  phaseText: string;
  stepCount: number;
  currentTool: string | null;
  toolCalls: string[];
  events: AgentStreamEvent[];
  startedAtMs: number;
  lastActivityAtMs: number;
}

const IDLE_LIVE: LiveBuildState = {
  running: false,
  stopping: false,
  turnId: null,
  sessionId: null,
  agentId: null,
  phaseText: '',
  stepCount: 0,
  currentTool: null,
  toolCalls: [],
  events: [],
  startedAtMs: 0,
  lastActivityAtMs: 0,
};

/**
 * 管理单站多会话聊天列表（新建/切换/删除）、SSE 实时无头构建事件流与防重复提交同步锁。
 */
export function useSiteAgentStream(
  siteKey: string,
  onFileChanged?: () => void,
  onTurnSettled?: () => void,
) {
  const [blueprint, setBlueprint] = useState<SiteBlueprint | null>(null);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState<LiveBuildState>(IDLE_LIVE);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);

  const activeSessionRef = useRef<string | null>(null);
  activeSessionRef.current = activeSessionId;
  const liveRef = useRef<LiveBuildState>(IDLE_LIVE);
  liveRef.current = live;
  const submittingRef = useRef<boolean>(false);
  const stoppingRef = useRef<boolean>(false);
  const deletingSessionRef = useRef<boolean>(false);

  const fileChangedRef = useRef(onFileChanged);
  const turnSettledRef = useRef(onTurnSettled);
  fileChangedRef.current = onFileChanged;
  turnSettledRef.current = onTurnSettled;

  const refreshWorkspace = useCallback(
    async (
      targetSessionId?: string,
      opts?: { silent?: boolean; scope?: 'workspace' | 'session' },
    ) => {
      if (!siteKey) {
        setBlueprint(null);
        setSessions([]);
        setActiveSessionId(null);
        setMessages([]);
        setLive(IDLE_LIVE);
        setLoadingWorkspace(false);
        setLoadingSession(false);
        return;
      }
      const silent = Boolean(opts?.silent);
      const scope = opts?.scope || 'workspace';
      // workspace = global (project switch); session = chat pane only; silent = focus sync
      if (!silent) {
        if (scope === 'session') setLoadingSession(true);
        else setLoadingWorkspace(true);
      }
      try {
        const q = targetSessionId ? `?sessionId=${encodeURIComponent(targetSessionId)}` : '';
        const data = await apiJson<SiteWorkspaceResponse>(
          `/api/sites/${encodeURIComponent(siteKey)}/workspace${q}`,
        );
        // 静默/异步刷新不得冲掉向导里尚未落盘的本地蓝图编辑（如参考站点）
        setBlueprint((prev) => {
          const incoming = data.blueprint;
          if (!prev || !incoming) return incoming;
          if (
            prev.siteKey &&
            incoming.siteKey &&
            prev.siteKey.replace(/_/g, '-') !== incoming.siteKey.replace(/_/g, '-')
          ) {
            return incoming;
          }
          const localT = Date.parse(String(prev.updatedAt || '')) || 0;
          const remoteT = Date.parse(String(incoming.updatedAt || '')) || 0;
          if (localT > remoteT) return prev;
          return incoming;
        });
        setSessions(data.sessions || []);
        setActiveSessionId(data.activeSessionId || null);
        setMessages(data.messages || []);
        if (data.activeTurn?.running) {
          const now = Date.now();
          setLive((prev) => ({
            running: true,
            stopping: prev.stopping,
            turnId: data.activeTurn.turnId || null,
            sessionId: data.activeTurn.sessionId || null,
            agentId: data.activeTurn.agentId || null,
            phaseText: data.activeTurn.phaseText || '正在构建中…',
            stepCount: data.activeTurn.stepCount || 0,
            currentTool: data.activeTurn.currentTool || null,
            toolCalls: [],
            events: data.activeTurn.events || [],
            startedAtMs: prev.startedAtMs || now,
            lastActivityAtMs: now,
          }));
        } else if (!submittingRef.current) {
          setLive(IDLE_LIVE);
        }
      } finally {
        if (!silent) {
          if (scope === 'session') setLoadingSession(false);
          else setLoadingWorkspace(false);
        }
      }
    },
    [siteKey],
  );

  useEffect(() => {
    submittingRef.current = false;
    void refreshWorkspace();
  }, [refreshWorkspace]);

  // Background sync when window refocuses (native DSH/OpenCode sessions) — never show loading
  useEffect(() => {
    if (!siteKey) return undefined;
    let lastAt = 0;
    const syncIfStale = () => {
      const now = Date.now();
      if (now - lastAt < 2500) return;
      lastAt = now;
      void refreshWorkspace(activeSessionRef.current || undefined, { silent: true });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncIfStale();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', syncIfStale);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', syncIfStale);
    };
  }, [siteKey, refreshWorkspace]);

  useEffect(() => {
    if (!siteKey) return undefined;
    const es = new EventSource(`/api/sites/${encodeURIComponent(siteKey)}/stream`);

    es.addEventListener('snapshot', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data);
        if (d.running) {
          const now = Date.now();
          setLive((prev) => ({
            running: true,
            stopping: prev.stopping,
            turnId: d.turnId || null,
            sessionId: d.sessionId || null,
            agentId: d.agentId || null,
            phaseText: d.phaseText || '正在构建中…',
            stepCount: d.stepCount || 0,
            currentTool: d.currentTool || null,
            toolCalls: [],
            events: d.events || [],
            startedAtMs: prev.startedAtMs || now,
            lastActivityAtMs: now,
          }));
        } else if (!submittingRef.current) {
          stoppingRef.current = false;
          setLive(IDLE_LIVE);
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('chat_message', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data) as { sessionId: string; message: ChatMessage };
        if (!activeSessionRef.current || d.sessionId === activeSessionRef.current) {
          setActiveSessionId(d.sessionId);
          setMessages((prev) => (prev.some((m) => m.id === d.message.id) ? prev : [...prev, d.message]));
        }
      } catch {
        // ignore
      }
    });

    es.addEventListener('turn_started', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data);
        const now = Date.now();
        setLive((prev) => ({
          running: true,
          stopping: false,
          turnId: d.turnId || prev.turnId,
          sessionId: d.sessionId || prev.sessionId,
          agentId: d.agentId || prev.agentId,
          phaseText: d.phaseText || '已启动无头 Agent，正在初始化…',
          stepCount: 0,
          currentTool: null,
          toolCalls: [],
          events: prev.turnId === d.turnId ? prev.events : [],
          startedAtMs: d.startedAtMs || prev.startedAtMs || now,
          lastActivityAtMs: now,
        }));
      } catch {
        // ignore
      }
    });

    es.addEventListener('turn_progress', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data);
        const incoming: AgentStreamEvent[] = Array.isArray(d.events) ? d.events : [];
        const now = Date.now();
        setLive((prev) => {
          const seen = new Set(prev.events.map((ev) => ev.seq));
          const merged = [...prev.events];
          for (const ev of incoming) {
            if (!seen.has(ev.seq)) merged.push(ev);
          }
          return {
            ...prev,
            running: true,
            turnId: d.turnId || prev.turnId,
            sessionId: d.sessionId || prev.sessionId,
            phaseText: d.phaseText || prev.phaseText,
            stepCount: d.stepCount ?? prev.stepCount,
            currentTool: d.currentTool ?? null,
            toolCalls: Array.isArray(d.toolCalls) ? d.toolCalls : prev.toolCalls,
            events: merged.slice(-240),
            startedAtMs: prev.startedAtMs || (d.elapsedMs ? now - d.elapsedMs : now),
            lastActivityAtMs: incoming.length > 0 ? now : prev.lastActivityAtMs || now,
          };
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('turn_done', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data);
        if (d.message && (!activeSessionRef.current || d.sessionId === activeSessionRef.current)) {
          const msg = d.message as ChatMessage;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        }
        submittingRef.current = false;
        stoppingRef.current = false;
        setLive(IDLE_LIVE);
        turnSettledRef.current?.();
      } catch {
        // ignore
      }
    });

    es.addEventListener('file_changed', () => {
      fileChangedRef.current?.();
    });

    return () => es.close();
  }, [siteKey]);

  const selectSession = useCallback(
    async (sessionId: string) => {
      setActiveSessionId(sessionId);
      await refreshWorkspace(sessionId, { scope: 'session' });
    },
    [refreshWorkspace],
  );

  /** Gemini 风格新建对话：切回唯一空白新对话态，不产生空占位标签 */
  const startNewChat = useCallback(() => {
    setActiveSessionId(null);
    setMessages([]);
  }, []);

  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!siteKey || deletingSessionRef.current) return;
      deletingSessionRef.current = true;
      setDeletingSessionId(sessionId);
      try {
        const res = await apiJson<{ ok: boolean; remaining: ChatSessionSummary[] }>(
          `/api/sites/${encodeURIComponent(siteKey)}/sessions/${encodeURIComponent(sessionId)}`,
          { method: 'DELETE' },
        );
        const nextList = res.remaining || [];
        setSessions(nextList);
        if (activeSessionRef.current === sessionId) {
          setActiveSessionId(null);
          setMessages([]);
        }
        if (liveRef.current.sessionId === sessionId) {
          stoppingRef.current = false;
          submittingRef.current = false;
          setLive(IDLE_LIVE);
        }
      } finally {
        deletingSessionRef.current = false;
        setDeletingSessionId(null);
      }
    },
    [siteKey],
  );

  const startBuild = useCallback(
    async (params: {
      prompt: string;
      agentId: string;
      modelProvider?: string;
      modelId?: string;
      reasoningEffort?: string;
      sessionId?: string | null;
      forceNewSession?: boolean;
      skipInstallGate?: boolean;
      activePreviewPath?: string;
      pickedElement?: PickedElementInfo | null;
      attachments?: UploadedAttachment[];
      /** 缺省 auto：日常透传；full 才编译短门禁合同（UI 来自 embeds） */
      pipelineMode?: AgentPipelineMode;
      /** blueprint | user_full | pass_through — 缺省由服务端按 pipelineMode 推导 */
      turnKind?: 'blueprint' | 'user_full' | 'pass_through';
    }) => {
      // 同步防重复提交互斥锁：防止请求尚未返回前连点触发多个相同构建任务
      if (!siteKey || submittingRef.current || liveRef.current.running) {
        return null;
      }
      submittingRef.current = true;
      const now = Date.now();
      setLive({
        running: true,
        stopping: false,
        turnId: `pending-${now}`,
        sessionId: params.forceNewSession ? null : (params.sessionId ?? activeSessionRef.current ?? null),
        agentId: params.agentId,
        phaseText: '正在提交指令并连接无头 Agent，请稍候…',
        stepCount: 0,
        currentTool: null,
        toolCalls: [],
        events: [],
        startedAtMs: now,
        lastActivityAtMs: now,
      });

      try {
        const res = await apiJson<{
          ok: boolean;
          turnId: string;
          sessionId: string;
          sessions: ChatSessionSummary[];
          blueprint: SiteBlueprint;
        }>(`/api/sites/${encodeURIComponent(siteKey)}/build`, {
          method: 'POST',
          body: JSON.stringify({
            ...params,
            pipelineMode: params.pipelineMode || 'auto',
            replyLocale:
              typeof navigator !== 'undefined'
                ? navigator.language || (navigator.languages && navigator.languages[0]) || ''
                : '',
            sessionId: params.forceNewSession
              ? undefined
              : (params.sessionId ?? activeSessionRef.current ?? undefined),
          }),
        });
        if (res.blueprint) setBlueprint(res.blueprint);
        if (res.sessions) setSessions(res.sessions);
        if (res.sessionId) setActiveSessionId(res.sessionId);
        return res;
      } catch (err) {
        setLive(IDLE_LIVE);
        throw err;
      } finally {
        submittingRef.current = false;
      }
    },
    [siteKey],
  );

  /** 停止构建（带同步防重复点击锁，等待底层 DSH/OpenCode 真正终止后再恢复交互） */
  const stopBuild = useCallback(async () => {
    if (!siteKey || stoppingRef.current || !liveRef.current.running) return;
    stoppingRef.current = true;
    submittingRef.current = false;
    setLive((prev) => ({
      ...prev,
      stopping: true,
      phaseText: '正在安全停止构建任务并终止底层 Agent，请稍候…',
    }));
    try {
      await apiJson(`/api/sites/${encodeURIComponent(siteKey)}/build-stop`, { method: 'POST' });
      setLive(IDLE_LIVE);
    } catch {
      setLive((prev) => ({ ...prev, stopping: false }));
    } finally {
      stoppingRef.current = false;
    }
  }, [siteKey]);

  return {
    blueprint,
    setBlueprint,
    sessions,
    activeSessionId,
    messages,
    live,
    loadingWorkspace,
    loadingSession,
    deletingSessionId,
    refreshWorkspace,
    selectSession,
    startNewChat,
    deleteSession,
    startBuild,
    stopBuild,
  };
}
