/**
 * 站点无头 Agent 构建会话编排与 SSE 实时推送引擎：
 * - 持久化每个站点的聊天记录与 sessionId（.webdesign/chat-history.json）；
 * - 启动 Deploy Bridge 无头回合（dsh RPC / opencode CLI），持续拉取增量事件并推送给 SSE 订阅端；
 * - 监听站点 src/ 与 seed/ 目录文件变更，触发前端预览画布热刷新提示。
 */
import { existsSync, mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cancelSiteAgentTurn,
  getSiteAgentTurnStatus,
  startSiteAgentTurn,
} from './bridge-client.mjs';

/** @type {Map<string, Set<import('node:http').ServerResponse>>} */
const sseClients = new Map();

/** @type {Map<string, { turnId: string, agentId: string, cancelled: boolean, lastSeq: number, startedAt: string, phaseText: string, stepCount: number, currentTool: string | null, events: any[] }>} */
const activeTurns = new Map();

/** @type {Map<string, { watchers: import('node:fs').FSWatcher[], timer: any }>} */
const siteWatchers = new Map();

function historyFile(siteDir) {
  return join(siteDir, '.webdesign', 'chat-history.json');
}

export function readSiteChatHistory(siteDir) {
  const file = historyFile(siteDir);
  if (!existsSync(file)) {
    return { sessionIdByAgent: {}, messages: [] };
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return {
      sessionIdByAgent: parsed?.sessionIdByAgent || {},
      messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
    };
  } catch {
    return { sessionIdByAgent: {}, messages: [] };
  }
}

export function writeSiteChatHistory(siteDir, data) {
  const dir = join(siteDir, '.webdesign');
  mkdirSync(dir, { recursive: true });
  writeFileSync(historyFile(siteDir), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export function broadcastSiteEvent(siteKey, eventName, payload) {
  const clients = sseClients.get(siteKey);
  if (!clients || clients.size === 0) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of [...clients]) {
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
}

function ensureSiteFileWatcher(siteKey, siteDir) {
  if (siteWatchers.has(siteKey)) return;
  const watchers = [];
  const state = { watchers, timer: null };

  const triggerReload = (relFolder, filename) => {
    if (!filename) return;
    const clean = String(filename).replace(/\\/g, '/');
    if (clean.includes('node_modules') || clean.startsWith('.')) return;
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      broadcastSiteEvent(siteKey, 'file_changed', {
        siteKey,
        file: `${relFolder}/${clean}`,
        timestamp: new Date().toISOString(),
      });
    }, 350);
  };

  for (const sub of ['src', 'seed']) {
    const target = join(siteDir, sub);
    if (!existsSync(target)) continue;
    try {
      const w = watch(target, { recursive: true }, (_ev, fname) => triggerReload(sub, fname));
      w.on('error', () => {});
      watchers.push(w);
    } catch {
      // 平台不支持 recursive watch 时忽略，依赖 Astro 原生 HMR 与 Turn 结束刷新
    }
  }
  siteWatchers.set(siteKey, state);
}

function releaseSiteFileWatcherIfIdle(siteKey) {
  const clients = sseClients.get(siteKey);
  if (clients && clients.size > 0) return;
  const entry = siteWatchers.get(siteKey);
  if (!entry) return;
  if (entry.timer) clearTimeout(entry.timer);
  for (const w of entry.watchers) {
    try {
      w.close();
    } catch {
      // ignore
    }
  }
  siteWatchers.delete(siteKey);
}

export function attachSiteSseClient(siteKey, siteDir, req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });
  res.write(': connected\n\n');

  let set = sseClients.get(siteKey);
  if (!set) {
    set = new Set();
    sseClients.set(siteKey, set);
  }
  set.add(res);
  ensureSiteFileWatcher(siteKey, siteDir);

  // 连接建立时立即同步当前活跃运行快照
  const active = activeTurns.get(siteKey);
  if (active) {
    res.write(
      `event: snapshot\ndata: ${JSON.stringify({
        running: true,
        turnId: active.turnId,
        agentId: active.agentId,
        phaseText: active.phaseText,
        stepCount: active.stepCount,
        currentTool: active.currentTool,
        events: active.events,
      })}\n\n`,
    );
  } else {
    res.write(`event: snapshot\ndata: ${JSON.stringify({ running: false })}\n\n`);
  }

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 15000);

  req.on('close', () => {
    clearInterval(keepAlive);
    set.delete(res);
    if (set.size === 0) {
      sseClients.delete(siteKey);
    }
    releaseSiteFileWatcherIfIdle(siteKey);
  });
}

export function getActiveTurnSnapshot(siteKey) {
  const cur = activeTurns.get(siteKey);
  if (!cur) return { running: false };
  return {
    running: true,
    turnId: cur.turnId,
    agentId: cur.agentId,
    phaseText: cur.phaseText,
    stepCount: cur.stepCount,
    currentTool: cur.currentTool,
    events: cur.events,
  };
}

/**
 * 启动无头 Agent 构建/修改回合，并后台持续轮询推送 SSE，结束后落盘聊天记录。
 */
export async function startHeadlessBuildTurn({
  siteKey,
  siteDir,
  agentId,
  displayPrompt,
  compiledPrompt,
  toolIds,
  skillDirs,
  onCompleted,
}) {
  if (activeTurns.has(siteKey)) {
    throw new Error('当前站点已有构建任务正在运行，请等待完成或先点击停止');
  }

  const history = readSiteChatHistory(siteDir);
  const priorSessionId = history.sessionIdByAgent?.[agentId] || '';

  const userMsg = {
    id: `u-${Date.now()}`,
    role: 'user',
    content: displayPrompt,
    createdAt: new Date().toISOString(),
  };
  history.messages.push(userMsg);
  writeSiteChatHistory(siteDir, history);
  broadcastSiteEvent(siteKey, 'chat_message', userMsg);

  const started = await startSiteAgentTurn({
    siteKey,
    workspacePath: siteDir,
    agentId,
    prompt: compiledPrompt,
    sessionId: priorSessionId || undefined,
    title: `WebDesign · ${siteKey}`,
    toolIds,
    skillDirs,
  });

  const turnId = started.turnId;
  const runState = {
    turnId,
    agentId,
    cancelled: false,
    lastSeq: 0,
    startedAt: new Date().toISOString(),
    phaseText: '已连接无头 Agent，正在初始化站点构建…',
    stepCount: 0,
    currentTool: null,
    events: [],
  };
  activeTurns.set(siteKey, runState);

  broadcastSiteEvent(siteKey, 'turn_started', {
    turnId,
    agentId,
    phaseText: runState.phaseText,
  });

  // 后台异步轮询 Deploy Bridge 状态并广播给 SSE
  void pollTurnLoop({
    siteKey,
    siteDir,
    turnId,
    agentId,
    runState,
    onCompleted,
  });

  return { turnId, agentId, userMessage: userMsg };
}

async function pollTurnLoop({ siteKey, siteDir, turnId, agentId, runState, onCompleted }) {
  let consecutiveErrors = 0;
  try {
    while (activeTurns.get(siteKey)?.turnId === turnId) {
      let status;
      try {
        status = await getSiteAgentTurnStatus(turnId, runState.lastSeq);
        consecutiveErrors = 0;
      } catch (err) {
        consecutiveErrors += 1;
        if (consecutiveErrors >= 8) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }

      if (status.sessionId) {
        const hist = readSiteChatHistory(siteDir);
        if (hist.sessionIdByAgent[agentId] !== status.sessionId) {
          hist.sessionIdByAgent[agentId] = status.sessionId;
          writeSiteChatHistory(siteDir, hist);
        }
      }

      runState.phaseText = status.phaseText || runState.phaseText;
      runState.stepCount = status.stepCount ?? runState.stepCount;
      runState.currentTool = status.currentTool ?? null;

      const incoming = Array.isArray(status.events) ? status.events : [];
      if (incoming.length > 0) {
        for (const ev of incoming) {
          runState.events.push(ev);
          if (ev.seq > runState.lastSeq) runState.lastSeq = ev.seq;
        }
        if (runState.events.length > 300) {
          runState.events = runState.events.slice(-300);
        }
        broadcastSiteEvent(siteKey, 'turn_progress', {
          turnId,
          phaseText: runState.phaseText,
          stepCount: runState.stepCount,
          currentTool: runState.currentTool,
          toolCalls: status.toolCalls || [],
          events: incoming,
        });
      }

      if (status.done) {
        const hist = readSiteChatHistory(siteDir);
        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          agentId,
          status: status.status,
          ok: Boolean(status.runOk),
          content:
            (status.finalAnswer || '').trim() ||
            (status.runOk ? '已完成本轮站点构建与代码更新。' : status.error || status.phaseText),
          error: status.error || null,
          steps: runState.events.slice(-60),
          toolCalls: status.toolCalls || [],
          createdAt: new Date().toISOString(),
        };
        hist.messages.push(assistantMsg);
        writeSiteChatHistory(siteDir, hist);

        activeTurns.delete(siteKey);
        broadcastSiteEvent(siteKey, 'turn_done', {
          turnId,
          status: status.status,
          ok: Boolean(status.runOk),
          error: status.error || null,
          message: assistantMsg,
        });
        if (onCompleted) {
          void Promise.resolve(onCompleted(Boolean(status.runOk))).catch(() => {});
        }
        return;
      }

      await new Promise((r) => setTimeout(r, 650));
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    activeTurns.delete(siteKey);
    const hist = readSiteChatHistory(siteDir);
    const errMsg = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      agentId,
      status: 'failed',
      ok: false,
      content: `构建连接中断：${msg}`,
      error: msg,
      steps: runState.events.slice(-60),
      createdAt: new Date().toISOString(),
    };
    hist.messages.push(errMsg);
    writeSiteChatHistory(siteDir, hist);
    broadcastSiteEvent(siteKey, 'turn_done', {
      turnId,
      status: 'failed',
      ok: false,
      error: msg,
      message: errMsg,
    });
  }
}

export async function stopHeadlessBuildTurn(siteKey) {
  const cur = activeTurns.get(siteKey);
  if (!cur) return { ok: true, stopped: false };
  cur.cancelled = true;
  await cancelSiteAgentTurn(cur.turnId);
  return { ok: true, stopped: true, turnId: cur.turnId };
}
