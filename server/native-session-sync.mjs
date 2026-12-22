/**
 * 将原生 DSH / OpenCode Agent UI 中同一站点工作区的对话同步进
 * `{site}/.webdesign/sessions.json`，使 WebDesign 项目对话与原生 UI 相通。
 *
 * 重要约束：
 * - WebDesign 自建会话（chat-* / origin=webdesign）拥有完整消息正文与工具链，
 *   绝不能被 DSH turnOutline 的截断摘要覆盖；
 * - 仅对纯原生会话做导入/刷新；绑定 engineSessionId 始终允许。
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { peekSiteBuildPrompt } from './blueprint-compiler.mjs';
import { resolveSystemRoot } from './paths.mjs';
import { readSessionsStore, writeSessionsStore } from './session-store.mjs';

const NATIVE_PLACEHOLDER_RE =
  /该轮次在原生 Agent UI|该对话来自原生 OpenCode UI|详情请在原生窗口查看/;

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

function isWebDesignOwnedSession(sess) {
  if (!sess) return false;
  const id = String(sess.id || '');
  const origin = String(sess.origin || '');
  if (id.startsWith('chat-')) return true;
  if (origin === 'webdesign') return true;
  // 已写入完整工具链的会话视为 WebDesign 权威源，禁止 outline 覆盖
  const msgs = Array.isArray(sess.messages) ? sess.messages : [];
  return msgs.some(
    (m) =>
      m?.role === 'assistant' &&
      ((Array.isArray(m.steps) && m.steps.length > 0) ||
        (Array.isArray(m.toolCalls) && m.toolCalls.length > 0) ||
        Boolean(m.checkpointHash || m.checkpointBeforeId || m.checkpointId)),
  );
}

function messageRichness(messages) {
  return (messages || []).reduce((sum, m) => {
    const contentLen = String(m?.content || '').length;
    const steps = Array.isArray(m?.steps) ? m.steps.length * 120 : 0;
    const tools = Array.isArray(m?.toolCalls) ? m.toolCalls.length * 40 : 0;
    const placeholderPenalty = NATIVE_PLACEHOLDER_RE.test(String(m?.content || '')) ? 5000 : 0;
    return sum + contentLen + steps + tools - placeholderPenalty;
  }, 0);
}

function looksTruncatedOutlineText(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  if (s.length > 480) return false;
  return /…\s*$|\.\.\.\s*$/.test(s);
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
    // 无正文时不要插入「请去原生窗口看」的误导占位：无头/Studio 回合同样会出现空 response
    if (response) {
      messages.push({
        id: `native-dsh-${engineSessionId}-a-${turn}`,
        role: 'assistant',
        content: response,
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
        // 无真实消息体的空会话不导入，避免侧栏出现误导性占位对话
        if (messages.length === 0) continue;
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

function mergePreferRicher(localMessages, nativeMessages) {
  const local = Array.isArray(localMessages) ? localMessages : [];
  const native = Array.isArray(nativeMessages) ? nativeMessages : [];
  if (local.length === 0) return native;
  if (native.length === 0) return local;
  if (messageRichness(local) >= messageRichness(native)) {
    return local;
  }

  // 原生更丰富时：按序合并，单条仍取更长正文，并保留本地 steps / checkpoint
  const localAssistants = local.filter((m) => m?.role === 'assistant');
  let aIdx = 0;
  return native.map((m) => {
    if (m.role !== 'assistant') {
      const localUser = local.find(
        (lm) =>
          lm?.role === 'user' &&
          String(lm.content || '').length > String(m.content || '').length &&
          String(lm.content || '').startsWith(String(m.content || '').replace(/(…|\.\.\.)$/, '').slice(0, 24)),
      );
      if (localUser) return localUser;
      return m;
    }
    const byPos = localAssistants[aIdx];
    aIdx += 1;
    if (!byPos) return m;
    const preferLocalContent =
      String(byPos.content || '').length > String(m.content || '').length ||
      NATIVE_PLACEHOLDER_RE.test(String(m.content || ''));
    return {
      ...m,
      content: preferLocalContent ? byPos.content : m.content,
      checkpointBeforeId:
        m.checkpointBeforeId || byPos.checkpointBeforeId || undefined,
      checkpointAfterId: m.checkpointAfterId || byPos.checkpointAfterId || undefined,
      checkpointId: m.checkpointId || byPos.checkpointId || undefined,
      checkpointHash: m.checkpointHash || byPos.checkpointHash || undefined,
      steps:
        Array.isArray(m.steps) && m.steps.length > 0
          ? m.steps
          : Array.isArray(byPos.steps) && byPos.steps.length > 0
            ? byPos.steps
            : undefined,
      toolCalls:
        Array.isArray(m.toolCalls) && m.toolCalls.length > 0
          ? m.toolCalls
          : Array.isArray(byPos.toolCalls) && byPos.toolCalls.length > 0
            ? byPos.toolCalls
            : undefined,
      ok: byPos.ok !== undefined ? byPos.ok : m.ok,
    };
  });
}

/**
 * 修复已被 outline 截断/占位污染的会话：去掉误导提示，尽量从蓝图还原首轮构建全文。
 */
function healCorruptedSessionMessages(siteDir, store) {
  const siteKey = basename(String(siteDir || '').replace(/[\\/]+$/, '')) || '';
  let healed = false;
  let cachedInitialPrompt = null;

  const getInitialPrompt = () => {
    if (cachedInitialPrompt !== null) return cachedInitialPrompt;
    if (!siteKey) {
      cachedInitialPrompt = '';
      return cachedInitialPrompt;
    }
    try {
      cachedInitialPrompt = peekSiteBuildPrompt(siteDir, siteKey, { mode: 'initial' }) || '';
    } catch {
      cachedInitialPrompt = '';
    }
    return cachedInitialPrompt;
  };

  // 去掉仅含占位、无任何用户消息的空洞原生会话
  const kept = [];
  for (const sess of store.sessions) {
    const msgs = Array.isArray(sess.messages) ? sess.messages : [];
    const hasUser = msgs.some((m) => m?.role === 'user' && String(m.content || '').trim());
    const onlyPlaceholders =
      msgs.length > 0 &&
      msgs.every(
        (m) =>
          m?.role === 'assistant' &&
          (NATIVE_PLACEHOLDER_RE.test(String(m.content || '')) ||
            /本轮助手摘要暂不可用/.test(String(m.content || ''))),
      );
    if (!hasUser && onlyPlaceholders) {
      healed = true;
      continue;
    }
    kept.push(sess);
  }
  if (kept.length !== store.sessions.length) {
    store.sessions = kept;
  }

  for (const sess of store.sessions) {
    if (!Array.isArray(sess.messages) || sess.messages.length === 0) continue;
    const before = JSON.stringify(sess.messages);
    const id = String(sess.id || '');

    if (id.startsWith('chat-') && String(sess.origin || '').startsWith('native')) {
      sess.origin = 'webdesign';
      healed = true;
    }

    const hasRichAssistant = sess.messages.some(
      (m) =>
        m?.role === 'assistant' &&
        !NATIVE_PLACEHOLDER_RE.test(String(m.content || '')) &&
        ((Array.isArray(m.steps) && m.steps.length > 0) ||
          (Array.isArray(m.toolCalls) && m.toolCalls.length > 0) ||
          String(m.content || '').trim().length > 40 ||
          Boolean(m.checkpointHash || m.checkpointBeforeId || m.checkpointId)),
    );

    if (hasRichAssistant) {
      const next = sess.messages.filter(
        (m) => !(m?.role === 'assistant' && NATIVE_PLACEHOLDER_RE.test(String(m.content || ''))),
      );
      if (next.length !== sess.messages.length) {
        sess.messages = next;
        healed = true;
      }
    } else {
      // 仅占位、无实质内容：改成中性说明，避免「请去原生窗口」误判
      for (const m of sess.messages) {
        if (m?.role === 'assistant' && NATIVE_PLACEHOLDER_RE.test(String(m.content || ''))) {
          m.content = '（本轮助手摘要暂不可用；若当时在 Studio 完成，请展开上方工具过程或查看检查点。）';
          healed = true;
        }
      }
    }

    for (const m of sess.messages) {
      if (m?.role !== 'user' || !looksTruncatedOutlineText(m.content)) continue;
      const truncated = String(m.content || '').trim();
      const stem = truncated.replace(/(…|\.\.\.)\s*$/, '').trim();
      if (!stem || stem.length < 16) continue;
      if (!/^Build the first commercial site|^INCREMENTAL UPDATE for site/i.test(stem)) continue;
      const mode = /^INCREMENTAL UPDATE/i.test(stem) ? 'update' : 'initial';
      let full = '';
      try {
        full =
          mode === 'initial'
            ? getInitialPrompt()
            : peekSiteBuildPrompt(siteDir, siteKey, { mode: 'update' }) || '';
      } catch {
        full = '';
      }
      if (!full) continue;
      const fullOneLine = full.replace(/\s+/g, ' ').trim();
      const stemOneLine = stem.replace(/\s+/g, ' ').trim();
      if (fullOneLine.startsWith(stemOneLine.slice(0, Math.min(48, stemOneLine.length)))) {
        m.content = full;
        healed = true;
        if ((!sess.title || looksTruncatedOutlineText(sess.title) || sess.title.length <= 26) && mode === 'initial') {
          sess.title = fullOneLine.slice(0, 48);
        }
      }
    }

    if (JSON.stringify(sess.messages) !== before) healed = true;
  }

  return healed;
}

/**
 * 同步原生 Agent 会话进站点 sessions.json。
 * @returns {{ imported: number, updated: number, healed: number }}
 */
export function syncNativeSessionsIntoStore(siteDir) {
  if (!siteDir || !existsSync(siteDir)) return { imported: 0, updated: 0, healed: 0 };

  const discovered = [...discoverDshSessions(siteDir), ...discoverOpencodeSessions(siteDir)];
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

    // 已存在：始终绑定引擎 ID
    target.agentSessionByEngine = target.agentSessionByEngine || {};
    target.agentSessionByEngine[item.agentId] = item.engineSessionId;
    if (!target.agentId) target.agentId = item.agentId;

    // WebDesign 权威会话：只绑定，绝不覆盖消息正文 / 工具链
    if (isWebDesignOwnedSession(target)) {
      if (!target.origin || String(target.origin).startsWith('native')) {
        target.origin = 'webdesign';
      }
      continue;
    }

    const localCount = Array.isArray(target.messages) ? target.messages.length : 0;
    const nativeCount = item.messages.length;
    const localUpdated = Date.parse(target.updatedAt || 0) || 0;
    const nativeUpdated = Date.parse(item.updatedAt || 0) || 0;
    const localRich = messageRichness(target.messages);
    const nativeRich = messageRichness(item.messages);

    const shouldRefresh =
      (nativeRich > localRich + 40 && nativeUpdated >= localUpdated - 5000) ||
      (nativeCount > localCount && localRich === 0);

    if (!shouldRefresh) continue;

    target.messages = mergePreferRicher(target.messages, item.messages);
    if (!target.title || target.origin?.startsWith('native')) {
      target.title = item.title;
    }
    if (nativeUpdated > localUpdated) target.updatedAt = item.updatedAt;
    if (!target.origin) target.origin = item.origin;
    updated += 1;
  }

  const healed = healCorruptedSessionMessages(siteDir, store) ? 1 : 0;

  if (imported > 0 || updated > 0 || healed > 0) {
    writeSessionsStore(siteDir, store);
  }
  return { imported, updated, healed };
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
