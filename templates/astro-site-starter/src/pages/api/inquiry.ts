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

async function parseRequestBody(request: Request): Promise<Record<string, unknown>> {
  const ct = (request.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('application/json')) {
    return (await request.json()) as Record<string, unknown>;
  }
  const fd = await request.formData();
  const out: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) {
    out[k] = typeof v === 'string' ? v : v.name;
  }
  return out;
}

/**
 * 站点询盘与 SmartFormBlock 统一提交入口：
 * 1. 主链路同步写入磁帧鱼 CRM/CMS（保障 100% 不丢单）；
 * 2. 若配置了 Activepieces Webhook，异步扇出触发多触点商业自动化流（不阻塞主响应）。
 */
export const POST: APIRoute = async ({ request }) => {
  await warmRuntimeEnv();
  let body: Record<string, unknown> = {};
  try {
    body = await parseRequestBody(request);
  } catch {
    return jsonNoStore({ ok: false, msg: 'Invalid request payload' }, { status: 400 });
  }

  const contactName = String(body.contact_name || '').trim();
  const email = String(body.email || '').trim();
  const message = String(body.message || '').trim();
  if (!contactName || !email.includes('@') || !message) {
    return jsonNoStore(
      { ok: false, msg: 'Please complete required contact name, valid email, and inquiry details.' },
      { status: 400 },
    );
  }

  const inquiryPayload = {
    locale: String(body.locale || 'en-US').trim(),
    contact_name: contactName,
    email,
    company: String(body.company || '').trim(),
    country: String(body.country || '').trim(),
    product_interest: String(body.product_interest || '').trim(),
    message,
  };

  const result = await submitSiteInquiry(inquiryPayload);

  // 异步扇出至 Activepieces Webhook（支持环境变量全局配置）
  const webhookUrl = String(
    (import.meta.env as Record<string, string | undefined>).ACTIVEPIECES_WEBHOOK_URL || '',
  ).trim();
  if (webhookUrl && /^https?:\/\//i.test(webhookUrl)) {
    void fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'site.inquiry.submitted',
        submittedAt: new Date().toISOString(),
        data: inquiryPayload,
      }),
    }).catch(() => {});
  }

  return jsonNoStore(result, { status: result.ok ? 200 : 502 });
};
