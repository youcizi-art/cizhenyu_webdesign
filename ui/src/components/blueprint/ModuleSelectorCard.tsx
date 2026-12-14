import { Check, Lock, RotateCcw } from 'lucide-react';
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
 * 栏目与功能模块勾选矩阵。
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-zinc-600">
            已按「{siteTypeName}
            {presetLabel ? ` · ${presetLabel}` : ''}」预选{' '}
            <span className="font-semibold text-zinc-900">
              {selectedModules.length}/{modules.length}
            </span>{' '}
            个模块，可按需增删。
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSelectAll}
            className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
          >
            全选
          </button>
          <button
            type="button"
            onClick={onResetPreset}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
          >
            <RotateCcw className="h-3 w-3" />
            恢复推荐
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {groups.map((grp) => {
          const items = modules.filter((m) => m.group === grp.id);
          if (items.length === 0) return null;
          return (
            <div key={grp.id}>
              <div className="mb-2.5">
                <h3 className="text-sm font-medium text-zinc-800">{grp.label}</h3>
                <p className="mt-0.5 text-xs text-zinc-500">{grp.description}</p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {items.map((mod) => {
                  const checked = selectedSet.has(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      disabled={mod.locked}
                      onClick={() => onToggleModule(mod.id)}
                      className={`group flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition ${
                        checked
                          ? 'border-zinc-900 bg-zinc-900 text-white'
                          : 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
                      } ${mod.locked ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          checked
                            ? 'bg-white text-zinc-900'
                            : 'border border-zinc-300 bg-white'
                        }`}
                      >
                        {mod.locked ? (
                          <Lock className="h-2.5 w-2.5 text-zinc-500" />
                        ) : checked ? (
                          <Check className="h-3 w-3" strokeWidth={3} />
                        ) : null}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{mod.name}</span>
                        <span
                          className={`mt-1 block text-[12px] leading-relaxed ${
                            checked ? 'text-zinc-400' : 'text-zinc-500'
                          }`}
                        >
                          {mod.shortDesc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
