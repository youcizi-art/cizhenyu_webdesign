import type { APIRoute } from 'astro';

export const prerender = false;

/**
 * 仅本地开发态启用的 Puck 页面 AST 持久化接口：
 * 直接写入 `seed/pages/<pageKey>.json`，触发 Vite HMR 实时同步。
 * 生产构建自动拦截返回 404，零安全风险。
 */
export const PUT: APIRoute = async ({ request, url }) => {
  if (!import.meta.env.DEV) {
    return Response.json({ ok: false, error: 'Not Found' }, { status: 404 });
  }

  const pageKey = (url.searchParams.get('pageKey') || 'home').replace(/[^a-zA-Z0-9-_]/g, '');
  const locale = (url.searchParams.get('locale') || 'en-US').trim();
  if (!pageKey) {
    return Response.json({ ok: false, error: 'Invalid pageKey' }, { status: 400 });
  }

  let body: { data?: unknown; route?: string } = {};
  try {
    body = (await request.json()) as { data?: unknown; route?: string };
  } catch {
    return Response.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!body.data || typeof body.data !== 'object') {
    return Response.json({ ok: false, error: 'Missing Puck data payload' }, { status: 400 });
  }

  const { existsSync, mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');

  const pagesDir = join(process.cwd(), 'seed', 'pages');
  mkdirSync(pagesDir, { recursive: true });
  const filePath = join(pagesDir, `${pageKey}.json`);

  let existing: { pageKey: string; route: string; locales: Record<string, unknown> } = {
    pageKey,
    route: body.route || (pageKey === 'home' ? '/' : `/${pageKey}`),
    locales: {},
  };
  if (existsSync(filePath)) {
    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        existing = {
          pageKey: parsed.pageKey || pageKey,
          route: parsed.route || existing.route,
          locales: parsed.locales && typeof parsed.locales === 'object' ? parsed.locales : {},
        };
      }
    } catch {
      // ignore corrupted json and overwrite cleanly
    }
  }

  existing.locales[locale] = body.data;
  writeFileSync(filePath, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
  return Response.json({ ok: true, pageKey, locale });
};
