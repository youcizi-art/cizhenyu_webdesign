import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Eye,
  Home,
  LayoutTemplate,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Square,
  Tablet,
  X,
} from 'lucide-react';
import type { PickedElementInfo, SiteProject } from '../../types/studio';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';
type PaneMode = 'editor' | 'preview';

export interface LivePreviewPaneProps {
  site: SiteProject;
  isBuilding: boolean;
  previewBusy: boolean;
  fileChangeTick: number;
  onStartPreview: () => void;
  onStopPreview: () => void;
  onClosePane: () => void;
  onOpenExternal: (url: string) => void;
  onRetryInstall: () => void;
  onActivePathChange?: (path: string) => void;
  onElementPicked?: (info: PickedElementInfo) => void;
  onAiPromptDraft?: (draft: string) => void;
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
 * 右侧可开关实时预览分栏窗：
 * - 分离「地址栏实时路径 routePath」与「iframe 导航路径 committedPath」，实现内部点击链接实时同步地址栏且刷新保持在当前页；
 * - 支持桌面/平板/手机切换、Visual Element Picker 十字准星点选元素精准修改、以及关闭/重开。
 */
export function LivePreviewPane({
  site,
  isBuilding,
  previewBusy,
  fileChangeTick,
  onStartPreview,
  onStopPreview,
  onClosePane,
  onOpenExternal,
  onRetryInstall,
  onActivePathChange,
  onElementPicked,
  onAiPromptDraft,
}: LivePreviewPaneProps) {
  const defaultHomePath = `/${site.defaultLocale || 'en-US'}/`;
  const [paneMode, setPaneMode] = useState<PaneMode>('preview');
  const [editorLocale, setEditorLocale] = useState<string>(site.defaultLocale || 'en-US');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [routePath, setRoutePath] = useState<string>(defaultHomePath);
  const [committedPath, setCommittedPath] = useState<string>(defaultHomePath);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [pickerActive, setPickerActive] = useState<boolean>(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const routePathRef = useRef<string>(defaultHomePath);
  routePathRef.current = routePath;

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

  useEffect(() => {
    const defLoc = site.defaultLocale || 'en-US';
    const def = `/${defLoc}/`;
    setEditorLocale(defLoc);
    setRoutePath(def);
    setCommittedPath(def);
    setPickerActive(false);
    onActivePathChange?.(def);
  }, [site.siteKey, site.defaultLocale, onActivePathChange]);

  // 文件变更热刷新时，始终刷新当前所在页面而非退回首页
  useEffect(() => {
    if (fileChangeTick > 0 && site.preview?.running) {
      setCommittedPath(normalizePath(routePathRef.current));
      setReloadNonce((n) => n + 1);
    }
  }, [fileChangeTick, site.preview?.running]);

  // 监听来自 Astro 开发态 iframe 的路由同步与点选元素消息
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'cizhenyu-preview-location') {
        const nextPath = normalizePath(String(ev.data.payload?.path || ev.data.payload?.pathname || '/'));
        // 仅同步展示地址与当前上下文，不改 committedPath 以避免触发 iframe 二次重载
        setRoutePath(nextPath);
        onActivePathChange?.(nextPath);
        return;
      }
      if (ev.data.type === 'cizhenyu-element-picked') {
        setPickerActive(false);
        if (ev.data.payload) {
          onElementPicked?.(ev.data.payload as PickedElementInfo);
        }
        return;
      }
      if (ev.data.type === 'webdesign:ai-optimize-page') {
        const pk = String(ev.data.pageKey || 'home');
        const loc = String(ev.data.locale || editorLocale);
        onAiPromptDraft?.(
          `请使用 webdesign_read_page_ast 与 webdesign_write_page_ast 优化当前站点页面 "${pk}"（语种 ${loc}）的 Puck 区块文案、排版节奏与转化结构，保持商业级高级质感。`,
        );
        return;
      }
      if (ev.data.type === 'webdesign:ai-fix-block') {
        const bname = String(ev.data.blockName || 'UnknownBlock');
        const errMsg = String(ev.data.error || '');
        onAiPromptDraft?.(
          `Puck 画布中的区块「${bname}」渲染异常（错误：${errMsg}），请检查对应区块源码或 seed/pages JSON 数据并自动修复。`,
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onActivePathChange, onElementPicked, onAiPromptDraft, editorLocale]);

  const handleIframeLoad = () => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'cizhenyu-request-location' }, '*');
    } catch {
      // ignore
    }
  };

  const togglePicker = () => {
    const next = !pickerActive;
    setPickerActive(next);
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'cizhenyu-picker-toggle', enabled: next },
        '*',
      );
    } catch {
      // ignore
    }
  };

  const baseUrl = site.preview?.url ? site.preview.url.replace(/\/$/, '') : '';
  const currentNormalizedPath = normalizePath(routePath);
  const editorPath = `/__webdesign/editor?pageKey=home&locale=${encodeURIComponent(editorLocale)}`;
  const iframeSrc =
    paneMode === 'editor'
      ? buildPreviewIframeSrc(baseUrl, editorPath, reloadNonce)
      : buildPreviewIframeSrc(baseUrl, committedPath, reloadNonce);

  const widthClass =
    paneMode === 'editor'
      ? 'w-full'
      : viewport === 'mobile'
        ? 'w-[390px] max-w-full'
        : viewport === 'tablet'
          ? 'w-[768px] max-w-full'
          : 'w-full';

  return (
    <div className="flex h-full flex-col bg-zinc-100/70">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-zinc-200/80 bg-white px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {/* 可视化编辑 (Puck) / 实时预览 模式切换 */}
          <div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-zinc-100 p-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => setPaneMode('editor')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                paneMode === 'editor'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span>可视化编辑</span>
            </button>
            <button
              type="button"
              onClick={() => setPaneMode('preview')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
                paneMode === 'preview'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>实时预览</span>
            </button>
          </div>

          {paneMode === 'editor' ? (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="hidden text-zinc-400 lg:inline">语种</span>
              <select
                value={editorLocale}
                onChange={(e) => {
                  setEditorLocale(e.target.value);
                  setReloadNonce((n) => n + 1);
                }}
                className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs font-medium text-zinc-800 outline-none focus:border-blue-500"
              >
                {(site.locales?.length ? site.locales : ['en-US', 'zh-CN']).map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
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

              <button
                type="button"
                title="回到站点首页"
                onClick={() => navigateToPath(defaultHomePath)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
              >
                <Home className="h-3.5 w-3.5" />
              </button>

              <div className="flex min-w-0 flex-1 items-center rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs">
                <span className="shrink-0 text-zinc-400">{baseUrl || 'http://127.0.0.1:4321'}</span>
                <input
                  value={routePath}
                  onChange={(e) => {
                    setRoutePath(e.target.value);
                    onActivePathChange?.(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      navigateToPath(routePath);
                    }
                  }}
                  className="min-w-0 flex-1 bg-transparent text-zinc-800 outline-none"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {site.preview?.running ? (
            <>
              <button
                type="button"
                title="点选页面任意元素，精准定位源码交给 Agent 修改"
                onClick={togglePicker}
                className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium transition ${
                  pickerActive
                    ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{pickerActive ? '点选中…' : '点选元素'}</span>
              </button>

              <button
                type="button"
                title="刷新当前页面"
                onClick={() => navigateToPath(routePathRef.current)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition hover:bg-zinc-50 hover:text-zinc-900"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="在系统浏览器中打开当前页面"
                onClick={() => onOpenExternal(`${baseUrl}${currentNormalizedPath}`)}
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
              {previewBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3 w-3" />}
              <span>{previewBusy ? '启动中…' : '启动实时预览'}</span>
            </button>
          )}

          <button
            type="button"
            title="关闭预览分栏窗（可在顶栏随时重新打开）"
            onClick={onClosePane}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3">
        {site.preview?.running && iframeSrc ? (
          <div
            className={`relative h-full overflow-hidden rounded-xl border border-zinc-200/90 bg-white shadow-sm transition-all duration-200 ${widthClass}`}
          >
            {pickerActive && (
              <div className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-blue-600/95 px-3 py-1 text-[11px] font-medium text-white shadow-md">
                <Crosshair className="h-3 w-3" />
                <span>点击页面任意标题、按钮或区块即可精准定位</span>
              </div>
            )}
            {isBuilding && (
              <div className="pointer-events-none absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-zinc-900/85 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                <Loader2 className="h-3 w-3 animate-spin text-blue-400" />
                <span>Agent 实时更新中…</span>
              </div>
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
        ) : (
          <div className="flex max-w-md flex-col items-center rounded-2xl border border-zinc-200/80 bg-white p-8 text-center shadow-xs">
            {site.installStatus === 'installing' ? (
              <>
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-blue-600" />
                <h3 className="text-sm font-semibold text-zinc-900">正在后台安装 Astro v7 依赖</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                  依赖安装完成后即可在此实时预览；你现在就可以在左侧让 Agent 开始构建页面。
                </p>
              </>
            ) : site.installStatus === 'error' ? (
              <>
                <h3 className="text-sm font-semibold text-red-700">站点依赖安装异常</h3>
                <p className="mt-1.5 text-xs text-zinc-500">{site.installError || '请点击下方重试安装'}</p>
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
                  启动本地 Astro Dev Server 后，Agent 每次修改代码与样式都将自动热更新呈现。
                </p>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={onStartPreview}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50"
                >
                  {previewBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3 w-3" />}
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
