import { useEffect, useRef } from 'react';
import { ThoughtChain } from '@ant-design/x';
import { Popconfirm } from 'antd';
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  History,
  Loader2,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';
import type { AgentStreamEvent, ChatMessage } from '../../types/studio';
import type { LiveBuildState } from '../../hooks/useSiteAgentStream';

export interface AgentProcessTimelineProps {
  messages: ChatMessage[];
  live: LiveBuildState;
  quickPrompts: string[];
  restoringCheckpoint: boolean;
  onPickQuickPrompt: (text: string) => void;
  onRestoreCheckpoint: (hash: string) => void;
}

function mapEventStatus(ev: AgentStreamEvent): 'pending' | 'success' | 'error' {
  if (ev.status === 'running') return 'pending';
  if (ev.status === 'error' || ev.kind === 'error') return 'error';
  return 'success';
}

function renderThoughtItems(events: AgentStreamEvent[]) {
  const recent = events.slice(-28);
  return recent.map((ev) => ({
    key: String(ev.seq),
    title: ev.title,
    description: ev.detail || undefined,
    status: mapEventStatus(ev),
    icon:
      ev.status === 'running' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
      ) : ev.kind === 'error' ? (
        <AlertCircle className="h-3.5 w-3.5 text-red-500" />
      ) : ev.kind === 'tool_call' || ev.kind === 'tool_result' ? (
        <Wrench className="h-3.5 w-3.5 text-indigo-600" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
      ),
  }));
}

/**
 * 中部 Agent 对话与实时思维链过程流：
 * 展示思考、文件读写与工具调用，并支持在任意历史轮次一键回退 Git Checkpoint 快照。
 */
export function AgentProcessTimeline({
  messages,
  live,
  quickPrompts,
  restoringCheckpoint,
  onPickQuickPrompt,
  onRestoreCheckpoint,
}: AgentProcessTimelineProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, live.events.length, live.running]);

  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
      {messages.length === 0 && !live.running && (
        <div className="rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-5">
          <div className="mb-2 flex items-center gap-2 text-zinc-900">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span className="text-sm font-semibold">站点 AI 构建与改版对话</span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-500">
            在下方发送构建或修改指令，后台无头 Agent 将按设计系统规范实时改写页面与数据，并在右侧预览画布热更新；你也可以点击右侧「点选元素」直接指向任意区块修改。
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {quickPrompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onPickQuickPrompt(p)}
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-700 transition hover:border-blue-300 hover:text-blue-700"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      )}

      {messages.map((msg) =>
        msg.role === 'user' ? (
          <div key={msg.id} className="flex justify-end">
            <div className="flex max-w-[88%] items-start gap-2 rounded-2xl rounded-tr-sm bg-zinc-900 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-50 shadow-xs">
              <span className="whitespace-pre-wrap">{msg.content}</span>
              <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
            </div>
          </div>
        ) : (
          <div key={msg.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-zinc-500">
              <div className="flex items-center gap-1.5">
                <Bot className="h-3.5 w-3.5 text-blue-600" />
                <span>{msg.agentId === 'opencode_agent' ? 'OpenCode Agent' : 'CIZHENYU Agent'}</span>
                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">
                    调用 {msg.toolCalls.length} 项工具
                  </span>
                )}
              </div>

              {msg.checkpointHash && (
                <Popconfirm
                  title="回退到此版本快照？"
                  description={`将站点源码与 seed/ 恢复至 #${msg.checkpointHash}（回退前会自动备份当前改动）。`}
                  okText="确认回退"
                  cancelText="取消"
                  onConfirm={() => onRestoreCheckpoint(msg.checkpointHash!)}
                >
                  <button
                    type="button"
                    disabled={restoringCheckpoint || live.running}
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-600 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-40"
                  >
                    <History className="h-3 w-3" />
                    <span>回退版本 #{msg.checkpointHash}</span>
                  </button>
                </Popconfirm>
              )}
            </div>

            {msg.steps && msg.steps.length > 0 && (
              <details className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2">
                <summary className="cursor-pointer select-none text-[11px] font-medium text-zinc-600">
                  查看本轮构建过程（{msg.steps.length} 条记录）
                </summary>
                <div className="mt-2.5">
                  <ThoughtChain size="small" items={renderThoughtItems(msg.steps)} />
                </div>
              </details>
            )}

            <div
              className={`rounded-2xl rounded-tl-sm border px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.ok === false
                  ? 'border-red-200 bg-red-50/70 text-red-800'
                  : 'border-zinc-200/80 bg-white text-zinc-800 shadow-xs'
              }`}
            >
              <div className="whitespace-pre-wrap">{msg.content}</div>
            </div>
          </div>
        ),
      )}

      {live.running && (
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/35 p-3.5 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
              <span>{live.phaseText || '无头 Agent 正在构建站点…'}</span>
            </div>
            {live.stepCount > 0 && (
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                步骤 {live.stepCount}
              </span>
            )}
          </div>

          {live.events.length > 0 && (
            <div className="max-h-[320px] overflow-y-auto rounded-xl bg-white/90 p-2.5 ring-1 ring-blue-100">
              <ThoughtChain size="small" items={renderThoughtItems(live.events)} />
            </div>
          )}
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
