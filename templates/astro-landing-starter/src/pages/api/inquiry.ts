import type { APIRoute } from 'astro';
import { applyApiNoStoreHeaders } from '@/core/cache/http';
import { warmRuntimeEnv } from '@/core/cms/runtime-env';
import { submitSiteInquiry } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

function jsonNoStore(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  applyApiNoStoreHeaders(headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return Response.json(data, { ...init, headers });
}

export const POST: APIRoute = async ({ request }) => {
  await warmRuntimeEnv();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const contactName = String(body.contact_name || body.name || '').trim();
  const email = String(body.email || '').trim();
  const message = String(body.message || body.content || '').trim();
  if (!contactName || !email.includes('@')) {
    return jsonNoStore({ ok: false, msg: 'Please provide a valid name and email.' }, { status: 400 });
  }
  const result = await submitSiteInquiry({
    locale: String(body.locale || 'en-US').trim(),
    contact_name: contactName,
    email,
    company: String(body.company || '').trim(),
    message: message || 'Landing page lead signup',
    source: String(body.source || 'direct').trim(),
  });
  return jsonNoStore(result, { status: result.ok ? 200 : 502 });
};
