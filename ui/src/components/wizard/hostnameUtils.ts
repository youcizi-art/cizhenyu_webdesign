/** 与 Deploy 前端部署向导同源的主机名规则 */

export function resolveHostname(zoneName: string, subdomainRaw: string): string {
  const zone = zoneName.trim().toLowerCase().replace(/\.$/, '');
  if (!zone) return '';
  const sub = subdomainRaw.trim().toLowerCase();
  if (!sub || sub === 'www') return `www.${zone}`;
  if (sub === '@' || sub === zone) return zone;
  const cleaned = sub.replace(/^\.+|\.+$/g, '');
  if (!cleaned) return `www.${zone}`;
  if (cleaned.endsWith(`.${zone}`)) return cleaned;
  return `${cleaned}.${zone}`;
}

export function pagesProjectNameFromHost(hostname: string): string {
  const host = hostname
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  const slug = host.replace(/\./g, '-').replace(/_/g, '-').replace(/[^a-z0-9-]/g, '-');
  const cleaned = slug.replace(/-+/g, '-').replace(/^-|-$/g, '');
  const name = cleaned ? `cizhenyu-${cleaned}` : 'cizhenyu-site';
  return name.slice(0, 63);
}

export function pickPrimaryHostname(hosts: string[]): string {
  const list = hosts.map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return '';
  const www = list.find((h) => h.startsWith('www.'));
  return www || list[0];
}

export function matchZoneForHost(
  hostname: string,
  zones: Array<{ id?: string; name: string }>,
): string {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return '';
  const names = zones
    .map((z) => String(z.name || '').trim().toLowerCase().replace(/\.$/, ''))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const zone of names) {
    if (host === zone || host.endsWith(`.${zone}`)) return zone;
  }
  return '';
}

export function subdomainFromHost(hostname: string, zoneName: string): string {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  const zone = zoneName.trim().toLowerCase().replace(/\.$/, '');
  if (!host || !zone) return '';
  if (host === zone) return '@';
  if (host === `www.${zone}`) return '';
  if (host.endsWith(`.${zone}`)) return host.slice(0, -(zone.length + 1));
  return '';
}

/**
 * 展示站可纯静态部署；问答/论坛/会员登录站必须走动态 Workers。
 * 不因「曾经 cms 部署过、deployTarget 仍为 workers」而锁死静态——实际目标由 resolveDefaultDeployTarget(publishMode) 决定。
 */
export function supportsStaticDeploy(site: {
  siteType?: string;
  deployTarget?: string;
  selectedModules?: string[];
}): boolean {
  const type = String(site.siteType || '').trim();
  if (type === 'forum' || type === 'qa') return false;
  if ((site.selectedModules || []).includes('member_auth')) return false;
  return true;
}
