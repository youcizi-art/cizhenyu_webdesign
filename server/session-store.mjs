/**
 * 站点多会话记录持久化存储（.webdesign/sessions.json），支持实时落盘底层引擎 sessionId。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function sessionsFile(siteDir) {
  return join(siteDir, '.webdesign', 'sessions.json');
}

function legacyHistoryFile(siteDir) {
  return join(siteDir, '.webdesign', 'chat-history.json');
}

export function readSessionsStore(siteDir) {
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

export function writeSessionsStore(siteDir, store) {
  const dir = join(siteDir, '.webdesign');
  mkdirSync(dir, { recursive: true });
  writeFileSync(sessionsFile(siteDir), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

export function listSiteSessions(siteDir) {
  const { sessions } = readSessionsStore(siteDir);
  return [...sessions]
    .filter((s) => Array.isArray(s.messages) && s.messages.length > 0)
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .map((s) => ({
      id: s.id,
      title: s.title || '站点对话',
      agentId: s.agentId || Object.keys(s.agentSessionByEngine || {})[0] || 'dsh_agent',
      messageCount: s.messages.length,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
}

export function getSiteSessionDetail(siteDir, sessionId) {
  if (!sessionId) return null;
  const { sessions } = readSessionsStore(siteDir);
  return sessions.find((s) => s.id === sessionId) || null;
}

/** 首次捕获到底层引擎 sessionId 时立刻落盘，避免运行中途停止或删除会话时丢失绑定关系 */
export function persistEngineSessionId(siteDir, chatSessionId, agentId, engineSessionId) {
  const sid = String(engineSessionId || '').trim();
  if (!siteDir || !chatSessionId || !agentId || !sid) return;
  const store = readSessionsStore(siteDir);
  const sess = store.sessions.find((s) => s.id === chatSessionId);
  if (!sess) return;
  sess.agentSessionByEngine = sess.agentSessionByEngine || {};
  if (sess.agentSessionByEngine[agentId] === sid) return;
  sess.agentSessionByEngine[agentId] = sid;
  writeSessionsStore(siteDir, store);
}

export function appendAssistantMessage(siteDir, chatSessionId, engineSessionId, agentId, assistantMsg) {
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
