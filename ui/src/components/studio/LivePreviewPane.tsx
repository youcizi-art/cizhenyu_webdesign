import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Square,
  Tablet,
} from 'lucide-react';
import type { SiteProject } from '../../types/studio';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

export interface LivePreviewPaneProps {
  site: SiteProject;
  isBuilding: boolean;
  previewBusy: boolean;
  fileChangeTick: number;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onOpenExternal: (url: string) => void;
  onRetryInstall: () => void;
  onActivePathChange?: (path: string) => void;
}

/**
 * 右侧实时预览画布：仿真浏览器地址栏、桌面/平板/手机响应式视口切换与 Astro HMR 热更新联动。
 */
export function LivePreviewPane({
  site,
  isBuilding,
  previewBusy,
  fileChangeTick,
  onStartPreview,
  onStopPreview,
  onOpenExternal,
  onRetryInstall,
  onActivePathChange,
}: LivePreviewPaneProps) {
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [routePath, setRoutePath] = useState<string>(`/${site.defaultLocale || 'en-US'}/`);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  useEffect(() => {
    const def = `/${site.defaultLocale || 'en-US'}/`;
    setRoutePath(def);
    onActivePathChange?.(def);
  }, [site.siteKey, site.defaultLocale, onActivePathChange]);

  // Agent 修改站点文件时自动触发温和刷新（配合 Astro 原生 HMR）
  useEffect(() => {
    if (fileChangeTick > 0 && site.preview?.running) {
      setReloadNonce((n) => n + 1);
    }
  }, [fileChangeTick, site.preview?.running]);

  const baseUrl = site.preview?.url ? site.preview.url.replace(/\/$/, '') : '';
  const normalizedPath = routePath.startsWith('/') ? routePath : `/${routePath}`;
  const iframeSrc = baseUrl ? `${baseUrl}${normalizedPath}?_wd=${reloadNonce}` : '';

  const widthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full';

  return (
    <div className="flex h-full flex-col bg-zinc-100/70">
      {/* 仿真浏览器控制栏 */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-zinc-100 p-0.5">
            <button
              type="button"
              title="桌面视口"
              onClick={() => setViewport('desktop')}
              className={`rounded p-1 transition ${
                viewport === 'desktop' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="平板视口"
              onClick={() => setViewport('tablet')}
              className={`rounded p-1 transition ${
                viewport === 'tablet' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Tablet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="移动端视口"
              onClick={() => setViewport('mobile')}
              className={`rounded p-1 transition ${
                viewport === 'mobile' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex min-w-0 flex-1 items-center rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs">
            <span className="shrink-0 text-zinc-400">
              {baseUrl || 'http://127.0.0.1:4321'}
            </span>
            <input
              value={routePath}
              onChange={(e) => {
                setRoutePath(e.target.value);
                onActivePathChange?.(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setReloadNonce((n) => n + 1);
              }}
              className="min-w-0 flex-1 bg-transparent text-zinc-800 outline-none"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {site.preview?.running ? (
            <>
              <button
                type="button"
                title="刷新预览"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="在系统浏览器中打开"
                onClick={() => onOpenExternal(`${baseUrl}${normalizedPath}`)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={previewBusy}
                onClick={onStopPreview}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
              >
                <Square className="h-3 w-3 text-red-500" />
                <span>停止</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={previewBusy || site.installStatus !== 'ready'}
              onClick={onStartPreview}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-zinc-900 px-2.5 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-45"
            >
              {previewBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span>{previewBusy ? '启动中…' : '启动实时预览'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 预览视口内容 */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3">
        {site.preview?.running && iframeSrc ? (
          <div
            className={`relative h-full overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-sm transition-all duration-200 ${widthClass}`}
          >
            {isBuilding && (
              <div className="pointer-events-none absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-zinc-900/85 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                <Loader2 className="h-3 w-3 animate-spin text-blue-400" />
                <span>Agent 实时更新中…</span>
              </div>
            )}
            <iframe
              key={`${site.siteKey}-${baseUrl}`}
              title={`Preview ${site.siteKey}`}
              src={iframeSrc}
              className="h-full w-full border-0 bg-white"
            />
          </div>
        ) : (
          <div className="flex max-w-md flex-col items-center rounded-2xl border border-zinc-200/80 bg-white p-8 text-center shadow-xs">
            {site.installStatus === 'installing' ? (
              <>
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-blue-600" />
                <h3 className="text-sm font-semibold text-zinc-900">正在后台安装 Astro v7 依赖</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                  依赖安装完成后即可在此画布中实时预览站点效果；你现在就可以在左侧让 Agent 开始编写代码。
                </p>
              </>
            ) : site.installStatus === 'error' ? (
              <>
                <h3 className="text-sm font-semibold text-red-700">站点依赖安装异常</h3>
                <p className="mt-1.5 text-xs text-zinc-500">{site.installError || '请点击下方按钮重试安装'}</p>
                <button
                  type="button"
                  onClick={onRetryInstall}
                  className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  重新安装依赖
                </button>
              </>
            ) : (
              <>
                <Monitor className="mb-3 h-8 w-8 text-zinc-400" />
                <h3 className="text-sm font-semibold text-zinc-900">实时预览尚未启动</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                  启动本地 Astro Dev Server 后，Agent 每次修改页面与样式都将自动热更新显示在这里。
                </p>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={onStartPreview}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
                >
                  {previewBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{previewBusy ? '正在启动预览服务…' : '启动实时预览'}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
