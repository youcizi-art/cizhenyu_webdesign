import { CheckCircle2, Loader2, X, XCircle } from 'lucide-react';

export type CmsJobKind = 'bootstrap-cms' | 'inject-seed';

export type CmsJobStepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';

export type CmsJobStep = {
  id: string;
  label: string;
  status: CmsJobStepStatus;
  detail?: string;
};

export type CmsJobOverlayState = {
  kind: CmsJobKind;
  title: string;
  running: boolean;
  steps: CmsJobStep[];
  outcome: 'idle' | 'success' | 'error';
  message: string;
  logs: string[];
};

export function createBootstrapJobSteps(): CmsJobStep[] {
  return [
    { id: 'contract', label: '读取 collections.contract.ts 契约', status: 'pending' },
    { id: 'connect', label: '连接 CMS 并校验登录态', status: 'pending' },
    { id: 'models', label: '按契约创建/更新模型与集合', status: 'pending' },
    { id: 'frontend', label: '登记 FrontendSite', status: 'pending' },
    { id: 'refresh', label: '刷新站点状态', status: 'pending' },
  ];
}

export function createInjectSeedJobSteps(): CmsJobStep[] {
  return [
    { id: 'scan', label: '扫描站点 seed/ 目录', status: 'pending' },
    { id: 'media', label: '上传媒体资源', status: 'pending' },
    { id: 'docs', label: '灌入多语种文档数据', status: 'pending' },
    { id: 'verify', label: '校验写入结果', status: 'pending' },
  ];
}

export function jobTitle(kind: CmsJobKind): string {
  return kind === 'bootstrap-cms' ? '按契约创建模型/集合' : '一键灌入 seed/ 数据';
}

/** 将当前 running 步推进到下一步；全部完成后保持最后一步 running 直至外部 finalize */
export function advanceJobSteps(steps: CmsJobStep[]): CmsJobStep[] {
  const runningIdx = steps.findIndex((s) => s.status === 'running');
  const pendingIdx = steps.findIndex((s) => s.status === 'pending');
  if (runningIdx < 0) {
    if (pendingIdx < 0) return steps;
    return steps.map((s, i) => (i === pendingIdx ? { ...s, status: 'running' } : s));
  }
  if (pendingIdx < 0) return steps;
  return steps.map((s, i) => {
    if (i === runningIdx) return { ...s, status: 'done' };
    if (i === pendingIdx) return { ...s, status: 'running' };
    return s;
  });
}

export function finalizeJobSteps(
  steps: CmsJobStep[],
  outcome: 'success' | 'error',
  errorDetail?: string,
): CmsJobStep[] {
  if (outcome === 'success') {
    return steps.map((s) =>
      s.status === 'pending' || s.status === 'running' ? { ...s, status: 'done' } : s,
    );
  }
  let marked = false;
  return steps.map((s) => {
    if (s.status === 'running' && !marked) {
      marked = true;
      return { ...s, status: 'error', detail: errorDetail };
    }
    if (s.status === 'pending') return { ...s, status: 'skipped' };
    return s;
  });
}

function StepIcon({ status }: { status: CmsJobStepStatus }) {
  if (status === 'running') {
    return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-800" />;
  }
  if (status === 'done') {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
  if (status === 'error') {
    return <XCircle className="h-4 w-4 shrink-0 text-rose-600" />;
  }
  return (
    <span
      className={`h-4 w-4 shrink-0 rounded-full border ${
        status === 'skipped' ? 'border-zinc-200 bg-zinc-50' : 'border-zinc-300 bg-white'
      }`}
    />
  );
}

export interface CmsJobOverlayProps {
  job: CmsJobOverlayState;
  onClose: () => void;
}

/**
 * CMS 建表 / seed 灌入进度与结果弹出层：成败信息都留在层内，不打断向导步骤。
 */
export function CmsJobOverlay({ job, onClose }: CmsJobOverlayProps) {
  const canClose = !job.running;

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-zinc-900/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cms-job-title"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-[28px] border border-white/70 bg-[#fafaf8] shadow-[0_30px_80px_rgba(24,24,27,0.18)]">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              CMS 操作
            </p>
            <h2 id="cms-job-title" className="mt-1 text-base font-semibold tracking-tight text-zinc-900">
              {job.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={!canClose}
            aria-label="关闭"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[min(60vh,420px)] space-y-4 overflow-auto px-5 py-4 sm:px-6">
          <ol className="space-y-2.5">
            {job.steps.map((s) => (
              <li
                key={s.id}
                className={`flex items-start gap-3 rounded-2xl px-3 py-2.5 ${
                  s.status === 'running'
                    ? 'bg-zinc-900/[0.04] ring-1 ring-zinc-900/10'
                    : s.status === 'error'
                      ? 'bg-rose-50/80 ring-1 ring-rose-200/80'
                      : ''
                }`}
              >
                <StepIcon status={s.status} />
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-sm font-medium ${
                      s.status === 'pending' || s.status === 'skipped'
                        ? 'text-zinc-400'
                        : 'text-zinc-900'
                    }`}
                  >
                    {s.label}
                  </p>
                  {s.detail ? (
                    <p className="mt-0.5 text-xs leading-relaxed text-rose-700">{s.detail}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>

          {job.message ? (
            <div
              className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                job.outcome === 'error'
                  ? 'border border-rose-200 bg-rose-50/80 text-rose-900'
                  : job.outcome === 'success'
                    ? 'border border-emerald-200 bg-emerald-50/80 text-emerald-900'
                    : 'border border-zinc-200 bg-white text-zinc-700'
              }`}
            >
              {job.message}
            </div>
          ) : null}

          {job.logs.length > 0 ? (
            <pre className="max-h-40 overflow-auto rounded-2xl border border-zinc-200 bg-zinc-950 px-3 py-3 font-mono text-[11px] leading-relaxed text-zinc-100">
              {job.logs.join('\n')}
            </pre>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-200/80 px-5 py-3.5 sm:px-6">
          {job.running ? (
            <p className="mr-auto text-xs text-zinc-500">执行中，请稍候…</p>
          ) : (
            <p className="mr-auto text-xs text-zinc-500">
              {job.outcome === 'success' ? '已完成' : job.outcome === 'error' ? '已结束（失败）' : ''}
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={!canClose}
            className="inline-flex cursor-pointer items-center rounded-full bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {job.running ? '处理中…' : '关闭'}
          </button>
        </div>
      </div>
    </div>
  );
}
