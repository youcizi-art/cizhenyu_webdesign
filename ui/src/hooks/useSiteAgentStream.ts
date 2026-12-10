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
import { apiJson } from './useSitesWorkspace';

export interface LiveBuildState {
  running: boolean;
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

  const activeSessionRef = useRef<string | null>(null);
  activeSessionRef.current = activeSessionId;
  const liveRef = useRef<LiveBuildState>(IDLE_LIVE);
  liveRef.current = live;
  const submittingRef = useRef<boolean>(false);

  const fileChangedRef = useRef(onFileChanged);
  const turnSettledRef = useRef(onTurnSettled);
  fileChangedRef.current = onFileChanged;
  turnSettledRef.current = onTurnSettled;

  const refreshWorkspace = useCallback(
    async (targetSessionId?: string) => {
      if (!siteKey) {
        setBlueprint(null);
        setSessions([]);
        setActiveSessionId(null);
        setMessages([]);
        setLive(IDLE_LIVE);
        return;
      }
      setLoadingWorkspace(true);
      try {
        const q = targetSessionId ? `?sessionId=${encodeURIComponent(targetSessionId)}` : '';
        const data = await apiJson<SiteWorkspaceResponse>(
          `/api/sites/${encodeURIComponent(siteKey)}/workspace${q}`,
        );
        setBlueprint(data.blueprint);
        setSessions(data.sessions || []);
        setActiveSessionId(data.activeSessionId || null);
        setMessages(data.messages || []);
        if (data.activeTurn?.running) {
          const now = Date.now();
          setLive({
            running: true,
            turnId: data.activeTurn.turnId || null,
            sessionId: data.activeTurn.sessionId || null,
            agentId: data.activeTurn.agentId || null,
            phaseText: data.activeTurn.phaseText || '正在构建中…',
            stepCount: data.activeTurn.stepCount || 0,
            currentTool: data.activeTurn.currentTool || null,
            toolCalls: [],
            events: data.activeTurn.events || [],
            startedAtMs: now,
            lastActivityAtMs: now,
          });
        } else if (!submittingRef.current) {
          setLive(IDLE_LIVE);
        }
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [siteKey],
  );

  useEffect(() => {
    submittingRef.current = false;
    void refreshWorkspace();
  }, [refreshWorkspace]);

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
      await refreshWorkspace(sessionId);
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
      if (!siteKey) return;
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
    },
    [siteKey],
  );

  const startBuild = useCallback(
    async (params: {
      prompt: string;
      agentId: string;
      sessionId?: string | null;
      forceNewSession?: boolean;
      activePreviewPath?: string;
      pickedElement?: PickedElementInfo | null;
      attachments?: UploadedAttachment[];
    }) => {
      // 同步防重复提交互斥锁：防止请求尚未返回前连点触发多个相同构建任务
      if (!siteKey || submittingRef.current || liveRef.current.running) {
        return null;
      }
      submittingRef.current = true;
      const now = Date.now();
      setLive({
        running: true,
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

  const stopBuild = useCallback(async () => {
    if (!siteKey) return;
    submittingRef.current = false;
    await apiJson(`/api/sites/${encodeURIComponent(siteKey)}/build-stop`, { method: 'POST' });
    setLive(IDLE_LIVE);
  }, [siteKey]);

  return {
    blueprint,
    setBlueprint,
    sessions,
    activeSessionId,
    messages,
    live,
    loadingWorkspace,
    refreshWorkspace,
    selectSession,
    startNewChat,
    deleteSession,
    startBuild,
    stopBuild,
  };
}
