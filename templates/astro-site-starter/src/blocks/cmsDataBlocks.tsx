import type { ComponentConfig } from '@puckeditor/core';
import { ArrowRight, Award, BookOpen, HelpCircle, Package, Sparkles } from 'lucide-react';
import { localizePath, usePuckSiteData } from './siteContext';

export interface GeoAnswerBlockProps {
  label: string;
  answer: string;
  useCompanySummary: boolean;
}

export const GeoAnswerBlockConfig: ComponentConfig<GeoAnswerBlockProps> = {
  label: 'GEO AI 权威简答块 (GeoAnswer)',
  fields: {
    label: { type: 'text', label: '摘要标签' },
    useCompanySummary: {
      type: 'radio',
      label: '内容来源',
      options: [
        { label: '自动读取企业 GEO 简答 (seed/CMS)', value: true },
        { label: '自定义填写下方摘要', value: false },
      ],
    },
    answer: { type: 'textarea', label: '自定义 GEO 客观事实摘要' },
  },
  defaultProps: {
    label: 'Executive Summary',
    useCompanySummary: true,
    answer: '',
  },
  render: ({ label, answer, useCompanySummary }) => {
    const { company } = usePuckSiteData();
    const text = useCompanySummary ? company.short_answer || answer : answer || company.short_answer;
    if (!text) return null;
    return (
      <section className="bg-white py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-blue-200/80 bg-blue-50/45 p-5">
            <div className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{label || 'Executive Summary'}</span>
            </div>
            <p className="text-sm leading-relaxed text-zinc-800">{text}</p>
          </div>
        </div>
      </section>
    );
  },
};

export interface ProductGridBlockProps {
  eyebrow: string;
  heading: string;
  subtitle: string;
  limit: number;
  columns: 2 | 3 | 4;
  ctaLabel: string;
}

export const ProductGridBlockConfig: ComponentConfig<ProductGridBlockProps> = {
  label: 'CMS 动态产品矩阵 (Product Grid)',
  fields: {
    eyebrow: { type: 'text', label: '顶部小标签' },
    heading: { type: 'text', label: '区块标题' },
    subtitle: { type: 'textarea', label: '说明文字' },
    limit: { type: 'number', label: '展示条数上限', min: 1, max: 12 },
    columns: {
      type: 'radio',
      label: '每行列数',
      options: [
        { label: '2 列', value: 2 },
        { label: '3 列', value: 3 },
        { label: '4 列', value: 4 },
      ],
    },
    ctaLabel: { type: 'text', label: '全部产品按钮文案' },
  },
  defaultProps: {
    eyebrow: 'PRODUCT CATALOG',
    heading: 'Featured Products & Solutions',
    subtitle: 'Dynamically synced with your site seed data and Cizhenyu CMS.',
    limit: 6,
    columns: 3,
    ctaLabel: 'View All Products',
  },
  render: ({ eyebrow, heading, subtitle, limit, columns, ctaLabel }) => {
    const { locale, products } = usePuckSiteData();
    const list = products.slice(0, Math.max(1, Number(limit) || 6));
    const colClass =
      columns === 2
        ? 'md:grid-cols-2'
        : columns === 4
          ? 'md:grid-cols-2 lg:grid-cols-4'
          : 'md:grid-cols-2 lg:grid-cols-3';

    return (
      <section className="border-b border-zinc-200/70 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              {eyebrow && (
                <div className="text-xs font-semibold uppercase tracking-widest text-blue-600">
                  {eyebrow}
                </div>
              )}
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
                {heading}
              </h2>
              {subtitle && <p className="mt-2 text-sm text-zinc-600">{subtitle}</p>}
            </div>
            {ctaLabel && (
              <a
                href={localizePath(locale, '/products')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 transition hover:text-blue-700"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>

          {list.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-10 text-center text-sm text-zinc-500">
              <Package className="mx-auto mb-2 h-6 w-6 text-zinc-400" />
              暂无产品数据，请在 seed/product.json 或 CMS 中添加产品条目。
            </div>
          ) : (
            <div className={`mt-10 grid grid-cols-1 gap-6 ${colClass}`}>
              {list.map((prod) => (
                <a
                  key={prod.slug}
                  href={localizePath(locale, `/products/${prod.slug}`)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs transition duration-200 hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-100">
                    {prod.cover ? (
                      <img
                        src={prod.cover}
                        alt={prod.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 to-zinc-200 text-zinc-400">
                        <Package className="h-8 w-8" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    {prod.category_label && (
                      <span className="mb-2 inline-block w-fit rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                        {prod.category_label}
                      </span>
                    )}
                    <h3 className="text-base font-bold text-zinc-900 group-hover:text-blue-700">
                      {prod.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-zinc-600">
                      {prod.summary}
                    </p>
                    <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-600">
                      <span>View Specs</span>
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  },
};

export interface CaseShowcaseBlockProps {
  heading: string;
  subtitle: string;
  limit: number;
}

export const CaseShowcaseBlockConfig: ComponentConfig<CaseShowcaseBlockProps> = {
  label: 'CMS 客户案例展示 (Case Showcase)',
  fields: {
    heading: { type: 'text', label: '区块标题' },
    subtitle: { type: 'textarea', label: '副标题' },
    limit: { type: 'number', label: '展示条数', min: 1, max: 6 },
  },
  defaultProps: {
    heading: 'Proven Global Case Studies',
    subtitle: 'Real-world project deliveries across key industrial sectors.',
    limit: 3,
  },
  render: ({ heading, subtitle, limit }) => {
    const { locale, cases } = usePuckSiteData();
    const list = cases.slice(0, Math.max(1, Number(limit) || 3));
    if (list.length === 0) return null;
    return (
      <section className="border-b border-zinc-200/70 bg-zinc-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {heading}
            </h2>
            {subtitle && <p className="mt-2 text-sm text-zinc-600">{subtitle}</p>}
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {list.map((c) => (
              <a
                key={c.slug}
                href={localizePath(locale, `/cases/${c.slug}`)}
                className="group rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
              >
                <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                  <Award className="h-3.5 w-3.5" />
                  <span>{c.client || 'Verified Client'}</span>
                </div>
                <h3 className="text-base font-bold text-zinc-900 group-hover:text-blue-700">
                  {c.title}
                </h3>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-zinc-600">
                  {c.summary}
                </p>
              </a>
            ))}
          </div>
        </div>
      </section>
    );
  },
};

export interface ArticleFeedBlockProps {
  heading: string;
  limit: number;
}

export const ArticleFeedBlockConfig: ComponentConfig<ArticleFeedBlockProps> = {
  label: 'CMS 资讯与技术文章流 (Article Feed)',
  fields: {
    heading: { type: 'text', label: '区块标题' },
    limit: { type: 'number', label: '展示篇数', min: 1, max: 6 },
  },
  defaultProps: {
    heading: 'Technical Insights & News',
    limit: 3,
  },
  render: ({ heading, limit }) => {
    const { locale, articles } = usePuckSiteData();
    const list = articles.slice(0, Math.max(1, Number(limit) || 3));
    if (list.length === 0) return null;
    return (
      <section className="border-b border-zinc-200/70 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex items-center justify-between gap-4">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {heading}
            </h2>
            <a
              href={localizePath(locale, '/articles')}
              className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
            >
              <span>All Articles</span>
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {list.map((art) => (
              <a
                key={art.slug}
                href={localizePath(locale, `/articles/${art.slug}`)}
                className="group rounded-2xl border border-zinc-200/80 bg-zinc-50/40 p-5 transition hover:border-blue-300 hover:bg-white hover:shadow-md"
              >
                <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
                  <BookOpen className="h-3.5 w-3.5 text-blue-600" />
                  <span>{art.content_type || 'Guide'}</span>
                </div>
                <h3 className="text-base font-semibold text-zinc-900 group-hover:text-blue-700">
                  {art.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-zinc-600">
                  {art.summary}
                </p>
              </a>
            ))}
          </div>
        </div>
      </section>
    );
  },
};

export interface FaqAccordionBlockProps {
  heading: string;
  limit: number;
}

export const FaqAccordionBlockConfig: ComponentConfig<FaqAccordionBlockProps> = {
  label: 'CMS 常见问题折叠块 (FAQ Accordion)',
  fields: {
    heading: { type: 'text', label: '区块标题' },
    limit: { type: 'number', label: '展示问题数', min: 1, max: 12 },
  },
  defaultProps: {
    heading: 'Frequently Asked Questions',
    limit: 6,
  },
  render: ({ heading, limit }) => {
    const { faqs } = usePuckSiteData();
    const list = faqs.slice(0, Math.max(1, Number(limit) || 6));
    if (list.length === 0) return null;
    return (
      <section className="bg-zinc-50/60 py-16 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-blue-600" />
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {heading}
            </h2>
          </div>
          <div className="space-y-3">
            {list.map((faq, idx) => (
              <details
                key={idx}
                open={idx === 0}
                className="group rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-2xs"
              >
                <summary className="cursor-pointer list-none text-sm font-semibold text-zinc-900">
                  {faq.question}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-zinc-600">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    );
  },
};
