import { Loader2 } from 'lucide-react';

export interface WorkspaceLoadingOverlayProps {
  /** when true, cover only the parent (relative) instead of the full viewport */
  embedded?: boolean;
}

/**
 * Minimal async wait: spinner + "loading..." over a blurred backdrop (no card).
 */
export function WorkspaceLoadingOverlay({ embedded = false }: WorkspaceLoadingOverlayProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="loading"
      className={
        embedded
          ? 'absolute inset-0 z-40 flex items-center justify-center bg-[#f3f1ec]/55 backdrop-blur-sm'
          : 'fixed inset-0 z-[90] flex items-center justify-center bg-zinc-950/20 backdrop-blur-sm'
      }
    >
      <div className="flex items-center gap-2 text-zinc-800">
        <Loader2 className="h-5 w-5 animate-spin" strokeWidth={2} />
        <span className="text-sm font-medium tracking-wide">loading...</span>
      </div>
    </div>
  );
}
