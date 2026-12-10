import { Blocks, Check, Lock, RotateCcw } from 'lucide-react';
import type { ModuleGroupSpec, SiteModuleItem } from '../../types/studio';

export interface ModuleSelectorCardProps {
  siteTypeName: string;
  groups: ModuleGroupSpec[];
  modules: SiteModuleItem[];
  selectedModules: string[];
  presetLabel: string;
  onToggleModule: (moduleId: string) => void;
  onSelectAll: () => void;
  onResetPreset: () => void;
}

/**
 * 通用多站点类型功能模块勾选矩阵：按当前站点类型动态展示适配的 CMS 集合与会员交互能力。
 */
export function ModuleSelectorCard({
  siteTypeName,
  groups,
  modules,
  selectedModules,
  presetLabel,
  onToggleModule,
  onSelectAll,
  onResetPreset,
}: ModuleSelectorCardProps) {
  const selectedSet = new Set(selectedModules);

  return (
    <section className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Blocks className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
              3. 站点栏目与功能模块
            </h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
              已选 {selectedModules.length} / {modules.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            当前站点类型「{siteTypeName}」，已按「{presetLabel}」自动预选推荐模块，可自由增删；保存时同步编译 CMS 集合契约。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSelectAll}
            className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
          >
            全选当前可用
          </button>
          <button
            type="button"
            onClick={onResetPreset}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>恢复默认推荐</span>
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {groups.map((grp) => {
          const items = modules.filter((m) => m.group === grp.id);
          if (items.length === 0) return null;
          return (
            <div key={grp.id}>
              <div className="mb-2.5 flex items-baseline gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-800">
                  {grp.label}
                </h3>
                <span className="text-[11px] text-zinc-400">{grp.description}</span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((mod) => {
                  const checked = selectedSet.has(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={mod.locked}
                      onClick={() => onToggleModule(mod.id)}
                      className={`group flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        checked
                          ? 'border-blue-500/70 bg-blue-50/40 ring-1 ring-blue-500/15'
                          : 'border-zinc-200/80 bg-white hover:border-zinc-300 hover:bg-zinc-50/60'
                      } ${mod.locked ? 'cursor-default opacity-95' : 'cursor-pointer'}`}
                    >
                      <div
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                          checked
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-zinc-300 bg-white text-transparent group-hover:border-zinc-400'
                        }`}
                      >
                        {mod.locked ? <Lock className="h-2.5 w-2.5" /> : <Check className="h-3 w-3" />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold text-zinc-900">
                            {mod.name}
                          </span>
                          <code className="shrink-0 rounded bg-zinc-100 px-1 py-0.5 text-[10px] text-zinc-500">
                            {mod.isFeatureOnly ? '会员特性' : mod.logical}
                          </code>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                          {mod.shortDesc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
