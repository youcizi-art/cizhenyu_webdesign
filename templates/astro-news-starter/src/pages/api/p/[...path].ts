/**
 * 本地 `/api/p/*` 薄封装：与 seed-transport 共用实现，便于调试或浏览器侧联调。
 * cms 模式下此路由不是生产 CMS；生产读走 Service Binding / api base。
 */
import type { APIRoute } from 'astro';
import { getDataSourceMode } from '@/core/cms/runtime-env';
import { seedHandlePublicRequest } from '@/core/cms/seed-transport';

export const prerender = false;

export const ALL: APIRoute = async ({ params, request, url }) => {
  if (getDataSourceMode() !== 'mock') {
    return new Response(
      JSON.stringify({
        status: 404,
        msg: 'Local /api/p is only available when dataSource=mock (seed).',
        data: null,
      }),
      { status: 404, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const parts = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const resourcePath = parts.join('/');
  const query: Record<string, string | number | undefined> = {};
  url.searchParams.forEach((v, k) => {
    query[k] = v;
  });

  let body: Record<string, unknown> | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  }

  const envelope = await seedHandlePublicRequest(request.method, resourcePath, query, body);
  const httpStatus = envelope.status >= 400 ? envelope.status : 200;
  return new Response(JSON.stringify(envelope), {
    status: httpStatus > 599 ? 500 : httpStatus,
    headers: { 'Content-Type': 'application/json' },
  });
};
