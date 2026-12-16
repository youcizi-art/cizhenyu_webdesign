import { FolderPlus, Layers } from 'lucide-react';

export interface EmptySitesStateProps {
  sitesRoot?: string;
  hasExistingSites?: boolean;
  onCreate: () => void;
}

export function EmptySitesState({
  sitesRoot,
  hasExistingSites = false,
  onCreate,
}: EmptySitesStateProps) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-[#f3f1ec] p-6 text-center">
      <div className="max-w-md rounded-[28px] border border-white/70 bg-white/80 p-10 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg shadow-zinc-900/15">
          <Layers className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-900">
          {hasExistingSites ? '请选择要打开的站点项目' : '开始构建你的下一代站点'}
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-600">
          {hasExistingSites ? (
            <>
              从左上角下拉选择已有站点，或新建项目。站点目录：{' '}
              <code className="rounded-md bg-[#fafaf8] px-1.5 py-0.5 text-zinc-700 ring-1 ring-zinc-200">
                {sitesRoot || '{workRoot}/sites'}
              </code>
            </>
          ) : (
            <>
              统一向导完成定位与蓝图配置；拉取站点模板后即可进入 Agent。站点目录：{' '}
              <code className="rounded-md bg-[#fafaf8] px-1.5 py-0.5 text-zinc-700 ring-1 ring-zinc-200">
                {sitesRoot || '{workRoot}/sites'}
              </code>
            </>
          )}
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 active:scale-[0.98]"
        >
          <FolderPlus className="h-4 w-4" />
          <span>新建站点项目</span>
        </button>
      </div>
    </main>
  );
}
