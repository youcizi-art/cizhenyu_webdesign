import { X } from 'lucide-react';

export interface WorkspaceNoticeProps {
  notice: { kind: 'success' | 'error' | 'info'; text: string };
  onDismiss: () => void;
}

export function WorkspaceNotice({ notice, onDismiss }: WorkspaceNoticeProps) {
  return (
    <div
      className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2 text-xs font-medium ${
        notice.kind === 'error'
          ? 'border-red-200 bg-red-50 text-red-700'
          : notice.kind === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-zinc-200 bg-white/80 text-zinc-800'
      }`}
    >
      <span>{notice.text}</span>
      <button type="button" onClick={onDismiss} className="rounded p-0.5 hover:bg-black/5">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
