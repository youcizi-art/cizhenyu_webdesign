import type { APIRoute } from 'astro';
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { buildRobotsTxt } from '@/core/seo/robots-policy';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const origin = getSiteOrigin(url.origin);
  return new Response(buildRobotsTxt(origin), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'CDN-Cache-Control': 'public, max-age=300',
    },
  });
};
