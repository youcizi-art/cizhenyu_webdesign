import { Loader2 } from 'lucide-react';

export interface WorkspaceLoadingOverlayProps {
  /** short status copy shown under the spinner */
  label?: string;
  /** when true, cover only the parent (relative) instead of the full viewport */
  embedded?: boolean;
}

/**
 * Async wait feedback for bootstrap / site switch / session switch.
 */
export function WorkspaceLoadingOverlay({
  label = '正在加载…',
  embedded = false,
}: WorkspaceLoadingOverlayProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={
        embedded
          ? 'absolute inset-0 z-40 flex items-center justify-center bg-[#f3f1ec]/80 backdrop-blur-[2px]'
          : 'fixed inset-0 z-[90] flex items-center justify-center bg-zinc-950/25 backdrop-blur-xs'
      }
    >
      <div className="mx-4 flex w-full max-w-xs flex-col items-center rounded-2xl border border-zinc-200/80 bg-white/95 px-6 py-6 text-center shadow-xl shadow-zinc-900/10">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-800">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <p className="text-sm font-medium text-zinc-900">{label}</p>
      </div>
    </div>
  );
}
