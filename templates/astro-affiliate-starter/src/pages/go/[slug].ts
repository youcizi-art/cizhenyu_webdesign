import type { APIRoute } from 'astro';
import { warmRuntimeEnv } from '@/core/cms/runtime-env';
import { getDefaultLocale } from '@/core/i18n/locale';
import { loadOfferBySlug, loadOffers } from '@/data/loaders/site-loader';

export const prerender = import.meta.env.CIZHENYU_IS_PAGES === '1';

export async function getStaticPaths() {
  const offers = await loadOffers(getDefaultLocale());
  return (offers || [])
    .map((item) => String(item?.slug || '').trim())
    .filter(Boolean)
    .map((slug) => ({ params: { slug } }));
}

/**
 * 联盟外链 302 跳板端点 (/go/[slug])：
 * - 隐藏原始联盟长链，统一加 X-Robots-Tag: noindex, nofollow 保护站点 SEO 权重；
 * - 禁止边缘缓存，保障后续可灵活扩展点击统计或更换商家链接。
 */
export const GET: APIRoute = async ({ params }) => {
  await warmRuntimeEnv();
  const slug = String(params.slug || '').trim();
  if (!slug) {
    return new Response('Missing offer slug', { status: 400 });
  }

  const offer = await loadOfferBySlug(getDefaultLocale(), slug);
  if (!offer || !/^https?:\/\//i.test(offer.affiliate_url)) {
    return new Response('Offer link not found', {
      status: 404,
      headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' },
    });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: offer.affiliate_url,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
      'CDN-Cache-Control': 'no-store',
    },
  });
};
