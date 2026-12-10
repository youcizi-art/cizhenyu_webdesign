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
 * Gemini 风格聊天会话记录栏：
 * - 用户未切换到已有对话时默认处于唯一「新对话」草稿态，列表仅展示发过消息的真实历史对话；
 * - 不能同时创建多个空白新对话；删除对话时同步清理底层 DSH / OpenCode 会话。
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
      <aside className="flex w-11 shrink-0 flex-col items-center gap-2 border-r border-zinc-200/80 bg-zinc-50/70 py-3">
        <button
          type="button"
          title="展开聊天记录栏"
          onClick={onToggleCollapse}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          title={isInNewChat ? '当前已在新对话中' : '新建对话'}
          disabled={isBuilding || isInNewChat}
          onClick={onStartNewChat}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white transition hover:bg-zinc-800 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200/80 bg-zinc-50/60">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-200/70 px-3">
        <span className="text-xs font-semibold text-zinc-700">历史对话</span>
        <button
          type="button"
          title="收起侧栏"
          onClick={onToggleCollapse}
          className="inline-flex h-6 w-6 items-center justify-center rounded text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-900"
        >
          <PanelLeftClose className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="p-2.5">
        <button
          type="button"
          disabled={isBuilding || isInNewChat}
          onClick={onStartNewChat}
          className={`flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            isInNewChat
              ? 'border-blue-200 bg-blue-50/70 text-blue-700'
              : 'border-zinc-200/90 bg-white text-zinc-800 shadow-2xs hover:border-zinc-300 hover:bg-zinc-50'
          } disabled:cursor-default disabled:opacity-80`}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isInNewChat ? '当前为新对话' : '新建对话'}</span>
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {sessions.length === 0 ? (
          <div className="px-2 py-6 text-center text-[11px] text-zinc-400">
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
                className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2.5 py-2 text-xs transition ${
                  active
                    ? 'bg-white font-medium text-zinc-900 shadow-2xs ring-1 ring-zinc-200/90'
                    : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <MessageSquare
                    className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-blue-600' : 'text-zinc-400'}`}
                  />
                  <span className="truncate">{s.title}</span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <span className="rounded bg-zinc-100 px-1 py-0.5 text-[9px] font-medium text-zinc-500">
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
                      className={`rounded p-1 text-zinc-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40 ${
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
