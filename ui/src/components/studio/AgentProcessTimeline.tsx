import { useEffect, useMemo, useRef, useState } from 'react';
import { ThoughtChain } from '@ant-design/x';
import { Popconfirm } from 'antd';
import {
  AlertCircle,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';
import type { AgentStreamEvent, ChatMessage } from '../../types/studio';
import type { LiveBuildState } from '../../hooks/useSiteAgentStream';
import { ChatMarkdown } from './ChatMarkdown';

export interface AgentProcessTimelineProps {
  messages: ChatMessage[];
  live: LiveBuildState;
  quickPrompts: string[];
  restoringCheckpoint: boolean;
  onPickQuickPrompt: (text: string) => void;
  onRestoreCheckpoint: (hash: string) => void;
}

function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function mapEventStatus(ev: AgentStreamEvent, settled = false): 'pending' | 'success' | 'error' {
  if (ev.status === 'running' && !settled) return 'pending';
  if (ev.status === 'error' || ev.kind === 'error') return 'error';
  return 'success';
}

function renderThoughtItems(events: AgentStreamEvent[], settled = false) {
  const recent = events.slice(-30);
  return recent.map((ev) => ({
    key: String(ev.seq),
    title: ev.title,
    description: ev.detail ? (ev.detail.length > 220 ? `${ev.detail.slice(0, 220)}…` : ev.detail) : undefined,
    status: mapEventStatus(ev, settled),
    icon:
      ev.status === 'running' && !settled ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-700" />
      ) : ev.kind === 'error' || ev.status === 'error' ? (
        <AlertCircle className="h-3.5 w-3.5 text-red-500" />
      ) : ev.kind === 'thinking' ? (
        <Brain className="h-3.5 w-3.5 text-zinc-600" />
      ) : ev.kind === 'tool_call' || ev.kind === 'tool_result' ? (
        <Wrench className="h-3.5 w-3.5 text-zinc-600" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
      ),
  }));
}

/**
 * 中部 Agent 对话与实时思维链过程流（视觉对齐建站向导）。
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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!live.running) return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live.running]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, live.events.length, live.running, live.phaseText]);

  const thinkingEvents = useMemo(
    () => live.events.filter((ev) => ev.kind === 'thinking' && ev.detail),
    [live.events],
  );
  const latestThinking = thinkingEvents[thinkingEvents.length - 1] || null;

  const latestActiveError = useMemo(() => {
    for (let i = live.events.length - 1; i >= 0; i -= 1) {
      const ev = live.events[i];
      if (ev.kind === 'error') return ev;
      if (ev.kind === 'tool_call' || ev.kind === 'tool_result' || ev.kind === 'text') return null;
    }
    return null;
  }, [live.events]);
  const elapsedSec =
    live.running && live.startedAtMs ? Math.max(0, Math.floor((nowMs - live.startedAtMs) / 1000)) : 0;
  const quietSec =
    live.running && live.lastActivityAtMs
      ? Math.max(0, Math.floor((nowMs - live.lastActivityAtMs) / 1000))
      : 0;

  return (
    <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-6">
      {messages.length === 0 && !live.running && (
        <div className="rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
          <div className="mb-2 flex items-center gap-2 text-zinc-900">
            <Sparkles className="h-4 w-4 text-zinc-900" />
            <span className="text-sm font-semibold tracking-tight sm:text-base">
              站点 AI 构建与改版对话
            </span>
          </div>
          <p className="text-[15px] leading-relaxed text-zinc-600">
            在下方发送构建或修改指令，后台 Agent 将改写页面与数据并在右侧预览热更新。也可开启点选定位元素，再在输入框写清需求。
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {quickPrompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onPickQuickPrompt(p)}
                className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-left text-sm font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-white"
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
            <div className="flex max-w-[88%] items-start gap-2 rounded-2xl rounded-tr-sm bg-zinc-900 px-4 py-3 text-sm leading-relaxed text-zinc-50 shadow-lg shadow-zinc-900/15">
              <span className="whitespace-pre-wrap">{msg.content}</span>
              <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
            </div>
          </div>
        ) : (
          <div key={msg.id} className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-zinc-500">
              <div className="flex items-center gap-1.5">
                <Bot className="h-3.5 w-3.5 text-zinc-700" />
                <span>{msg.agentId === 'opencode_agent' ? 'OpenCode Agent' : 'CIZHENYU Agent'}</span>
                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <span className="rounded-md bg-[#fafaf8] px-1.5 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200">
                    调用 {msg.toolCalls.length} 项工具
                  </span>
                )}
              </div>

              {(msg.checkpointBeforeId || msg.checkpointId || msg.checkpointHash) && (
                <Popconfirm
                  title="回退到本轮开始前？"
                  description="将站点工作区恢复至本轮开始前的快照（回退前会自动备份当前改动）。"
                  okText="确认回退"
                  cancelText="取消"
                  onConfirm={() =>
                    onRestoreCheckpoint(
                      (msg.checkpointBeforeId || msg.checkpointId || msg.checkpointHash)!,
                    )
                  }
                >
                  <button
                    type="button"
                    disabled={restoringCheckpoint || live.running}
                    className="inline-flex items-center gap-1 rounded-full border border-zinc-300/80 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white disabled:opacity-40"
                  >
                    <History className="h-3 w-3" />
                    <span>回退</span>
                  </button>
                </Popconfirm>
              )}
            </div>

            {msg.steps && msg.steps.length > 0 && (
              <details className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3.5 py-2.5">
                <summary className="cursor-pointer select-none text-xs font-medium text-zinc-600">
                  查看本轮思考与构建过程（{msg.steps.length} 条记录）
                </summary>
                <div className="mt-2.5">
                  <ThoughtChain size="small" items={renderThoughtItems(msg.steps, true)} />
                </div>
              </details>
            )}

            <div
              className={`rounded-2xl rounded-tl-sm border px-4 py-3 sm:px-5 sm:py-4 ${
                msg.ok === false
                  ? 'border-red-200 bg-red-50/70 text-red-800'
                  : 'border-white/70 bg-white/80 text-zinc-800 shadow-[0_8px_24px_rgba(24,24,27,0.04)] backdrop-blur-sm'
              }`}
            >
              <ChatMarkdown content={msg.content} tone={msg.ok === false ? 'error' : 'default'} />
            </div>
          </div>
        ),
      )}

      {live.running && (
        <div
          className={`space-y-3 rounded-[28px] border p-4 shadow-[0_30px_80px_rgba(24,24,27,0.06)] backdrop-blur-md sm:p-5 ${
            live.stopping
              ? 'border-amber-300/90 bg-amber-50/70'
              : 'border-white/70 bg-white/80'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex min-w-0 items-center gap-2 text-sm font-semibold ${
                live.stopping ? 'text-amber-900' : 'text-zinc-900'
              }`}
            >
              {live.stopping ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-600" />
              ) : (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-500 opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-zinc-900" />
                </span>
              )}
              <span className="truncate">{live.phaseText || '无头 Agent 正在构建站点…'}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {live.currentTool && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fafaf8] px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200">
                  <Wrench className="h-2.5 w-2.5" />
                  <span className="max-w-[130px] truncate">{live.currentTool}</span>
                </span>
              )}
              {live.stepCount > 0 && (
                <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  步骤 {live.stepCount}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 ring-1 ring-zinc-200">
                <Clock className="h-2.5 w-2.5 text-zinc-600" />
                {formatElapsed(elapsedSec)}
              </span>
            </div>
          </div>

          {latestActiveError && (
            <div className="rounded-2xl border border-red-300 bg-red-50/90 px-3.5 py-2.5 text-sm text-red-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-red-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{latestActiveError.title}</span>
                </div>
                <span className="rounded-full border border-red-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-red-700">
                  请在输入区切换模型，或到 Deploy 顶栏「模型与接入」配置 Free Token / 直连
                </span>
              </div>
              {latestActiveError.detail && (
                <div className="mt-1.5 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-red-800/95">
                  {latestActiveError.detail}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3.5 py-3">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800">
              <span className="inline-flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 animate-pulse text-zinc-600" />
                <span>实时思考过程</span>
              </span>
              {thinkingEvents.length > 0 && (
                <span className="text-[11px] font-normal text-zinc-500">
                  已捕获 {thinkingEvents.length} 段思考
                </span>
              )}
            </div>
            <div className="max-h-[140px] overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-zinc-700">
              {latestThinking?.detail ||
                'Agent 正在读取站点蓝图、专属 Skill 与目录上下文，构思整体视觉层级与代码方案，稍后将逐步写入页面文件…'}
            </div>
          </div>

          {live.events.length > 0 && (
            <div className="max-h-[260px] overflow-y-auto rounded-2xl border border-zinc-200 bg-white/95 p-3">
              <ThoughtChain size="small" items={renderThoughtItems(live.events, !live.running)} />
            </div>
          )}

          {quietSec >= 6 && (
            <div className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2 text-xs text-zinc-600 ring-1 ring-zinc-200">
              <Loader2 className="h-3 w-3 shrink-0 animate-spin text-zinc-700" />
              <span>
                模型仍在后台深度思考并生成完整页面代码（任务正常运行中，已耗时{' '}
                {formatElapsed(elapsedSec)}
                ），请耐心等待，无需刷新或关闭页面。
              </span>
            </div>
          )}
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
