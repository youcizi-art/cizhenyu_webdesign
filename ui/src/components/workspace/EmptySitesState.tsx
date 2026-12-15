import { FolderPlus, Layers } from 'lucide-react';

export interface EmptySitesStateProps {
  sitesRoot?: string;
  onCreate: () => void;
}

export function EmptySitesState({ sitesRoot, onCreate }: EmptySitesStateProps) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md rounded-3xl border border-zinc-200/80 bg-white p-10 shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-sm">
          <Layers className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-900">开始构建你的下一代站点</h1>
        <p className="mt-2 text-xs leading-relaxed text-zinc-500">
          统一向导完成定位与蓝图配置，也可在类型步骤直接进入 Agent。站点目录：{' '}
          <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-700">
            {sitesRoot || '{workRoot}/sites'}
          </code>
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.98]"
        >
          <FolderPlus className="h-4 w-4" />
          <span>新建站点项目</span>
        </button>
      </div>
    </main>
  );
}
