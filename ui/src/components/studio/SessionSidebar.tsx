import { Popconfirm } from 'antd';
import { Loader2, MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Trash2 } from 'lucide-react';
import type { ChatSessionSummary } from '../../types/studio';

export interface SessionSidebarProps {
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  collapsed: boolean;
  isBuilding: boolean;
  deletingSessionId?: string | null;
  onToggleCollapse: () => void;
  onSelectSession: (id: string) => void;
  onStartNewChat: () => void;
  onDeleteSession: (id: string) => void;
}

/**
 * 聊天会话记录栏（视觉对齐建站向导：奶油底、玻璃边、zinc-900 选中）。
 */
export function SessionSidebar({
  sessions,
  activeSessionId,
  collapsed,
  isBuilding,
  deletingSessionId = null,
  onToggleCollapse,
  onSelectSession,
  onStartNewChat,
  onDeleteSession,
}: SessionSidebarProps) {
  const isInNewChat = activeSessionId === null;

  if (collapsed) {
    return (
      <aside className="flex w-11 shrink-0 flex-col items-center gap-2 border-r border-zinc-900/5 bg-white/40 py-3 backdrop-blur-sm">
        <button
          type="button"
          title="展开聊天记录栏"
          onClick={onToggleCollapse}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/80 hover:text-zinc-900"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          title={isInNewChat ? '当前已在新对话中' : '新建对话'}
          disabled={isBuilding || isInNewChat}
          onClick={onStartNewChat}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg shadow-zinc-900/15 transition hover:bg-zinc-800 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-900/5 bg-white/45 backdrop-blur-sm">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-900/5 px-3.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
          历史对话
        </span>
        <button
          type="button"
          title="收起侧栏"
          onClick={onToggleCollapse}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/80 hover:text-zinc-900"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="p-3">
        <button
          type="button"
          disabled={isBuilding || isInNewChat}
          onClick={onStartNewChat}
          className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-sm font-medium transition ${
            isInNewChat
              ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
              : 'border-zinc-300/80 bg-white/80 text-zinc-700 hover:border-zinc-400 hover:bg-white'
          } disabled:cursor-default disabled:opacity-80`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isInNewChat ? '当前为新对话' : '新建对话'}</span>
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
        {sessions.length === 0 ? (
          <div className="px-2 py-8 text-center text-sm leading-relaxed text-zinc-400">
            暂无历史对话，发送首条指令后将自动归档在此。
          </div>
        ) : (
          sessions.map((s) => {
            const active = s.id === activeSessionId;
            const engineTag = s.agentId === 'opencode_agent' ? 'OC' : 'DSH';
            return (
              <div
                key={s.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectSession(s.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSession(s.id);
                  }
                }}
                className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-2xl px-3 py-2.5 text-sm transition ${
                  active
                    ? 'bg-zinc-900 font-medium text-white shadow-lg shadow-zinc-900/15'
                    : 'text-zinc-600 hover:bg-white/80 hover:text-zinc-900'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <MessageSquare
                    className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-white/80' : 'text-zinc-400'}`}
                  />
                  <span className="truncate">{s.title}</span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                      active ? 'bg-white/15 text-white/80' : 'bg-[#fafaf8] text-zinc-500 ring-1 ring-zinc-200'
                    }`}
                  >
                    {engineTag}
                  </span>

                  <Popconfirm
                    title="彻底删除此对话？"
                    description="若该对话正在运行，将先强制停止底层 Agent 任务并同步彻底清除 DSH / OpenCode 会话记录。"
                    okText="彻底删除"
                    okButtonProps={{ danger: true }}
                    cancelText="取消"
                    disabled={Boolean(deletingSessionId)}
                    onConfirm={(e) => {
                      e?.stopPropagation();
                      onDeleteSession(s.id);
                    }}
                    onCancel={(e) => e?.stopPropagation()}
                  >
                    <button
                      type="button"
                      title="停止并彻底删除此对话及底层 Agent 会话"
                      disabled={Boolean(deletingSessionId)}
                      onClick={(e) => e.stopPropagation()}
                      className={`rounded-full p-1 transition disabled:opacity-40 ${
                        active
                          ? 'text-white/50 hover:bg-white/10 hover:text-white'
                          : 'text-zinc-400 hover:bg-red-50 hover:text-red-600'
                      } ${
                        deletingSessionId === s.id ? 'opacity-100 text-red-500' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {deletingSessionId === s.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="h-3 w-3" />
                      )}
                    </button>
                  </Popconfirm>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
