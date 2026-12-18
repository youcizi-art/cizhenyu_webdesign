import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Eye,
  Home,
  Loader2,
  Monitor,
  Play,
  Puzzle,
  RefreshCw,
  Smartphone,
  Square,
  Tablet,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import type { PickedElementInfo, SiteBlueprint, SiteProject } from '../../types/studio';
import { PreviewWidgetsPanel } from './PreviewWidgetsPanel';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';

export interface LivePreviewPaneProps {
  site: SiteProject;
  blueprint?: SiteBlueprint | null;
  widgetsBusy?: boolean;
  isBuilding: boolean;
  previewBusy: boolean;
  fileChangeTick: number;
  pendingBuildPrompt?: string | null;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onClosePane: () => void;
  onOpenExternal: (url: string) => void;
  onRetryInstall: () => void;
  onCancelInstall?: () => void;
  onFetchInstallLog?: () => Promise<{ log: string; error?: string | null; state?: string | null }>;
  onAskAgentFixInstall?: (errorText: string) => void;
  onActivePathChange?: (path: string) => void;
  onElementPicked?: (info: PickedElementInfo) => void;
  onPatchWidgets?: (patch: Partial<SiteBlueprint>) => Promise<void> | void;
}

function normalizePath(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/** 正确拼接防缓存 _wd 参数，保留原路径上的 query 与 hash */
function buildPreviewIframeSrc(baseUrl: string, path: string, nonce: number): string {
  if (!baseUrl) return '';
  const cleanPath = normalizePath(path);
  try {
    const u = new URL(cleanPath, `${baseUrl}/`);
    u.searchParams.set('_wd', String(nonce));
    return u.toString();
  } catch {
    const sep = cleanPath.includes('?') ? '&' : '?';
    return `${baseUrl}${cleanPath}${sep}_wd=${nonce}`;
  }
}

/**
 * 右侧实时预览：浏览 / 点选定位交给 Agent；部件勾选仍可写 blueprint。
 * 不提供预览内在线改文案 / 换图。
 */
export function LivePreviewPane({
  site,
  blueprint = null,
  widgetsBusy = false,
  isBuilding,
  previewBusy,
  fileChangeTick,
  pendingBuildPrompt = null,
  onStartPreview,
  onStopPreview,
  onClosePane,
  onOpenExternal,
  onRetryInstall,
  onCancelInstall,
  onFetchInstallLog,
  onAskAgentFixInstall,
  onActivePathChange,
  onElementPicked,
  onPatchWidgets,
}: LivePreviewPaneProps) {
  const defaultHomePath = `/${site.defaultLocale || 'en-US'}/`;
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [routePath, setRoutePath] = useState<string>(defaultHomePath);
  const [committedPath, setCommittedPath] = useState<string>(defaultHomePath);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [pickerActive, setPickerActive] = useState<boolean>(false);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [installLog, setInstallLog] = useState('');
  const logEndRef = useRef<HTMLPreElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const routePathRef = useRef<string>(defaultHomePath);
  routePathRef.current = routePath;
  const pickerActiveRef = useRef(false);
  pickerActiveRef.current = pickerActive;

  const showInstallConsole =
    site.installStatus === 'installing' ||
    site.installStatus === 'error' ||
    site.installStatus === 'pending' ||
    Boolean(pendingBuildPrompt && site.installStatus !== 'ready');

  useEffect(() => {
    if (!onFetchInstallLog || !showInstallConsole) return;
    let cancelled = false;
    const pull = async () => {
      try {
        const res = await onFetchInstallLog();
        if (!cancelled) setInstallLog(res.log || res.error || '');
      } catch {
        // ignore transient poll errors
      }
    };
    void pull();
    const timer = window.setInterval(() => void pull(), 1200);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [onFetchInstallLog, showInstallConsole, site.siteKey, site.installStatus]);

  useEffect(() => {
    logEndRef.current?.scrollTo({ top: logEndRef.current.scrollHeight });
  }, [installLog]);

  const navigateToPath = useCallback(
    (targetPath: string) => {
      const next = normalizePath(targetPath);
      setRoutePath(next);
      setCommittedPath(next);
      setReloadNonce((n) => n + 1);
      onActivePathChange?.(next);
    },
    [onActivePathChange],
  );

  const postToIframe = useCallback((msg: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(msg, '*');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const defLoc = site.defaultLocale || 'en-US';
    const def = `/${defLoc}/`;
    setRoutePath(def);
    setCommittedPath(def);
    setPickerActive(false);
    setWidgetsOpen(false);
    onActivePathChange?.(def);
  }, [site.siteKey, site.defaultLocale, onActivePathChange]);

  useEffect(() => {
    if (fileChangeTick > 0 && site.preview?.running) {
      setCommittedPath(normalizePath(routePathRef.current));
      setReloadNonce((n) => n + 1);
    }
  }, [fileChangeTick, site.preview?.running]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'cizhenyu-preview-location') {
        const nextPath = normalizePath(String(ev.data.payload?.path || ev.data.payload?.pathname || '/'));
        setRoutePath(nextPath);
        onActivePathChange?.(nextPath);
        return;
      }
      if (ev.data.type === 'cizhenyu-picker-closed') {
        setPickerActive(false);
        return;
      }
      if (ev.data.type === 'cizhenyu-element-picked' && ev.data.payload) {
        onElementPicked?.(ev.data.payload as PickedElementInfo);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onActivePathChange, onElementPicked]);

  const handleIframeLoad = () => {
    postToIframe({ type: 'cizhenyu-request-location' });
    if (pickerActiveRef.current) {
      postToIframe({ type: 'cizhenyu-picker-toggle', enabled: true });
    }
  };

  const setPickerEnabled = (next: boolean) => {
    if (next) setWidgetsOpen(false);
    setPickerActive(next);
    postToIframe({ type: 'cizhenyu-picker-toggle', enabled: next });
  };

  const baseUrl = site.preview?.url ? site.preview.url.replace(/\/$/, '') : '';
  const currentNormalizedPath = normalizePath(routePath);
  const iframeSrc = buildPreviewIframeSrc(baseUrl, committedPath, reloadNonce);

  const widthClass =
    viewport === 'mobile'
      ? 'w-[390px] max-w-full'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full'
        : 'w-full';

  return (
    <div className="flex h-full flex-col bg-[#f3f1ec]/80">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-zinc-900/5 bg-white/70 px-3 backdrop-blur-md">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#fafaf8] p-0.5 ring-1 ring-zinc-200">
            <button
              type="button"
              title="实时预览（浏览）"
              aria-label="实时预览"
              onClick={() => setPickerEnabled(false)}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition ${
                !pickerActive
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={pickerActive ? '点选中…再点可关闭' : '点选元素交给 AI'}
              aria-label={pickerActive ? '点选中…再点可关闭' : '点选元素交给 AI'}
              disabled={!site.preview?.running}
              onClick={() => setPickerEnabled(!pickerActive)}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${
                pickerActive
                  ? 'bg-zinc-900 text-white shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-full bg-[#fafaf8] p-0.5 ring-1 ring-zinc-200">
            <button
              type="button"
              title="桌面视口"
              onClick={() => setViewport('desktop')}
              className={`cursor-pointer rounded-full p-1.5 transition ${
                viewport === 'desktop' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="平板视口"
              onClick={() => setViewport('tablet')}
              className={`cursor-pointer rounded-full p-1.5 transition ${
                viewport === 'tablet' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Tablet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="移动端视口"
              onClick={() => setViewport('mobile')}
              className={`cursor-pointer rounded-full p-1.5 transition ${
                viewport === 'mobile' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            title="回到站点首页"
            onClick={() => navigateToPath(defaultHomePath)}
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/80 text-zinc-600 transition hover:bg-white hover:text-zinc-900"
          >
            <Home className="h-3.5 w-3.5" />
          </button>

          <div className="flex min-w-0 flex-1 items-center rounded-full border border-zinc-200 bg-[#fafaf8] px-3 py-1 text-xs">
            <span className="shrink-0 text-zinc-400">{baseUrl || 'http://127.0.0.1:4321'}</span>
            <input
              value={routePath}
              onChange={(e) => {
                setRoutePath(e.target.value);
                onActivePathChange?.(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') navigateToPath(routePath);
              }}
              className="min-w-0 flex-1 bg-transparent text-zinc-800 outline-none"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {site.preview?.running ? (
            <>
              {onPatchWidgets && (
                <button
                  type="button"
                  title="部件开关（询盘/CRM/订阅等）"
                  aria-label="部件开关"
                  onClick={() => {
                    setPickerEnabled(false);
                    setWidgetsOpen((v) => !v);
                  }}
                  className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition ${
                    widgetsOpen
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-300/80 bg-white/80 text-zinc-700 hover:border-zinc-400 hover:bg-white'
                  }`}
                >
                  <Puzzle className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                title="刷新当前页面"
                aria-label="刷新当前页面"
                onClick={() => navigateToPath(routePathRef.current)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/80 text-zinc-600 transition hover:bg-white hover:text-zinc-900"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="在系统浏览器中打开"
                aria-label="在系统浏览器中打开"
                onClick={() => onOpenExternal(`${baseUrl}${currentNormalizedPath}`)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/80 text-zinc-600 transition hover:bg-white hover:text-zinc-900"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="停止预览"
                aria-label="停止预览"
                disabled={previewBusy}
                onClick={onStopPreview}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/80 text-zinc-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Square className="h-3 w-3 text-red-500" />
              </button>
            </>
          ) : (
            <button
              type="button"
              title={previewBusy ? '正在启动预览…' : '启动实时预览'}
              aria-label={previewBusy ? '正在启动预览…' : '启动实时预览'}
              disabled={previewBusy || site.installStatus !== 'ready'}
              onClick={onStartPreview}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg shadow-zinc-900/15 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {previewBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          )}

          <button
            type="button"
            title="关闭预览分栏"
            aria-label="关闭预览分栏"
            onClick={onClosePane}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/80 hover:text-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3">
        {site.preview?.running && iframeSrc ? (
          <div
            className={`relative h-full overflow-hidden rounded-2xl border border-white/70 bg-white shadow-[0_30px_80px_rgba(24,24,27,0.08)] transition-all duration-200 ${widthClass}`}
          >
            {pickerActive && (
              <div className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-zinc-900/95 px-3 py-1 text-[11px] font-medium text-white shadow-lg shadow-zinc-900/20">
                <Crosshair className="h-3 w-3" />
                <span>点击任意元素定位 → 在左侧输入框描述需求后发送</span>
              </div>
            )}
            {isBuilding && (
              <div className="pointer-events-none absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-zinc-900/85 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                <Loader2 className="h-3 w-3 animate-spin text-white/70" />
                <span>Agent 实时更新中…</span>
              </div>
            )}
            {onPatchWidgets && (
              <PreviewWidgetsPanel
                open={widgetsOpen}
                blueprint={blueprint}
                busy={widgetsBusy}
                onClose={() => setWidgetsOpen(false)}
                onPatch={onPatchWidgets}
              />
            )}
            <iframe
              ref={iframeRef}
              key={`${site.siteKey}-${baseUrl}`}
              title={`Preview ${site.siteKey}`}
              src={iframeSrc}
              onLoad={handleIframeLoad}
              className="h-full w-full border-0 bg-white"
            />
          </div>
        ) : showInstallConsole ? (
            <div className="flex h-full w-full max-w-3xl flex-col overflow-hidden rounded-[28px] border border-white/70 bg-white/90 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <Terminal className="h-4 w-4 shrink-0 text-zinc-700" />
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-zinc-900">
                      {site.installStatus === 'installing'
                        ? '正在安装依赖 (npm install)'
                        : site.installStatus === 'error'
                          ? '依赖安装失败'
                          : '等待依赖就绪'}
                    </h3>
                    <p className="truncate text-xs text-zinc-500">
                      {pendingBuildPrompt
                        ? '蓝图已确认：安装并启动预览后将自动开始 Agent 构建'
                        : '可随时取消（等同 Ctrl+C）后重试，或把错误交给 Agent 修复'}
                    </p>
                  </div>
                  {site.installStatus === 'installing' ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-500" />
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {site.installStatus === 'installing' && onCancelInstall ? (
                    <button
                      type="button"
                      onClick={onCancelInstall}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
                    >
                      <Square className="h-3 w-3 text-red-500" />
                      取消
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onRetryInstall}
                    disabled={site.installStatus === 'installing'}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <RefreshCw className="h-3 w-3" />
                    重试 npm install
                  </button>
                  {onAskAgentFixInstall && site.installStatus === 'error' ? (
                    <button
                      type="button"
                      onClick={() =>
                        onAskAgentFixInstall(
                          [site.installError, installLog].filter(Boolean).join('\n\n'),
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                    >
                      <Wrench className="h-3 w-3" />
                      请 Agent 修复
                    </button>
                  ) : null}
                </div>
              </div>
              <pre
                ref={logEndRef}
                className="min-h-0 flex-1 overflow-auto bg-zinc-950 px-4 py-3 font-mono text-[11px] leading-relaxed text-zinc-100"
              >
                {installLog.trim() ||
                  (site.installStatus === 'installing'
                    ? '等待 npm 输出…'
                    : site.installError || '暂无安装日志。点击「重试 npm install」开始。')}
              </pre>
            </div>
          ) : (
            <div className="flex max-w-md flex-col items-center rounded-[28px] border border-white/70 bg-white/80 p-8 text-center shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md">
              <Monitor className="mb-3 h-8 w-8 text-zinc-400" />
              <h3 className="text-sm font-semibold tracking-tight text-zinc-900">实时预览尚未启动</h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-600">
                启动预览后可点选任意元素完成定位，再在左侧输入框写清需求并发送。
              </p>
              <button
                type="button"
                disabled={previewBusy}
                onClick={onStartPreview}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {previewBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3 w-3" />}
                <span>{previewBusy ? '正在启动预览服务…' : '启动实时预览'}</span>
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
