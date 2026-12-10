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
};

/**
 * 管理单站多会话聊天列表（新建/切换/删除）、SSE 实时无头构建事件流与文件变更热刷。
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
          });
        } else {
          setLive(IDLE_LIVE);
        }
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [siteKey],
  );

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  useEffect(() => {
    if (!siteKey) return undefined;
    const es = new EventSource(`/api/sites/${encodeURIComponent(siteKey)}/stream`);

    es.addEventListener('snapshot', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data);
        if (d.running) {
          setLive({
            running: true,
            turnId: d.turnId || null,
            sessionId: d.sessionId || null,
            agentId: d.agentId || null,
            phaseText: d.phaseText || '正在构建中…',
            stepCount: d.stepCount || 0,
            currentTool: d.currentTool || null,
            toolCalls: [],
            events: d.events || [],
          });
        } else {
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
        setLive({
          running: true,
          turnId: d.turnId || null,
          sessionId: d.sessionId || null,
          agentId: d.agentId || null,
          phaseText: d.phaseText || '已启动无头 Agent…',
          stepCount: 0,
          currentTool: null,
          toolCalls: [],
          events: [],
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('turn_progress', (e) => {
      try {
        const d = JSON.parse((e as MessageEvent).data);
        const incoming: AgentStreamEvent[] = Array.isArray(d.events) ? d.events : [];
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

  const createSession = useCallback(
    async (title = '新对话') => {
      if (!siteKey) return null;
      const res = await apiJson<{
        ok: boolean;
        session: { id: string };
        sessions: ChatSessionSummary[];
      }>(`/api/sites/${encodeURIComponent(siteKey)}/sessions`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
      setSessions(res.sessions || []);
      setActiveSessionId(res.session.id);
      setMessages([]);
      return res.session.id;
    },
    [siteKey],
  );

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
        const nextId = nextList[0]?.id || null;
        setActiveSessionId(nextId);
        if (nextId) await refreshWorkspace(nextId);
        else setMessages([]);
      }
    },
    [siteKey, refreshWorkspace],
  );

  const startBuild = useCallback(
    async (params: {
      prompt: string;
      agentId: string;
      sessionId?: string | null;
      activePreviewPath?: string;
      pickedElement?: PickedElementInfo | null;
      attachments?: UploadedAttachment[];
    }) => {
      if (!siteKey) return null;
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
          sessionId: params.sessionId ?? activeSessionRef.current ?? undefined,
        }),
      });
      if (res.blueprint) setBlueprint(res.blueprint);
      if (res.sessions) setSessions(res.sessions);
      if (res.sessionId) setActiveSessionId(res.sessionId);
      return res;
    },
    [siteKey],
  );

  const stopBuild = useCallback(async () => {
    if (!siteKey) return;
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
    createSession,
    deleteSession,
    startBuild,
    stopBuild,
  };
}
