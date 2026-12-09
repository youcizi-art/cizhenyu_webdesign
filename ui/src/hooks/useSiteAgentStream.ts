import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AgentStreamEvent,
  ChatMessage,
  SiteBlueprint,
  SiteWorkspaceResponse,
  UploadedAttachment,
} from '../types/studio';
import { apiJson } from './useSitesWorkspace';

export interface LiveBuildState {
  running: boolean;
  turnId: string | null;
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
  agentId: null,
  phaseText: '',
  stepCount: 0,
  currentTool: null,
  toolCalls: [],
  events: [],
};

/**
 * 订阅指定站点的无头 Agent 构建 SSE 事件流、持久化对话记录与文件变更热刷信号。
 */
export function useSiteAgentStream(
  siteKey: string,
  onFileChanged?: () => void,
  onTurnSettled?: () => void,
) {
  const [blueprint, setBlueprint] = useState<SiteBlueprint | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [live, setLive] = useState<LiveBuildState>(IDLE_LIVE);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const fileChangedRef = useRef(onFileChanged);
  const turnSettledRef = useRef(onTurnSettled);
  fileChangedRef.current = onFileChanged;
  turnSettledRef.current = onTurnSettled;

  const refreshWorkspace = useCallback(async () => {
    if (!siteKey) {
      setBlueprint(null);
      setMessages([]);
      setLive(IDLE_LIVE);
      return;
    }
    setLoadingWorkspace(true);
    try {
      const data = await apiJson<SiteWorkspaceResponse>(
        `/api/sites/${encodeURIComponent(siteKey)}/workspace`,
      );
      setBlueprint(data.blueprint);
      setMessages(data.messages || []);
      if (data.activeTurn?.running) {
        setLive({
          running: true,
          turnId: data.activeTurn.turnId || null,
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
  }, [siteKey]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  // 建立 SSE 长连接监听实时构建事件与文件变更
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
        const msg = JSON.parse((e as MessageEvent).data) as ChatMessage;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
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
        if (d.message) {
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

    return () => {
      es.close();
    };
  }, [siteKey]);

  const startBuild = useCallback(
    async (params: {
      prompt: string;
      agentId: string;
      blueprint?: SiteBlueprint;
      isInitialBuild?: boolean;
      activePreviewPath?: string;
      attachments?: UploadedAttachment[];
    }) => {
      if (!siteKey) return null;
      const res = await apiJson<{ ok: boolean; turnId: string; blueprint: SiteBlueprint }>(
        `/api/sites/${encodeURIComponent(siteKey)}/build`,
        {
          method: 'POST',
          body: JSON.stringify(params),
        },
      );
      if (res.blueprint) {
        setBlueprint(res.blueprint);
      }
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
    messages,
    live,
    loadingWorkspace,
    refreshWorkspace,
    startBuild,
    stopBuild,
  };
}
