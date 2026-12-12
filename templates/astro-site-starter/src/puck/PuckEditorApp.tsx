import { useCallback, useEffect, useState } from 'react';
import { Puck, type Data } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import { Check, Loader2, Save, Sparkles } from 'lucide-react';
import {
  PuckSiteDataProvider,
  type PuckSiteDataContextValue,
} from '@/blocks/siteContext';
import { puckConfig } from './puck.config';

export interface PuckEditorAppProps {
  pageKey: string;
  locale: string;
  initialData: Data;
  siteData: PuckSiteDataContextValue;
}

/**
 * 开发态 Puck 可视化画布（仅 import.meta.env.DEV 可访问）：
 * - 直接读写站点 seed/pages/<pageKey>.json（0 Token、毫秒级保存）；
 * - 选中区块后支持「AI 优化此区块」，通过 postMessage 联动外层 WebDesign Studio AI 副驾驶。
 */
export function PuckEditorApp({
  pageKey,
  locale,
  initialData,
  siteData,
}: PuckEditorAppProps) {
  const [data, setData] = useState<Data>(initialData);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const persistPage = useCallback(
    async (nextData: Data) => {
      setSaving(true);
      setSaveError(null);
      try {
        const res = await fetch(
          `/api/__webdesign/page?pageKey=${encodeURIComponent(pageKey)}&locale=${encodeURIComponent(locale)}`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: nextData }),
          },
        );
        const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        if (!res.ok || json?.ok === false) {
          throw new Error(json?.error || `保存失败 (${res.status})`);
        }
        setSavedAt(new Date().toLocaleTimeString());
        if (window.parent !== window) {
          window.parent.postMessage(
            { type: 'webdesign:page-saved', pageKey, locale },
            '*',
          );
        }
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : String(err));
      } finally {
        setSaving(false);
      }
    },
    [pageKey, locale],
  );

  // 支持 Ctrl+S / Cmd+S 快捷键即时落盘
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void persistPage(data);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, persistPage]);

  const requestAiBlockOptimize = () => {
    if (window.parent === window) return;
    window.parent.postMessage(
      {
        type: 'webdesign:ai-optimize-page',
        pageKey,
        locale,
      },
      '*',
    );
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-zinc-50">
      <PuckSiteDataProvider value={{ ...siteData, isEditor: true }}>
        <Puck
          config={puckConfig}
          data={data}
          onChange={(next) => setData(next)}
          onPublish={(next) => {
            setData(next);
            void persistPage(next);
          }}
          overrides={{
            headerActions: ({ children }) => (
              <div className="flex items-center gap-2">
                {saveError && (
                  <span className="max-w-[200px] truncate rounded-md bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700">
                    {saveError}
                  </span>
                )}
                {savedAt && !saveError && (
                  <span className="hidden items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 sm:inline-flex">
                    <Check className="h-3 w-3" />
                    已保存 {savedAt}
                  </span>
                )}
                <button
                  type="button"
                  onClick={requestAiBlockOptimize}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI 优化本页</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void persistPage(data)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>保存画布</span>
                </button>
                <div className="hidden">{children}</div>
              </div>
            ),
          }}
        />
      </PuckSiteDataProvider>
    </div>
  );
}
