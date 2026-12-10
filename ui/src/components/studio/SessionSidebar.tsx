import { MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Trash2 } from 'lucide-react';
import type { ChatSessionSummary } from '../../types/studio';

export interface SessionSidebarProps {
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  collapsed: boolean;
  isBuilding: boolean;
  onToggleCollapse: () => void;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (id: string) => void;
}

/**
 * 构建与预览工作台最左侧「聊天会话记录栏」（类似现代 Agent UI）：
 * 支持新建对话、切换历史会话与删除会话记录，可一键折叠释放宽屏空间。
 */
export function SessionSidebar({
  sessions,
  activeSessionId,
  collapsed,
  isBuilding,
  onToggleCollapse,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
}: SessionSidebarProps) {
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
          title="新建对话"
          disabled={isBuilding}
          onClick={onCreateSession}
          className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white transition hover:bg-zinc-800 disabled:opacity-45"
        >
          <Plus className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200/80 bg-zinc-50/60">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-zinc-200/70 px-3">
        <span className="text-xs font-semibold text-zinc-700">构建对话记录</span>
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
          disabled={isBuilding}
          onClick={onCreateSession}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 shadow-2xs transition hover:border-zinc-300 hover:bg-zinc-50 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>新建对话</span>
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {sessions.length === 0 ? (
          <div className="px-2 py-6 text-center text-[11px] text-zinc-400">
            暂无历史对话，发送首条指令即可开始构建。
          </div>
        ) : (
          sessions.map((s) => {
            const active = s.id === activeSessionId;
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
                <div className="flex min-w-0 items-center gap-2">
                  <MessageSquare
                    className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-blue-600' : 'text-zinc-400'}`}
                  />
                  <span className="truncate">{s.title}</span>
                </div>

                <button
                  type="button"
                  title="删除该条聊天记录"
                  disabled={isBuilding && active}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(s.id);
                  }}
                  className="shrink-0 rounded p-1 text-zinc-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 disabled:opacity-20"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
