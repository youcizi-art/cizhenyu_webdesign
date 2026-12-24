/**
 * 多会话无头 Agent 构建编排与 SSE 实时推送引擎：
 * - 实时落盘底层 DSH/OpenCode sessionId，确保运行中途停止或删除会话都能精准终止并彻底清理；
 * - 原子占坑防止并发重复启动相同构建任务；防重停止锁防止连点取消；
 * - 每轮构建完成后自动生成 Git Checkpoint 快照；监听站点 src/ 与 seed/ 文件变更推送实时进展。
 */
import { existsSync } from 'node:fs';
import {
  cancelSiteAgentTurn,
  deleteSiteAgentSession,
  getSiteAgentTurnStatus,
  startSiteAgentTurn,
} from './bridge-client.mjs';
import { createSiteCheckpoint } from './checkpoint-manager.mjs';
import {
  appendAssistantMessage,
  getSiteSessionDetail,
  listSiteSessions,
  persistEngineSessionId,
  readSessionsStore,
  writeSessionsStore,
} from './session-store.mjs';
import { closeSiteFileWatcher, ensureSiteFileWatcher } from './site-file-watcher.mjs';

export { getSiteSessionDetail, listSiteSessions };

/**
 * 重命名单条历史会话标题。
 */
export function renameSiteSession(siteDir, sessionId, nextTitle) {
  const cleanTitle = String(nextTitle || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!cleanTitle) throw new Error('会话标题不能为空');
  const store = readSessionsStore(siteDir);
  const target = store.sessions.find((s) => s.id === sessionId);
  if (!target) throw new Error('未找到目标会话');
  target.title = cleanTitle;
  target.updatedAt = new Date().toISOString();
  writeSessionsStore(siteDir, store);
  return { ok: true, sessionId, title: cleanTitle, sessions: listSiteSessions(siteDir) };
}

/** 检测模型是否将工具调用以纯文本伪造输出而未触发真实 Tool Calling */
function looksLikePseudoToolCall(text) {
  const s = String(text || '');
  return /\[(?:edit|write|read|bash|skill|webdesign_[a-z0-9_]+)\s*\(/i.test(s);
}

/** @type {Map<string, Set<import('node:http').ServerResponse>>} */
const sseClients = new Map();

/** @type {Map<string, any>} */
const activeTurns = new Map();

/** 正在执行物理删除的站点集合，用于拦截删除期间 EventSource 自动重连重新挂载 fs.watch 句柄 */
const deletingSites = new Set();

export function isSiteDeleting(siteKey) {
  return deletingSites.has(siteKey);
}

export function markSiteDeleting(siteKey) {
  if (siteKey) deletingSites.add(siteKey);
}

export function unmarkSiteDeleting(siteKey) {
  if (siteKey) deletingSites.delete(siteKey);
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

/**
 * 删除单条聊天记录：
 * 1. 若该对话正在运行，先强制中止当前无头构建任务并同步等待底层 DSH/OpenCode 停止（防止后台继续消耗 Token）；
 * 2. 合并已落盘及运行态捕获的底层引擎 sessionId，并携带 workspacePath+title 兜底彻底清除底层会话。
 */
export async function deleteSiteSession(siteKey, siteDir, sessionId) {
  const purgeTargets = new Map(); // key: `${agentId}::${sid}`
  const addTarget = (agentId, sid) => {
    const a = String(agentId || '').trim() || 'dsh_agent';
    const s = String(sid || '').trim();
    purgeTargets.set(`${a}::${s}`, { agentId: a, sessionId: s });
  };

  // 1. 若该会话正处于活跃运行状态，必须先同步停止底层任务
  const cur = activeTurns.get(siteKey);
  if (cur && (cur.sessionId === sessionId || !cur.sessionId)) {
    cur.cancelled = true;
    const turnId = cur.turnId;
    if (cur.engineSessionId) {
      addTarget(cur.agentId, cur.engineSessionId);
    }
    if (turnId && !String(turnId).startsWith('pending-')) {
      const snap = await getSiteAgentTurnStatus(turnId, cur.lastSeq || 0).catch(() => null);
      if (snap?.sessionId) {
        cur.engineSessionId = snap.sessionId;
        addTarget(cur.agentId, snap.sessionId);
      }
      await cancelSiteAgentTurn(turnId).catch(() => {});
    }
    activeTurns.delete(siteKey);
    broadcastSiteEvent(siteKey, 'turn_done', {
      turnId: cur.turnId,
      sessionId,
      status: 'cancelled',
      ok: false,
      error: null,
      message: null,
    });
  }

  // 2. 读取本地记录并汇总所有需清除的底层会话 ID
  const store = readSessionsStore(siteDir);
  const target = store.sessions.find((s) => s.id === sessionId);
  if (target?.agentSessionByEngine && typeof target.agentSessionByEngine === 'object') {
    for (const [agentId, engineSid] of Object.entries(target.agentSessionByEngine)) {
      if (String(engineSid || '').trim()) {
        addTarget(agentId, engineSid);
      }
    }
  }
  // 兼容旧版未落盘 sessionId 的历史记录：按 workspacePath + title 交由 Rust Bridge 兜底匹配清除
  if (purgeTargets.size === 0 && target) {
    addTarget(target.agentId || 'dsh_agent', '');
  }

  const agentPurgeResults = [];
  for (const item of purgeTargets.values()) {
    try {
      const res = await deleteSiteAgentSession(item.agentId, item.sessionId, {
        workspacePath: siteDir,
        title: target?.title ? `WebDesign · ${siteKey} · ${target.title}` : '',
      });
      agentPurgeResults.push({
        agentId: item.agentId,
        sessionId: item.sessionId,
        deleted: Boolean(res?.deleted),
      });
    } catch (err) {
      agentPurgeResults.push({
        agentId: item.agentId,
        sessionId: item.sessionId,
        deleted: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const before = store.sessions.length;
  store.sessions = store.sessions.filter((s) => s.id !== sessionId);
  writeSessionsStore(siteDir, store);
  return {
    deleted: before !== store.sessions.length,
    agentPurgeResults,
    remaining: listSiteSessions(siteDir),
  };
}

/**
 * 删除站点前释放该站点的所有 SSE 连接、fs.watch 目录句柄，并中止活跃构建任务与彻底清理底层关联会话。
 */
export async function releaseSiteResourcesBeforeDelete(siteKey, siteDir) {
  // NOTE: 先标记删除中，阻断前端 EventSource 在 res.end() 后立刻自动重连导致 fs.watch 重新占用目录
  deletingSites.add(siteKey);
  const cur = activeTurns.get(siteKey);
  if (cur) {
    cur.cancelled = true;
    activeTurns.delete(siteKey);
    if (cur.turnId && !String(cur.turnId).startsWith('pending-')) {
      const snap = await getSiteAgentTurnStatus(cur.turnId, cur.lastSeq || 0).catch(() => null);
      if (snap?.sessionId && cur.sessionId) {
        persistEngineSessionId(siteDir, cur.sessionId, cur.agentId, snap.sessionId);
      }
      await cancelSiteAgentTurn(cur.turnId).catch(() => {});
    }
  }

  const clients = sseClients.get(siteKey);
  if (clients) {
    for (const res of [...clients]) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.delete(siteKey);
  }
  closeSiteFileWatcher(siteKey);

  if (siteDir && existsSync(siteDir)) {
    const store = readSessionsStore(siteDir);
    for (const sess of store.sessions) {
      const entries = Object.entries(sess.agentSessionByEngine || {});
      if (entries.length > 0) {
        for (const [agentId, engineSid] of entries) {
          if (engineSid) {
            await deleteSiteAgentSession(agentId, String(engineSid), {
              workspacePath: siteDir,
              title: sess.title ? `WebDesign · ${siteKey} · ${sess.title}` : '',
            }).catch(() => {});
          }
        }
      } else {
        await deleteSiteAgentSession(sess.agentId || 'dsh_agent', '', {
          workspacePath: siteDir,
          title: sess.title ? `WebDesign · ${siteKey} · ${sess.title}` : '',
        }).catch(() => {});
      }
    }
  }
}

function bindSiteWatcher(siteKey, siteDir) {
  if (deletingSites.has(siteKey)) return;
  ensureSiteFileWatcher(siteKey, siteDir, (relFile) => {
    const nowIso = new Date().toISOString();
    broadcastSiteEvent(siteKey, 'file_changed', { siteKey, file: relFile, timestamp: nowIso });
    const active = activeTurns.get(siteKey);
    if (active && !active.cancelled) {
      active.localSeq = (active.localSeq || 100000) + 1;
      const fileEv = {
        seq: active.localSeq,
        kind: 'tool_result',
        title: `已更新文件 ${relFile}`,
        detail: '右侧实时预览将自动同步最新页面改动',
        status: 'success',
        timestamp: nowIso,
      };
      active.events.push(fileEv);
      if (active.events.length > 300) active.events = active.events.slice(-300);
      broadcastSiteEvent(siteKey, 'turn_progress', {
        turnId: active.turnId,
        sessionId: active.sessionId,
        phaseText: `正在更新工程文件：${relFile}`,
        stepCount: active.stepCount,
        currentTool: active.currentTool,
        elapsedMs: Date.now() - active.startedAtMs,
        events: [fileEv],
      });
    }
  });
}

function releaseSiteFileWatcherIfIdle(siteKey) {
  const clients = sseClients.get(siteKey);
  if (clients && clients.size > 0) return;
  closeSiteFileWatcher(siteKey);
}

export function attachSiteSseClient(siteKey, siteDir, req, res) {
  if (deletingSites.has(siteKey)) {
    // 返回 410 Gone 让浏览器 EventSource 立即停止自动重连，避免删除目录期间反复挂载句柄
    res.writeHead(410, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify({ ok: false, error: '站点正在删除中' }));
    return;
  }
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
  bindSiteWatcher(siteKey, siteDir);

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
    pipelineMode: cur.pipelineMode || 'auto',
    phaseText: cur.phaseText,
    stepCount: cur.stepCount,
    currentTool: cur.currentTool,
    events: cur.events,
  };
}

/**
 * 在指定会话中启动无头 Agent 构建/改站回合，并后台推送 SSE、实时落盘 engineSessionId 与自动打 Git 快照。
 */
export async function startHeadlessBuildTurn({
  siteKey,
  siteDir,
  sessionId,
  agentId,
  modelProvider,
  modelId,
  reasoningEffort,
  displayPrompt,
  compiledPrompt,
  pipelineMode = 'auto',
  toolIds,
  skillDirs,
  onCompleted,
}) {
  if (activeTurns.has(siteKey)) {
    throw new Error('当前站点已有构建任务正在运行，请等待完成或先点击停止');
  }

  const startedAtMs = Date.now();
  const placeholderTurnId = `pending-${startedAtMs}`;
  const normalizedPipeline =
    pipelineMode === 'full' || pipelineMode === 'light' || pipelineMode === 'auto'
      ? pipelineMode
      : 'auto';
  const runState = {
    turnId: placeholderTurnId,
    siteDir,
    sessionId: '',
    engineSessionId: '',
    agentId,
    pipelineMode: normalizedPipeline,
    cancelled: false,
    stopPromise: null,
    lastSeq: 0,
    localSeq: 100000,
    startedAt: new Date(startedAtMs).toISOString(),
    startedAtMs,
    phaseText: '正在准备站点工作区与注入 Skills/MCP，请稍候…',
    stepCount: 0,
    currentTool: null,
    events: [],
  };
  activeTurns.set(siteKey, runState);

  try {
    const store = readSessionsStore(siteDir);
    let targetSess = sessionId ? store.sessions.find((s) => s.id === sessionId) : null;
    if (targetSess && targetSess.agentId && targetSess.agentId !== agentId) {
      targetSess = null;
    }
    if (!targetSess) {
      const autoTitle = displayPrompt.replace(/\s+/g, ' ').trim().slice(0, 26) || '站点构建对话';
      targetSess = {
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: autoTitle,
        agentId,
        origin: 'webdesign',
        agentSessionByEngine: {},
        messages: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      store.sessions.unshift(targetSess);
    } else if (!targetSess.agentId) {
      targetSess.agentId = agentId;
    }

    runState.sessionId = targetSess.id;
    const preCheckpoint = createSiteCheckpoint(siteDir, `before: ${displayPrompt.slice(0, 40)}`);
    runState.beforeHash = preCheckpoint?.id || preCheckpoint?.hash || '';
    runState.beforeDigest = preCheckpoint?.digest || '';

    const priorEngineSessionId = targetSess.agentSessionByEngine?.[agentId] || '';
    if (priorEngineSessionId) runState.engineSessionId = priorEngineSessionId;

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
    const pipelinePhase =
      normalizedPipeline === 'full'
        ? '完整链路（用户指定）'
        : normalizedPipeline === 'light'
          ? '轻量透传（与原生同文）'
          : '自动透传（与原生同文）';
    runState.phaseText = `执行链路：${pipelinePhase} · 正在连接无头 Agent…`;
    broadcastSiteEvent(siteKey, 'turn_started', {
      turnId: placeholderTurnId,
      sessionId: targetSess.id,
      agentId,
      pipelineMode: normalizedPipeline,
      startedAtMs,
      phaseText: runState.phaseText,
    });

    // Free Token 已改为控制面直连（cordis 里是 discount-token / deepseek / …），
    // 不再存在本地代理时期的 deepseek-official 映射；未指定时交给 DSH agent-default-model。
    let effectiveModelProvider = modelProvider || undefined;
    let effectiveModelId = modelId || undefined;
    if (agentId === 'dsh_agent' && effectiveModelProvider === 'cizhenyu-free-token') {
      effectiveModelProvider = undefined;
      effectiveModelId = undefined;
    }
    if (agentId === 'dsh_agent' && effectiveModelProvider === 'deepseek-official') {
      // 旧会话/旧 UI 残留：官方 OpenAI 兼容面在 Free Token 接线里是 deepseek，不是 deepseek-official
      if (!effectiveModelId || /flash/i.test(effectiveModelId)) {
        effectiveModelProvider = 'deepseek';
        effectiveModelId = effectiveModelId || 'deepseek-flash';
      } else {
        effectiveModelProvider = undefined;
        effectiveModelId = undefined;
      }
    }

    const started = await startSiteAgentTurn({
      siteKey,
      workspacePath: siteDir,
      agentId,
      modelProvider: effectiveModelProvider,
      modelId: effectiveModelId,
      reasoningEffort: String(reasoningEffort || '').trim() || undefined,
      prompt: compiledPrompt,
      sessionId: priorEngineSessionId || undefined,
      title: `WebDesign · ${siteKey} · ${targetSess.title}`,
      toolIds,
      skillDirs,
    });

    if (runState.cancelled) {
      await cancelSiteAgentTurn(started.turnId).catch(() => {});
      activeTurns.delete(siteKey);
      return { turnId: started.turnId, sessionId: targetSess.id, agentId, userMessage: userMsg };
    }

    const turnId = started.turnId;
    runState.turnId = turnId;
    if (started.sessionId) {
      runState.engineSessionId = started.sessionId;
      persistEngineSessionId(siteDir, targetSess.id, agentId, started.sessionId);
    }
    runState.phaseText =
      normalizedPipeline === 'full'
        ? '已连接无头 Agent，完整链路执行中…'
        : '已连接无头 Agent，正在执行本轮指令…';

    broadcastSiteEvent(siteKey, 'turn_progress', {
      turnId,
      sessionId: targetSess.id,
      phaseText: runState.phaseText,
      stepCount: 0,
      currentTool: null,
      elapsedMs: Date.now() - startedAtMs,
      events: [],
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
  } catch (err) {
    activeTurns.delete(siteKey);
    broadcastSiteEvent(siteKey, 'turn_done', {
      turnId: placeholderTurnId,
      sessionId: runState.sessionId || null,
      status: 'failed',
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      message: null,
    });
    throw err;
  }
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
  let latestEngineSid = runState.engineSessionId || '';
  let lastBroadcastAt = Date.now();
  try {
    while (activeTurns.get(siteKey)?.turnId === turnId && !runState.cancelled) {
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

      // 首次拿到 engineSessionId 立刻持久化到 sessions.json，绝不拖延到 done
      if (status.sessionId && status.sessionId !== latestEngineSid) {
        latestEngineSid = status.sessionId;
        runState.engineSessionId = latestEngineSid;
        persistEngineSessionId(siteDir, chatSessionId, agentId, latestEngineSid);
      }

      const nextPhase = status.phaseText || runState.phaseText;
      const nextStep = status.stepCount ?? runState.stepCount;
      const nextTool = status.currentTool ?? null;
      const metaChanged =
        nextPhase !== runState.phaseText ||
        nextStep !== runState.stepCount ||
        nextTool !== runState.currentTool;

      runState.phaseText = nextPhase;
      runState.stepCount = nextStep;
      runState.currentTool = nextTool;

      const incoming = Array.isArray(status.events) ? status.events : [];
      const nowMs = Date.now();
      const heartbeatDue = nowMs - lastBroadcastAt >= 2500;

      if (incoming.length > 0 || metaChanged || heartbeatDue) {
        for (const ev of incoming) {
          runState.events.push(ev);
          if (ev.seq > runState.lastSeq) runState.lastSeq = ev.seq;
        }
        if (runState.events.length > 300) runState.events = runState.events.slice(-300);
        lastBroadcastAt = nowMs;
        broadcastSiteEvent(siteKey, 'turn_progress', {
          turnId,
          sessionId: chatSessionId,
          phaseText: runState.phaseText,
          stepCount: runState.stepCount,
          currentTool: runState.currentTool,
          toolCalls: status.toolCalls || [],
          elapsedMs: nowMs - (runState.startedAtMs || nowMs),
          events: incoming,
        });
      }

      if (status.done) {
        const beforeId = runState.beforeHash || null;
        const checkpoint = status.runOk
          ? createSiteCheckpoint(siteDir, displayPrompt.slice(0, 50), {
              parentId: beforeId,
              reuseIfUnchangedOf: beforeId,
            })
          : null;
        const afterId = checkpoint?.id || checkpoint?.hash || null;
        const toolCalls = Array.isArray(status.toolCalls) ? status.toolCalls : [];
        const rawAnswer = (status.finalAnswer || '').trim();
        const noFileMutated = Boolean(
          runState.beforeDigest &&
            checkpoint?.digest &&
            checkpoint.digest === runState.beforeDigest,
        );
        const toolNameOf = (t) =>
          String(t?.name || t?.tool || t?.toolName || t?.fn || '').toLowerCase();
        const onlyExploreTools =
          toolCalls.length > 0 &&
          toolCalls.every((t) =>
            /^(read|explore|grep|glob|list|search|ls|cat|find|pwsh|bash|shell|exec|run_terminal|terminal)/i.test(
              toolNameOf(t),
            ),
          );
        const pseudoToolNoOp =
          Boolean(status.runOk) &&
          toolCalls.length === 0 &&
          noFileMutated &&
          looksLikePseudoToolCall(rawAnswer);
        // 程序竞态/半安装工程下常见：空 finalAnswer、只读探索未改业务文件，却被桥接标为成功
        const emptyNoopBuild =
          Boolean(status.runOk) &&
          !pseudoToolNoOp &&
          !rawAnswer &&
          (noFileMutated || onlyExploreTools || toolCalls.length === 0);
        // light：允许「已解决 / 无需改动」确认；auto：只读探查且未改文件时不逼重跑完整首建
        const skipEmptyNoopFail =
          runState.pipelineMode === 'light' ||
          (runState.pipelineMode === 'auto' && noFileMutated && onlyExploreTools);
        const turnFailed = pseudoToolNoOp || (emptyNoopBuild && !skipEmptyNoopFail);

        const effectiveOk = Boolean(status.runOk) && !turnFailed;
        const effectiveStatus = turnFailed ? 'failed' : status.status;
        const effectiveError = pseudoToolNoOp
          ? '当前所选模型未触发原生工具调用（0 次文件写入），而是将函数调用以纯文本输出。请在顶栏「模型与接入」切换支持稳定原生 Tool Calling 的工程级模型后重试。'
          : emptyNoopBuild && !skipEmptyNoopFail
            ? '本轮未产生有效站点代码变更（可能因依赖未装完或模型提前结束）。请确认依赖已就绪后重试；若仅需确认是否已修好，可改选「轻量改动」或继续用「自动」并写明意图。'
            : status.error || null;
        const effectiveContent = turnFailed
          ? `${effectiveError}${rawAnswer ? `\n\n---\n模型原始文本输出：\n${rawAnswer}` : ''}`
          : rawAnswer ||
            (effectiveOk
              ? noFileMutated
                ? '本轮无需改动，已确认当前状态。'
                : '已完成本轮站点构建与代码更新。'
              : status.error || status.phaseText);

        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          agentId,
          status: effectiveStatus,
          ok: effectiveOk,
          content: effectiveContent,
          error: effectiveError,
          steps: runState.events.slice(-60).map((ev) =>
            ev && ev.status === 'running' ? { ...ev, status: 'success' } : ev,
          ),
          toolCalls,
          // 回退默认用 before；查看变更优先 after。兼容旧 UI 的 checkpointHash。
          checkpointBeforeId: beforeId,
          checkpointAfterId: afterId,
          checkpointId: beforeId,
          checkpointHash: beforeId,
          createdAt: new Date().toISOString(),
        };
        appendAssistantMessage(siteDir, chatSessionId, latestEngineSid, agentId, assistantMsg);

        activeTurns.delete(siteKey);
        broadcastSiteEvent(siteKey, 'turn_done', {
          turnId,
          sessionId: chatSessionId,
          status: effectiveStatus,
          ok: effectiveOk,
          error: effectiveError,
          message: assistantMsg,
        });
        if (onCompleted) {
          void Promise.resolve(onCompleted(effectiveOk)).catch(() => {});
        }
        return;
      }

      await new Promise((r) => setTimeout(r, 650));
    }
  } catch (err) {
    if (runState.cancelled) return;
    const msg = err instanceof Error ? err.message : String(err);
    activeTurns.delete(siteKey);
    const failBeforeId = runState.beforeHash || null;
    const errMsg = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      agentId,
      status: 'failed',
      ok: false,
      content: `构建连接中断：${msg}`,
      error: msg,
      steps: runState.events.slice(-60).map((ev) =>
        ev && ev.status === 'running' ? { ...ev, status: 'error' } : ev,
      ),
      checkpointBeforeId: failBeforeId,
      checkpointAfterId: null,
      checkpointId: failBeforeId,
      checkpointHash: failBeforeId,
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

/**
 * 停止当前构建任务（内置防重复停止锁，同步等待底层 DSH/OpenCode 完成取消后再释放运行态）。
 */
export async function stopHeadlessBuildTurn(siteKey) {
  const cur = activeTurns.get(siteKey);
  if (!cur) return { ok: true, stopped: false };
  if (cur.stopPromise) return cur.stopPromise;

  cur.cancelled = true;
  cur.phaseText = '正在停止构建任务并终止底层 Agent，请稍候…';
  broadcastSiteEvent(siteKey, 'turn_progress', {
    turnId: cur.turnId,
    sessionId: cur.sessionId,
    phaseText: cur.phaseText,
    stepCount: cur.stepCount,
    currentTool: null,
    elapsedMs: Date.now() - (cur.startedAtMs || Date.now()),
    events: [],
  });

  cur.stopPromise = (async () => {
    try {
      if (cur.turnId && !String(cur.turnId).startsWith('pending-')) {
        const snap = await getSiteAgentTurnStatus(cur.turnId, cur.lastSeq || 0).catch(() => null);
        if (snap?.sessionId) {
          cur.engineSessionId = snap.sessionId;
          persistEngineSessionId(cur.siteDir, cur.sessionId, cur.agentId, snap.sessionId);
        }
        await cancelSiteAgentTurn(cur.turnId).catch(() => {});
      }
      const stopBeforeId = cur.beforeHash || null;
      const stopMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        agentId: cur.agentId,
        status: 'cancelled',
        ok: false,
        content: '已手动停止当前构建任务，底层 Agent 推理已终止。',
        error: null,
        steps: cur.events.slice(-60),
        checkpointBeforeId: stopBeforeId,
        checkpointAfterId: null,
        checkpointId: stopBeforeId,
        checkpointHash: stopBeforeId,
        createdAt: new Date().toISOString(),
      };
      if (cur.siteDir && cur.sessionId) {
        appendAssistantMessage(cur.siteDir, cur.sessionId, cur.engineSessionId, cur.agentId, stopMsg);
      }
      activeTurns.delete(siteKey);
      broadcastSiteEvent(siteKey, 'turn_done', {
        turnId: cur.turnId,
        sessionId: cur.sessionId,
        status: 'cancelled',
        ok: false,
        error: null,
        message: stopMsg,
      });
      return { ok: true, stopped: true, turnId: cur.turnId };
    } finally {
      activeTurns.delete(siteKey);
    }
  })();

  return cur.stopPromise;
}
