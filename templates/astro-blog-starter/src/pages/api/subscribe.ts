import type { APIRoute } from 'astro';
import { applyApiNoStoreHeaders } from '@/core/cache/http';
import { warmRuntimeEnv } from '@/core/cms/runtime-env';
import { submitNewsletterSubscriber } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export const POST: APIRoute = async ({ request }) => {
  await warmRuntimeEnv();
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  applyApiNoStoreHeaders(headers);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(body.email || '').trim();
  if (!email || !email.includes('@')) {
    return Response.json({ ok: false, msg: 'Please provide a valid email address.' }, { status: 400, headers });
  }
  const res = await submitNewsletterSubscriber({
    email,
    name: String(body.name || '').trim(),
    source: String(body.source || 'blog').trim(),
  });
  return Response.json(res, { status: res.ok ? 200 : 502, headers });
};
