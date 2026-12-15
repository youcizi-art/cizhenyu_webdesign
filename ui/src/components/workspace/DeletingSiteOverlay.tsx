import { Loader2 } from 'lucide-react';

export interface DeletingSiteOverlayProps {
  siteKey: string;
}

export function DeletingSiteOverlay({ siteKey }: DeletingSiteOverlayProps) {
  return (
    <div
      role="status"
      aria-live="assertive"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950/40 backdrop-blur-xs"
    >
      <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-2xl border border-zinc-200/80 bg-white px-6 py-7 text-center shadow-2xl">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <h3 className="text-sm font-semibold text-zinc-900">正在物理删除站点「{siteKey}」…</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
          正在停止关联进程、同步清理底层 Agent 会话并移除本地磁盘目录，请稍候。
        </p>
      </div>
    </div>
  );
}
