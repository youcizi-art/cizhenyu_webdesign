/**
 * 解析会员登录态挂件脚本基址（memberOrigin）。
 * 优先已有配置；否则从 CMS origin 推导 my. 子域；workers.dev 同源即可。
 */
export function resolveMemberAuthOrigin(cmsOrigin = '', existingOrigin = '') {
  const existing = String(existingOrigin || '')
    .trim()
    .replace(/\/+$/, '');
  if (existing) return existing;

  const raw = String(cmsOrigin || '')
    .trim()
    .replace(/\/+$/, '');
  if (!raw) return '';

  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
    const host = url.hostname.toLowerCase();
    if (host.startsWith('my.') || host.startsWith('member.')) {
      return url.origin;
    }
    if (
      host.endsWith('.workers.dev') ||
      host.endsWith('.pages.dev') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    ) {
      return url.origin;
    }
    const parts = host.split('.').filter(Boolean);
    if (parts.length >= 2) {
      parts[0] = 'my';
      return `${url.protocol}//${parts.join('.')}`;
    }
    return url.origin;
  } catch {
    return '';
  }
}
