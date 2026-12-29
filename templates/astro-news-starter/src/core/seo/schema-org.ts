/**
 * SEO URL 工具与 Schema.org 结构化 JSON-LD 生成器。
 * 平台默认带稳定 @id，便于 Organization / WebSite / 列表页互链。
 */
import { getSiteOrigin } from '@/core/cms/runtime-env';
import { applySchemaMapping, normalizeSchemaType } from './schema-mapping';

export function toAbsoluteUrl(pathOrUrl: string, originOverride = ''): string {
  const raw = String(pathOrUrl || '').trim();
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  const origin = originOverride || getSiteOrigin();
  if (!origin) return raw;
  return `${origin.replace(/\/$/, '')}${raw.startsWith('/') ? '' : '/'}${raw}`;
}

export function toOgLocale(locale: string): string {
  return locale.replace('-', '_');
}

export function organizationId(origin: string): string {
  return `${origin.replace(/\/$/, '')}/#organization`;
}

export function websiteId(origin: string): string {
  return `${origin.replace(/\/$/, '')}/#website`;
}

export interface BreadcrumbItem {
  name: string;
  href: string;
}

function parseSameAs(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          const row = item as Record<string, unknown>;
          return String(row.url || row.href || row.link || '').trim();
        }
        return '';
      })
      .filter(Boolean);
  }
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return [];
    if (text.startsWith('[')) {
      try {
        return parseSameAs(JSON.parse(text));
      } catch {
        return [];
      }
    }
    return text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export function buildOrganizationJsonLd(
  company: {
    name: string;
    summary?: string;
    email?: string;
    phone?: string;
    address?: string;
    country?: string;
    logo?: string;
    website?: string;
    founding_date?: string;
    social_profiles?: unknown;
    schema_type?: string;
    schema_mapping?: unknown;
  },
  origin: string
): Record<string, unknown> {
  const siteUrl = company.website || origin || undefined;
  const node: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': normalizeSchemaType(company.schema_type, 'Organization'),
    '@id': organizationId(origin),
    name: company.name,
    url: siteUrl,
    description: company.summary || undefined,
  };
  if (company.logo) node.logo = toAbsoluteUrl(company.logo, origin);
  if (company.email) node.email = company.email;
  if (company.phone) {
    node.telephone = company.phone;
    node.contactPoint = {
      '@type': 'ContactPoint',
      telephone: company.phone,
      contactType: 'customer service',
      email: company.email || undefined,
    };
  }
  if (company.founding_date) node.foundingDate = company.founding_date;
  if (company.address || company.country) {
    node.address = {
      '@type': 'PostalAddress',
      streetAddress: company.address || undefined,
      addressCountry: company.country || undefined,
    };
  }
  const sameAs = parseSameAs(company.social_profiles);
  if (sameAs.length) node.sameAs = sameAs;
  return applySchemaMapping(node, company.schema_mapping);
}

export function buildWebSiteJsonLd(
  company: { name: string; website?: string },
  origin: string
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': websiteId(origin),
    name: company.name,
    url: company.website || origin,
    publisher: { '@id': organizationId(origin) },
  };
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[], origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: toAbsoluteUrl(item.href, origin),
    })),
  };
}

export function buildItemListJsonLd(
  items: Array<{ name: string; url: string }>,
  pageUrl: string,
  origin: string
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    url: toAbsoluteUrl(pageUrl, origin),
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: toAbsoluteUrl(item.url, origin),
    })),
  };
}

export function buildProductJsonLd(
  product: {
    title: string;
    summary?: string;
    sku?: string;
    brand?: string;
    cover?: string;
    specs?: Array<{ label: string; value: string }>;
    schema_type?: string;
    schema_mapping?: unknown;
  },
  pageUrl: string,
  companyName: string,
  origin: string
): Record<string, unknown> {
  const abs = toAbsoluteUrl(pageUrl, origin);
  const node: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': normalizeSchemaType(product.schema_type, 'Product'),
    '@id': `${abs}#product`,
    name: product.title,
    description: product.summary || product.title,
    sku: product.sku || undefined,
    url: abs,
    brand: {
      '@type': 'Brand',
      name: product.brand || companyName,
    },
    manufacturer: { '@id': organizationId(origin) },
  };
  if (product.cover) {
    node.image = [toAbsoluteUrl(product.cover, origin)];
  }
  if (product.specs?.length) {
    node.additionalProperty = product.specs.map((s) => ({
      '@type': 'PropertyValue',
      name: s.label,
      value: s.value,
    }));
  }
  return applySchemaMapping(node, product.schema_mapping);
}

export function buildArticleJsonLd(
  article: {
    title: string;
    summary?: string;
    author?: string;
    cover?: string;
    publishedAt?: string;
    schema_type?: string;
    schema_mapping?: unknown;
  },
  pageUrl: string,
  companyName: string,
  origin: string
): Record<string, unknown> {
  const abs = toAbsoluteUrl(pageUrl, origin);
  const node: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': normalizeSchemaType(article.schema_type, 'Article'),
    '@id': `${abs}#article`,
    headline: article.title,
    description: article.summary || article.title,
    image: article.cover ? toAbsoluteUrl(article.cover, origin) : undefined,
    datePublished: article.publishedAt || undefined,
    author: {
      '@type': 'Organization',
      name: article.author || companyName,
      '@id': organizationId(origin),
    },
    publisher: { '@id': organizationId(origin) },
    mainEntityOfPage: abs,
  };
  return applySchemaMapping(node, article.schema_mapping);
}

export function buildFaqJsonLd(
  faqs: Array<{ question: string; answer: string }>,
  origin = ''
): Record<string, unknown> {
  const node: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
  if (origin) {
    node.isPartOf = { '@id': websiteId(origin) };
    node.about = { '@id': organizationId(origin) };
  }
  return node;
}
