import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Crosshair,
  ExternalLink,
  Eye,
  Home,
  Loader2,
  Monitor,
  Pencil,
  Play,
  RefreshCw,
  Smartphone,
  Square,
  Tablet,
  X,
} from 'lucide-react';
import type { PickedElementInfo, SiteProject } from '../../types/studio';

type ViewportSize = 'desktop' | 'tablet' | 'mobile';
type PaneMode = 'preview' | 'editor';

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
 * 右侧实时预览与「所见即所得原地直改」分栏窗：
 * - 实时预览与可视化编辑共享同一当前页面与语种（支持全 8 类模板所有页面）；
 * - 可视化编辑模式支持原地直接改字、换图、改链接与区块上下排序/删除，0 Token 写回 Seed 或源码；
 * - 保留桌面/平板/手机切换与十字准星点选元素交由 AI 修改。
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
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [routePath, setRoutePath] = useState<string>(defaultHomePath);
  const [committedPath, setCommittedPath] = useState<string>(defaultHomePath);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [pickerActive, setPickerActive] = useState<boolean>(false);
  const [inlineSaving, setInlineSaving] = useState<boolean>(false);
  const [inlineToast, setInlineToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const routePathRef = useRef<string>(defaultHomePath);
  routePathRef.current = routePath;
  const paneModeRef = useRef<PaneMode>(paneMode);
  paneModeRef.current = paneMode;

  const showInlineToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setInlineToast({ kind, text });
    window.setTimeout(() => {
      setInlineToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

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
    setPaneMode('preview');
    setRoutePath(def);
    setCommittedPath(def);
    setPickerActive(false);
    setInlineToast(null);
    onActivePathChange?.(def);
  }, [site.siteKey, site.defaultLocale, onActivePathChange]);

  // 切换「可视化编辑 / 实时预览」模式时同步通知 iframe
  useEffect(() => {
    if (paneMode === 'editor') {
      setPickerActive(false);
      postToIframe({ type: 'cizhenyu-picker-toggle', enabled: false });
      postToIframe({ type: 'cizhenyu-inline-edit-toggle', enabled: true });
    } else {
      postToIframe({ type: 'cizhenyu-inline-edit-toggle', enabled: false });
    }
  }, [paneMode, postToIframe]);

  // 文件变更热刷新时，始终刷新当前所在页面而非退回首页
  useEffect(() => {
    if (fileChangeTick > 0 && site.preview?.running) {
      setCommittedPath(normalizePath(routePathRef.current));
      setReloadNonce((n) => n + 1);
    }
  }, [fileChangeTick, site.preview?.running]);

  const commitInlineEditRequest = useCallback(
    async (payload: Record<string, unknown>) => {
      setInlineSaving(true);
      try {
        const res = await fetch(`/api/sites/${encodeURIComponent(site.siteKey)}/inline-edit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          changed?: boolean;
          targetFile?: string;
          msg?: string;
          error?: string;
        } | null;
        if (!res.ok || !data || data.ok === false) {
          showInlineToast('err', data?.error || data?.msg || `保存失败 (${res.status})`);
          return;
        }
        if (data.changed) {
          showInlineToast('ok', `已实时写回 ${data.targetFile || '站点文件'}`);
          setCommittedPath(normalizePath(routePathRef.current));
          setReloadNonce((n) => n + 1);
        } else if (data.msg) {
          showInlineToast('ok', data.msg);
        }
      } catch (err) {
        showInlineToast('err', err instanceof Error ? err.message : '保存请求失败');
      } finally {
        setInlineSaving(false);
      }
    },
    [site.siteKey, showInlineToast],
  );

  // 监听来自 Astro 开发态 iframe 的路由同步、点选元素与原地直改消息
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'cizhenyu-preview-location') {
        const nextPath = normalizePath(String(ev.data.payload?.path || ev.data.payload?.pathname || '/'));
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
      if (ev.data.type === 'cizhenyu-inline-edit-commit' && ev.data.payload) {
        void commitInlineEditRequest(ev.data.payload as Record<string, unknown>);
        return;
      }
      if (ev.data.type === 'cizhenyu-inline-upload-image' && ev.data.payload) {
        const p = ev.data.payload as Record<string, unknown>;
        setInlineSaving(true);
        void fetch(`/api/sites/${encodeURIComponent(site.siteKey)}/inline-upload-image`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: p.fileName, dataBase64: p.dataBase64 }),
        })
          .then((r) => r.json())
          .then((up: { ok?: boolean; publicUrl?: string; error?: string }) => {
            if (!up?.ok || !up.publicUrl) {
              showInlineToast('err', up?.error || '图片上传失败');
              setInlineSaving(false);
              return;
            }
            return commitInlineEditRequest({
              mode: 'image',
              oldSrc: p.oldSrc,
              newSrc: up.publicUrl,
              sourceFile: p.sourceFile,
              sourceLoc: p.sourceLoc,
              locale: p.locale,
            });
          })
          .catch((err) => {
            showInlineToast('err', err instanceof Error ? err.message : '图片上传异常');
            setInlineSaving(false);
          });
        return;
      }
      if (ev.data.type === 'cizhenyu-inline-ai-rewrite' && ev.data.payload) {
        const p = ev.data.payload as PickedElementInfo;
        onElementPicked?.(p);
        const pathHint = p.pathname || routePathRef.current || '/';
        const textHint = (p.text || '').trim();
        onAiPromptDraft?.(
          p.tag === 'section'
            ? `Rewrite and improve the selected section on page \`${pathHint}\`: strengthen visual hierarchy, layout rhythm, and copy. Keep brand voice; do not invent trademarks. Current excerpt: "${textHint}".`
            : `Polish this copy to be more professional and on-brand for the site. Keep the same intent and approximate length. Current text: "${textHint}". Tag: <${p.tag || 'element'}>. Page: \`${pathHint}\`.`,
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    site.siteKey,
    onActivePathChange,
    onElementPicked,
    onAiPromptDraft,
    commitInlineEditRequest,
    showInlineToast,
  ]);

  const handleIframeLoad = () => {
    postToIframe({ type: 'cizhenyu-request-location' });
    if (paneModeRef.current === 'editor') {
      postToIframe({ type: 'cizhenyu-inline-edit-toggle', enabled: true });
    }
  };

  const togglePicker = () => {
    const next = !pickerActive;
    if (next && paneMode === 'editor') setPaneMode('preview');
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
          {/* 实时预览 / 所见即所得可视化编辑 切换（图标 + 悬停提示） */}
          <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#fafaf8] p-0.5 ring-1 ring-zinc-200">
            <button
              type="button"
              title="实时预览"
              aria-label="实时预览"
              onClick={() => setPaneMode('preview')}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition ${
                paneMode === 'preview'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="可视化编辑"
              aria-label="可视化编辑"
              onClick={() => setPaneMode('editor')}
              className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition ${
                paneMode === 'editor'
                  ? 'bg-white text-zinc-900 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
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
                if (e.key === 'Enter') {
                  navigateToPath(routePath);
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-zinc-800 outline-none"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {inlineSaving && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#fafaf8] px-2.5 py-1 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200">
              <Loader2 className="h-3 w-3 animate-spin" />
              保存中…
            </span>
          )}
          {!inlineSaving && inlineToast && (
            <span
              className={`inline-flex max-w-[200px] items-center gap-1 truncate rounded-md px-2 py-1 text-[11px] font-medium ${
                inlineToast.kind === 'ok'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-red-50 text-red-700'
              }`}
              title={inlineToast.text}
            >
              {inlineToast.kind === 'ok' ? <Check className="h-3 w-3 shrink-0" /> : null}
              <span className="truncate">{inlineToast.text}</span>
            </span>
          )}

          {site.preview?.running ? (
            <>
              <button
                type="button"
                title={pickerActive ? '点选中…点击关闭点选' : '点选给 AI'}
                aria-label={pickerActive ? '点选中…点击关闭点选' : '点选给 AI'}
                onClick={togglePicker}
                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition ${
                  pickerActive
                    ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                    : 'border-zinc-300/80 bg-white/80 text-zinc-700 hover:border-zinc-400 hover:bg-white'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>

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
                <span>点击页面任意标题、按钮或区块即可精准定位给 AI</span>
              </div>
            )}
            {isBuilding && (
              <div className="pointer-events-none absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full bg-zinc-900/85 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                <Loader2 className="h-3 w-3 animate-spin text-white/70" />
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
          <div className="flex max-w-md flex-col items-center rounded-[28px] border border-white/70 bg-white/80 p-8 text-center shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md">
            {site.installStatus === 'installing' ? (
              <>
                <Loader2 className="mb-3 h-8 w-8 animate-spin text-zinc-700" />
                <h3 className="text-sm font-semibold tracking-tight text-zinc-900">正在后台安装 Astro v7 依赖</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-600">
                  依赖安装完成后即可在此实时预览与可视化编辑；你现在就可以在左侧让 Agent 开始构建页面。
                </p>
              </>
            ) : site.installStatus === 'error' ? (
              <>
                <h3 className="text-sm font-semibold text-red-700">站点依赖安装异常</h3>
                <p className="mt-1.5 text-sm text-zinc-500">{site.installError || '请点击下方重试安装'}</p>
                <button
                  type="button"
                  onClick={onRetryInstall}
                  className="mt-4 cursor-pointer rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 hover:bg-zinc-800"
                >
                  重新安装依赖
                </button>
              </>
            ) : (
              <>
                <Monitor className="mb-3 h-8 w-8 text-zinc-400" />
                <h3 className="text-sm font-semibold tracking-tight text-zinc-900">实时预览尚未启动</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-600">
                  启动本地 Astro Dev Server 后，支持实时预览与所见即所得原地可视化编辑。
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
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
