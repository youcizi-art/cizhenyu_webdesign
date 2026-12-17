/**
 * 将原生 DSH / OpenCode Agent UI 中同一站点工作区的对话同步进
 * `{site}/.webdesign/sessions.json`，使 WebDesign 项目对话与原生 UI 相通。
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { resolveSystemRoot } from './paths.mjs';
import { readSessionsStore, writeSessionsStore } from './session-store.mjs';

function normPath(p) {
  return resolve(String(p || ''))
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
}

function sameWorkspace(a, b) {
  const na = normPath(a);
  const nb = normPath(b);
  return Boolean(na && nb && (na === nb || na.endsWith(nb) || nb.endsWith(na)));
}

function isoFromMs(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return new Date().toISOString();
  // DSH 投影时间偶发使用非标准 epoch；小于 1e12 按秒处理
  const msAbs = n < 1e12 ? n * 1000 : n;
  try {
    return new Date(msAbs).toISOString();
  } catch {
    return new Date().toISOString();
  }
}

function dshHomeCandidates() {
  const root = resolveSystemRoot();
  return [
    join(root, 'agents', 'dsh_agent', 'home'),
    join(root, 'agents', 'dsh-agent', 'home'),
  ];
}

function opencodeDbCandidates() {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const root = resolveSystemRoot();
  return [
    home ? join(home, '.local', 'share', 'opencode', 'opencode.db') : '',
    home ? join(home, 'AppData', 'Local', 'opencode', 'opencode.db') : '',
    join(root, 'agents', 'opencode_agent', 'home', 'opencode.db'),
    join(root, 'agents', 'opencode_agent', 'opencode.db'),
  ].filter(Boolean);
}

function readJsonSafe(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function messagesFromDshOutline(engineSessionId, agentId, outline, updatedAtIso) {
  const turns = Array.isArray(outline?.turns) ? outline.turns : [];
  const messages = [];
  for (const t of turns) {
    const turn = t.turn || messages.length + 1;
    const prompt = String(t.prompt || '').trim();
    const response = String(t.response || '').trim();
    const createdAt = updatedAtIso;
    if (prompt) {
      messages.push({
        id: `native-dsh-${engineSessionId}-u-${turn}`,
        role: 'user',
        content: prompt,
        createdAt,
      });
    }
    if (response || prompt) {
      messages.push({
        id: `native-dsh-${engineSessionId}-a-${turn}`,
        role: 'assistant',
        content: response || '（该轮次在原生 Agent UI 中完成，详情请在原生窗口查看完整工具链）',
        agentId,
        ok: true,
        createdAt,
      });
    }
  }
  return messages;
}

function discoverDshSessions(siteDir) {
  const out = [];
  const target = normPath(siteDir);
  for (const home of dshHomeCandidates()) {
    const wsFile = join(home, 'storages', 'workspace.json');
    if (!existsSync(wsFile)) continue;
    const ws = readJsonSafe(wsFile);
    const workspaces = ws?.tables?.workspaces || {};
    for (const row of Object.values(workspaces)) {
      if (!sameWorkspace(row?.path, target)) continue;
      const sessionIds = Array.isArray(row.sessionIds) ? row.sessionIds : [];
      for (const sid of sessionIds) {
        const projFile = join(home, 'storages', 'session_projcache', 'sessions', `${sid}.json`);
        const proj = existsSync(projFile) ? readJsonSafe(projFile) : null;
        const rows = proj?.record?.rows || {};
        const blank = Boolean(rows.sessionListMetadata?.val?.blank);
        if (blank) continue;
        const title =
          String(rows.title?.val || '').trim() ||
          String(rows.goal?.val || '').trim() ||
          `DSH · ${sid.slice(0, 12)}`;
        const lastPromptAt = rows.sessionListMetadata?.val?.lastPromptAt;
        const createdAtMs = proj?.record?.identity?.createdAt;
        const outline = rows.turnOutline?.val || { turns: [] };
        const updatedAt = isoFromMs(lastPromptAt || createdAtMs);
        const createdAt = isoFromMs(createdAtMs || lastPromptAt);
        const messages = messagesFromDshOutline(sid, 'dsh_agent', outline, updatedAt);
        if (messages.length === 0) continue;
        out.push({
          engineSessionId: sid,
          agentId: 'dsh_agent',
          title: title.replace(/^WebDesign · [^·]+ · /, '').slice(0, 48) || title.slice(0, 48),
          createdAt,
          updatedAt,
          messages,
          origin: 'native-dsh',
        });
      }
    }
  }
  return out;
}

function messagesFromOpencodeDb(db, sessionId, agentId, updatedAtIso) {
  const messages = [];
  try {
    const rows = db
      .prepare(
        `SELECT id, type, seq, time_created, data
         FROM session_message
         WHERE session_id = ?
         ORDER BY seq ASC
         LIMIT 200`,
      )
      .all(sessionId);
    for (const row of rows) {
      let data = {};
      try {
        data = JSON.parse(row.data || '{}');
      } catch {
        data = {};
      }
      const type = String(row.type || data.role || data.type || '').toLowerCase();
      const text =
        String(
          data.content ||
            data.text ||
            data.message ||
            (Array.isArray(data.parts)
              ? data.parts.map((p) => p?.text || p?.content || '').join('\n')
              : '') ||
            '',
        ).trim();
      if (!text) continue;
      const isUser = type.includes('user') || type === 'prompt' || type === 'human';
      const isAssistant =
        type.includes('assistant') || type.includes('agent') || type === 'response' || type === 'ai';
      if (!isUser && !isAssistant) continue;
      // 同步提取 OpenCode 工具调用分片，避免原生 UI 工具链丢失
      const toolSteps = [];
      const toolNames = [];
      if (isAssistant && Array.isArray(data.parts)) {
        data.parts.forEach((part, idx) => {
          const pt = String(part?.type || '').toLowerCase();
          if (pt.includes('tool')) {
            const tName = String(part?.tool || part?.toolName || part?.name || 'tool').trim();
            toolNames.push(tName);
            const argsStr =
              part?.args || part?.input
                ? JSON.stringify(part.args || part.input, null, 2).slice(0, 600)
                : '';
            const outStr =
              part?.result || part?.output
                ? String(
                    typeof (part.result || part.output) === 'string'
                      ? part.result || part.output
                      : JSON.stringify(part.result || part.output),
                  ).slice(0, 600)
                : '';
            toolSteps.push({
              seq: idx + 1,
              kind: 'tool_result',
              title: `调用工具 ${tName}`,
              toolName: tName,
              toolArgs: argsStr || undefined,
              toolOutput: outStr || undefined,
              status: 'success',
              timestamp: isoFromMs(row.time_created) || updatedAtIso,
            });
          }
        });
      }
      messages.push({
        id: `native-oc-${sessionId}-${row.id || row.seq}`,
        role: isUser ? 'user' : 'assistant',
        content: text,
        agentId: isUser ? undefined : agentId,
        ok: isUser ? undefined : true,
        steps: toolSteps.length > 0 ? toolSteps : undefined,
        toolCalls: toolNames.length > 0 ? toolNames : undefined,
        createdAt: isoFromMs(row.time_created) || updatedAtIso,
      });
    }
  } catch {
    // ignore schema drift
  }
  return messages;
}

function discoverOpencodeSessions(siteDir) {
  const out = [];
  const target = normPath(siteDir);
  for (const dbPath of opencodeDbCandidates()) {
    if (!existsSync(dbPath)) continue;
    let db;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true });
    } catch {
      continue;
    }
    try {
      const rows = db
        .prepare(
          `SELECT id, title, directory, time_created, time_updated, time_archived
           FROM session_v2
           WHERE time_archived IS NULL OR time_archived = 0
           ORDER BY time_updated DESC
           LIMIT 200`,
        )
        .all();
      for (const row of rows) {
        if (!sameWorkspace(row.directory, target)) continue;
        const updatedAt = isoFromMs(row.time_updated);
        const createdAt = isoFromMs(row.time_created);
        const messages = messagesFromOpencodeDb(db, row.id, 'opencode_agent', updatedAt);
        if (messages.length === 0) {
          // 无消息体时至少用标题占位，便于列表可见
          messages.push({
            id: `native-oc-${row.id}-placeholder`,
            role: 'assistant',
            content: '（该对话来自原生 OpenCode UI，可在此继续或打开原生窗口查看完整记录）',
            agentId: 'opencode_agent',
            ok: true,
            createdAt: updatedAt,
          });
        }
        out.push({
          engineSessionId: row.id,
          agentId: 'opencode_agent',
          title: String(row.title || '').trim().slice(0, 48) || `OpenCode · ${String(row.id).slice(0, 12)}`,
          createdAt,
          updatedAt,
          messages,
          origin: 'native-oc',
        });
      }
    } catch {
      // ignore
    } finally {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  }
  return out;
}

function findByEngineId(store, agentId, engineSessionId) {
  return store.sessions.find(
    (s) => s?.agentSessionByEngine?.[agentId] === engineSessionId,
  );
}

function findByStableNativeId(store, chatId) {
  return store.sessions.find((s) => s.id === chatId);
}

/**
 * 同步原生 Agent 会话进站点 sessions.json。
 * @returns {{ imported: number, updated: number }}
 */
export function syncNativeSessionsIntoStore(siteDir) {
  if (!siteDir || !existsSync(siteDir)) return { imported: 0, updated: 0 };

  const discovered = [...discoverDshSessions(siteDir), ...discoverOpencodeSessions(siteDir)];
  if (discovered.length === 0) return { imported: 0, updated: 0 };

  const store = readSessionsStore(siteDir);
  let imported = 0;
  let updated = 0;

  for (const item of discovered) {
    const stableId = `native-${item.agentId === 'opencode_agent' ? 'oc' : 'dsh'}-${item.engineSessionId}`;
    let target =
      findByEngineId(store, item.agentId, item.engineSessionId) ||
      findByStableNativeId(store, stableId);

    if (!target) {
      target = {
        id: stableId,
        title: item.title,
        agentId: item.agentId,
        agentSessionByEngine: { [item.agentId]: item.engineSessionId },
        messages: item.messages,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        origin: item.origin,
      };
      store.sessions.unshift(target);
      imported += 1;
      continue;
    }

    // 已存在：绑定引擎 ID，并在原生侧更新时刷新消息（保留本地 checkpoint）
    target.agentSessionByEngine = target.agentSessionByEngine || {};
    target.agentSessionByEngine[item.agentId] = item.engineSessionId;
    if (!target.agentId) target.agentId = item.agentId;

    const localUpdated = Date.parse(target.updatedAt || 0) || 0;
    const nativeUpdated = Date.parse(item.updatedAt || 0) || 0;
    const localCount = Array.isArray(target.messages) ? target.messages.length : 0;
    const nativeCount = item.messages.length;
    const shouldRefresh =
      nativeUpdated > localUpdated + 1000 ||
      (nativeCount > localCount && (target.origin?.startsWith('native') || localCount === 0));

    if (shouldRefresh) {
      // 保留本地已采集的 checkpointHash、steps 与 toolCalls，避免原生纯文本摘要覆盖工具链详情
      const localMetaBySnippet = new Map();
      const localAssistantList = (target.messages || []).filter((m) => m?.role === 'assistant');
      for (const m of localAssistantList) {
        localMetaBySnippet.set(String(m.content || '').slice(0, 80), {
          checkpointHash: m.checkpointHash || null,
          steps: Array.isArray(m.steps) && m.steps.length > 0 ? m.steps : undefined,
          toolCalls: Array.isArray(m.toolCalls) && m.toolCalls.length > 0 ? m.toolCalls : undefined,
        });
      }
      let assistantIdx = 0;
      target.messages = item.messages.map((m) => {
        if (m.role !== 'assistant') return m;
        const snippet = String(m.content || '').slice(0, 80);
        const bySnippet = localMetaBySnippet.get(snippet);
        const byPos = localAssistantList[assistantIdx];
        assistantIdx += 1;
        const meta = bySnippet || (byPos ? {
          checkpointHash: byPos.checkpointHash || null,
          steps: Array.isArray(byPos.steps) && byPos.steps.length > 0 ? byPos.steps : undefined,
          toolCalls: Array.isArray(byPos.toolCalls) && byPos.toolCalls.length > 0 ? byPos.toolCalls : undefined,
        } : null);
        if (!meta) return m;
        return {
          ...m,
          checkpointHash: m.checkpointHash || meta.checkpointHash || undefined,
          steps: Array.isArray(m.steps) && m.steps.length > 0 ? m.steps : meta.steps,
          toolCalls: Array.isArray(m.toolCalls) && m.toolCalls.length > 0 ? m.toolCalls : meta.toolCalls,
        };
      });
      if (!target.title || target.origin?.startsWith('native')) {
        target.title = item.title;
      }
      target.updatedAt = item.updatedAt;
      if (!target.origin) target.origin = item.origin;
      updated += 1;
    }
  }

  if (imported > 0 || updated > 0) {
    writeSessionsStore(siteDir, store);
  }
  return { imported, updated };
}

/** 供 open-agent：取出当前站点下某引擎最近绑定的原生 sessionId */
export function resolveLatestEngineSessionId(siteDir, agentId) {
  const store = readSessionsStore(siteDir);
  const aid = agentId || 'dsh_agent';
  const ranked = [...store.sessions]
    .filter((s) => s?.agentSessionByEngine?.[aid])
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return ranked[0]?.agentSessionByEngine?.[aid] || '';
}
