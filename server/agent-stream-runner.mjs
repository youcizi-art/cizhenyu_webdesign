/**
 * 多会话无头 Agent 构建编排与 SSE 实时推送引擎：
 * - 支持每个站点拥有多个独立对话会话（新建、切换、删除），持久化于 .webdesign/sessions.json；
 * - 每轮构建完成后自动生成 Git Checkpoint 快照并挂接到当条助手消息，支持一键版本回退；
 * - 监听站点 src/ 与 seed/ 文件变更，推送 SSE 事件驱动右侧预览热刷新。
 */
import { existsSync, mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cancelSiteAgentTurn,
  getSiteAgentTurnStatus,
  startSiteAgentTurn,
} from './bridge-client.mjs';
import { createSiteCheckpoint } from './checkpoint-manager.mjs';

/** @type {Map<string, Set<import('node:http').ServerResponse>>} */
const sseClients = new Map();

/** @type {Map<string, { turnId: string, sessionId: string, agentId: string, cancelled: boolean, lastSeq: number, startedAt: string, phaseText: string, stepCount: number, currentTool: string | null, events: any[] }>} */
const activeTurns = new Map();

/** @type {Map<string, { watchers: import('node:fs').FSWatcher[], timer: any }>} */
const siteWatchers = new Map();

function sessionsFile(siteDir) {
  return join(siteDir, '.webdesign', 'sessions.json');
}

function legacyHistoryFile(siteDir) {
  return join(siteDir, '.webdesign', 'chat-history.json');
}

function readSessionsStore(siteDir) {
  const file = sessionsFile(siteDir);
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (Array.isArray(parsed?.sessions)) {
        return { sessions: parsed.sessions };
      }
    } catch {
      // fall through
    }
  }
  // 平滑迁移旧版单文件 chat-history.json
  const legacy = legacyHistoryFile(siteDir);
  if (existsSync(legacy)) {
    try {
      const parsed = JSON.parse(readFileSync(legacy, 'utf8'));
      const msgs = Array.isArray(parsed?.messages) ? parsed.messages : [];
      if (msgs.length > 0) {
        const migrated = {
          id: `chat-${Date.now()}`,
          title: String(msgs[0]?.content || '初始建站对话').slice(0, 26),
          agentSessionByEngine: parsed?.sessionIdByAgent || {},
          messages: msgs,
          createdAt: msgs[0]?.createdAt || new Date().toISOString(),
          updatedAt: msgs[msgs.length - 1]?.createdAt || new Date().toISOString(),
        };
        const store = { sessions: [migrated] };
        writeSessionsStore(siteDir, store);
        return store;
      }
    } catch {
      // ignore
    }
  }
  return { sessions: [] };
}

function writeSessionsStore(siteDir, store) {
  const dir = join(siteDir, '.webdesign');
  mkdirSync(dir, { recursive: true });
  writeFileSync(sessionsFile(siteDir), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

export function listSiteSessions(siteDir) {
  const { sessions } = readSessionsStore(siteDir);
  return [...sessions]
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .map((s) => ({
      id: s.id,
      title: s.title || '新对话',
      messageCount: Array.isArray(s.messages) ? s.messages.length : 0,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
}

export function getSiteSessionDetail(siteDir, sessionId) {
  const { sessions } = readSessionsStore(siteDir);
  if (sessionId) {
    const found = sessions.find((s) => s.id === sessionId);
    if (found) return found;
  }
  const sorted = [...sessions].sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
  );
  return sorted[0] || null;
}

export function createSiteSession(siteDir, title = '新对话') {
  const store = readSessionsStore(siteDir);
  const now = new Date().toISOString();
  const sess = {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: String(title || '新对话').trim().slice(0, 40) || '新对话',
    agentSessionByEngine: {},
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  store.sessions.unshift(sess);
  writeSessionsStore(siteDir, store);
  return sess;
}

export function deleteSiteSession(siteDir, sessionId) {
  const store = readSessionsStore(siteDir);
  const before = store.sessions.length;
  store.sessions = store.sessions.filter((s) => s.id !== sessionId);
  writeSessionsStore(siteDir, store);
  return { deleted: before !== store.sessions.length, remaining: listSiteSessions(siteDir) };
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
      // ignore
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

  const active = activeTurns.get(siteKey);
  if (active) {
    res.write(
      `event: snapshot\ndata: ${JSON.stringify({
        running: true,
        turnId: active.turnId,
        sessionId: active.sessionId,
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
    if (set.size === 0) sseClients.delete(siteKey);
    releaseSiteFileWatcherIfIdle(siteKey);
  });
}

export function getActiveTurnSnapshot(siteKey) {
  const cur = activeTurns.get(siteKey);
  if (!cur) return { running: false };
  return {
    running: true,
    turnId: cur.turnId,
    sessionId: cur.sessionId,
    agentId: cur.agentId,
    phaseText: cur.phaseText,
    stepCount: cur.stepCount,
    currentTool: cur.currentTool,
    events: cur.events,
  };
}

/**
 * 在指定会话中启动无头 Agent 构建/改站回合，并后台推送 SSE、自动打 Git 快照。
 */
export async function startHeadlessBuildTurn({
  siteKey,
  siteDir,
  sessionId,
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

  const store = readSessionsStore(siteDir);
  let targetSess = sessionId ? store.sessions.find((s) => s.id === sessionId) : null;
  if (!targetSess) {
    const autoTitle = displayPrompt.replace(/\s+/g, ' ').trim().slice(0, 26) || '站点构建对话';
    targetSess = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: autoTitle,
      agentSessionByEngine: {},
      messages: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.sessions.unshift(targetSess);
  } else if (targetSess.messages.length === 0 && targetSess.title === '新对话') {
    targetSess.title = displayPrompt.replace(/\s+/g, ' ').trim().slice(0, 26) || '新对话';
  }

  // 构建前打一次起始基线快照，保障首轮也可回退
  createSiteCheckpoint(siteDir, `before: ${displayPrompt.slice(0, 40)}`);

  const priorEngineSessionId = targetSess.agentSessionByEngine?.[agentId] || '';
  const userMsg = {
    id: `u-${Date.now()}`,
    role: 'user',
    content: displayPrompt,
    createdAt: new Date().toISOString(),
  };
  targetSess.messages.push(userMsg);
  targetSess.updatedAt = userMsg.createdAt;
  writeSessionsStore(siteDir, store);

  broadcastSiteEvent(siteKey, 'chat_message', { sessionId: targetSess.id, message: userMsg });

  const started = await startSiteAgentTurn({
    siteKey,
    workspacePath: siteDir,
    agentId,
    prompt: compiledPrompt,
    sessionId: priorEngineSessionId || undefined,
    title: `WebDesign · ${siteKey} · ${targetSess.title}`,
    toolIds,
    skillDirs,
  });

  const turnId = started.turnId;
  const runState = {
    turnId,
    sessionId: targetSess.id,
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
    sessionId: targetSess.id,
    agentId,
    phaseText: runState.phaseText,
  });

  void pollTurnLoop({
    siteKey,
    siteDir,
    chatSessionId: targetSess.id,
    turnId,
    agentId,
    displayPrompt,
    runState,
    onCompleted,
  });

  return { turnId, sessionId: targetSess.id, agentId, userMessage: userMsg };
}

function appendAssistantMessage(siteDir, chatSessionId, engineSessionId, agentId, assistantMsg) {
  const store = readSessionsStore(siteDir);
  const sess = store.sessions.find((s) => s.id === chatSessionId);
  if (!sess) return;
  if (engineSessionId) {
    sess.agentSessionByEngine = sess.agentSessionByEngine || {};
    sess.agentSessionByEngine[agentId] = engineSessionId;
  }
  sess.messages.push(assistantMsg);
  sess.updatedAt = assistantMsg.createdAt;
  writeSessionsStore(siteDir, store);
}

async function pollTurnLoop({
  siteKey,
  siteDir,
  chatSessionId,
  turnId,
  agentId,
  displayPrompt,
  runState,
  onCompleted,
}) {
  let consecutiveErrors = 0;
  let latestEngineSid = '';
  try {
    while (activeTurns.get(siteKey)?.turnId === turnId) {
      let status;
      try {
        status = await getSiteAgentTurnStatus(turnId, runState.lastSeq);
        consecutiveErrors = 0;
      } catch (err) {
        consecutiveErrors += 1;
        if (consecutiveErrors >= 8) throw err;
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }

      if (status.sessionId) latestEngineSid = status.sessionId;
      runState.phaseText = status.phaseText || runState.phaseText;
      runState.stepCount = status.stepCount ?? runState.stepCount;
      runState.currentTool = status.currentTool ?? null;

      const incoming = Array.isArray(status.events) ? status.events : [];
      if (incoming.length > 0) {
        for (const ev of incoming) {
          runState.events.push(ev);
          if (ev.seq > runState.lastSeq) runState.lastSeq = ev.seq;
        }
        if (runState.events.length > 300) runState.events = runState.events.slice(-300);
        broadcastSiteEvent(siteKey, 'turn_progress', {
          turnId,
          sessionId: chatSessionId,
          phaseText: runState.phaseText,
          stepCount: runState.stepCount,
          currentTool: runState.currentTool,
          toolCalls: status.toolCalls || [],
          events: incoming,
        });
      }

      if (status.done) {
        const checkpoint = status.runOk
          ? createSiteCheckpoint(siteDir, displayPrompt.slice(0, 50))
          : null;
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
          checkpointHash: checkpoint?.hash || null,
          createdAt: new Date().toISOString(),
        };
        appendAssistantMessage(siteDir, chatSessionId, latestEngineSid, agentId, assistantMsg);

        activeTurns.delete(siteKey);
        broadcastSiteEvent(siteKey, 'turn_done', {
          turnId,
          sessionId: chatSessionId,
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
    const errMsg = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      agentId,
      status: 'failed',
      ok: false,
      content: `构建连接中断：${msg}`,
      error: msg,
      steps: runState.events.slice(-60),
      checkpointHash: null,
      createdAt: new Date().toISOString(),
    };
    appendAssistantMessage(siteDir, chatSessionId, latestEngineSid, agentId, errMsg);
    broadcastSiteEvent(siteKey, 'turn_done', {
      turnId,
      sessionId: chatSessionId,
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
