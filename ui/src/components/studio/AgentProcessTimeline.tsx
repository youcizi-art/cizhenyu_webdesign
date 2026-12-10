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

export interface AgentProcessTimelineProps {
  messages: ChatMessage[];
  live: LiveBuildState;
  quickPrompts: string[];
  restoringCheckpoint: boolean;
  onPickQuickPrompt: (text: string) => void;
  onRestoreCheckpoint: (hash: string) => void;
  onOpenModelSettings?: () => void;
}

function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function mapEventStatus(ev: AgentStreamEvent): 'pending' | 'success' | 'error' {
  if (ev.status === 'running') return 'pending';
  if (ev.status === 'error' || ev.kind === 'error') return 'error';
  return 'success';
}

function renderThoughtItems(events: AgentStreamEvent[]) {
  const recent = events.slice(-30);
  return recent.map((ev) => ({
    key: String(ev.seq),
    title: ev.title,
    description: ev.detail ? (ev.detail.length > 220 ? `${ev.detail.slice(0, 220)}…` : ev.detail) : undefined,
    status: mapEventStatus(ev),
    icon:
      ev.status === 'running' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
      ) : ev.kind === 'error' ? (
        <AlertCircle className="h-3.5 w-3.5 text-red-500" />
      ) : ev.kind === 'thinking' ? (
        <Brain className="h-3.5 w-3.5 text-violet-600" />
      ) : ev.kind === 'tool_call' || ev.kind === 'tool_result' ? (
        <Wrench className="h-3.5 w-3.5 text-indigo-600" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
      ),
  }));
}

/**
 * 中部 Agent 对话与实时思维链过程流：
 * 实时展示思考过程、工具调用、文件落地与运行秒表，并在任意历史轮次支持一键回退 Git Checkpoint 快照。
 */
export function AgentProcessTimeline({
  messages,
  live,
  quickPrompts,
  restoringCheckpoint,
  onPickQuickPrompt,
  onRestoreCheckpoint,
  onOpenModelSettings,
}: AgentProcessTimelineProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // 构建期间每秒刷新计时器，直观反馈任务仍在活跃运行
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

  // 若最近一次关键事件为请求错误/重试告警（且之后尚无 tool_call/text 恢复），醒目置顶展示
  const latestActiveError = useMemo(() => {
    for (let i = live.events.length - 1; i >= 0; i -= 1) {
      const ev = live.events[i];
      if (ev.kind === 'error') return ev;
      if (ev.kind === 'tool_call' || ev.kind === 'tool_result' || ev.kind === 'text') return null;
    }
    return null;
  }, [live.events]);
  const elapsedSec = live.running && live.startedAtMs ? Math.max(0, Math.floor((nowMs - live.startedAtMs) / 1000)) : 0;
  const quietSec = live.running && live.lastActivityAtMs ? Math.max(0, Math.floor((nowMs - live.lastActivityAtMs) / 1000)) : 0;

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
                  查看本轮思考与构建过程（{msg.steps.length} 条记录）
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
        <div
          className={`space-y-2.5 rounded-2xl border p-3.5 shadow-xs ${
            live.stopping
              ? 'border-amber-300/90 bg-amber-50/60'
              : 'border-blue-200/90 bg-blue-50/40'
          }`}
        >
          {/* 顶部实时状态与计时器 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex min-w-0 items-center gap-2 text-xs font-semibold ${
                live.stopping ? 'text-amber-900' : 'text-blue-950'
              }`}
            >
              {live.stopping ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-600" />
              ) : (
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-blue-600" />
                </span>
              )}
              <span className="truncate">{live.phaseText || '无头 Agent 正在构建站点…'}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {live.currentTool && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
                  <Wrench className="h-2.5 w-2.5" />
                  <span className="max-w-[130px] truncate">{live.currentTool}</span>
                </span>
              )}
              {live.stepCount > 0 && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  步骤 {live.stepCount}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 ring-1 ring-blue-200/80">
                <Clock className="h-2.5 w-2.5 text-blue-600" />
                {formatElapsed(elapsedSec)}
              </span>
            </div>
          </div>

          {/* 实时请求错误 / 重试延迟告警条（与原生 Agent UI 同步） */}
          {latestActiveError && (
            <div className="rounded-xl border border-red-300 bg-red-50/90 px-3 py-2.5 text-xs text-red-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-red-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{latestActiveError.title}</span>
                </div>
                {onOpenModelSettings && (
                  <button
                    type="button"
                    onClick={onOpenModelSettings}
                    className="rounded-md border border-red-300 bg-white px-2 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-100/70"
                  >
                    切换模型 / 配置 Free Token
                  </button>
                )}
              </div>
              {latestActiveError.detail && (
                <div className="mt-1 whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-red-800/95">
                  {latestActiveError.detail}
                </div>
              )}
            </div>
          )}

          {/* 专属实时思考过程区 */}
          <div className="rounded-xl border border-violet-200/70 bg-violet-50/55 px-3 py-2.5">
            <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-violet-900">
              <span className="inline-flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5 animate-pulse text-violet-600" />
                <span>实时思考过程</span>
              </span>
              {thinkingEvents.length > 0 && (
                <span className="text-[10px] font-normal text-violet-600">
                  已捕获 {thinkingEvents.length} 段思考
                </span>
              )}
            </div>
            <div className="max-h-[140px] overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-violet-950/90">
              {latestThinking?.detail ||
                'Agent 正在读取站点蓝图、专属 Skill 与目录上下文，构思整体视觉层级与代码方案，稍后将逐步写入页面文件…'}
            </div>
          </div>

          {/* 实时步骤与工具调用时间线 */}
          {live.events.length > 0 && (
            <div className="max-h-[260px] overflow-y-auto rounded-xl bg-white/95 p-2.5 ring-1 ring-blue-100">
              <ThoughtChain size="small" items={renderThoughtItems(live.events)} />
            </div>
          )}

          {/* 深度推理等待安抚提示 */}
          {quietSec >= 6 && (
            <div className="flex items-center gap-2 rounded-lg bg-white/75 px-2.5 py-1.5 text-[11px] text-zinc-600 ring-1 ring-blue-100">
              <Loader2 className="h-3 w-3 shrink-0 animate-spin text-blue-600" />
              <span>
                模型仍在后台深度思考并生成完整页面代码（任务正常运行中，已耗时 {formatElapsed(elapsedSec)}），请耐心等待，无需刷新或关闭页面。
              </span>
            </div>
          )}
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
