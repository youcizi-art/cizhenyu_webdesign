import type { ComponentConfig } from '@puckeditor/core';
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { localizePath, usePuckSiteData } from './siteContext';

export interface HeroSplitProps {
  badge: string;
  headline: string;
  subheadline: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  imageUrl: string;
  theme: 'light' | 'dark';
  showHighlights: boolean;
}

export const HeroSplitConfig: ComponentConfig<HeroSplitProps> = {
  label: '非对称商业首屏 (Hero Split)',
  fields: {
    badge: { type: 'text', label: '顶部品牌徽章' },
    headline: { type: 'textarea', label: '首屏主标题 (H1)' },
    subheadline: { type: 'textarea', label: '副标题 / 价值主张' },
    primaryCtaLabel: { type: 'text', label: '主按钮文案' },
    primaryCtaHref: { type: 'text', label: '主按钮链接' },
    secondaryCtaLabel: { type: 'text', label: '次按钮文案（留空隐藏）' },
    secondaryCtaHref: { type: 'text', label: '次按钮链接' },
    imageUrl: { type: 'text', label: '右侧主图路径或 URL（留空展示指标卡）' },
    theme: {
      type: 'radio',
      label: '首屏氛围',
      options: [
        { label: '明亮商务', value: 'light' },
        { label: '深邃工业', value: 'dark' },
      ],
    },
    showHighlights: {
      type: 'radio',
      label: '显示核心数据指标',
      options: [
        { label: '显示', value: true },
        { label: '隐藏', value: false },
      ],
    },
  },
  defaultProps: {
    badge: 'ISO 9001 Verified Manufacturer',
    headline: 'Precision Industrial Solutions Built for Global Supply Chains',
    subheadline:
      'Direct factory manufacturing with strict QA inspection, rapid OEM/ODM prototyping, and dependable worldwide delivery.',
    primaryCtaLabel: 'Request a Quote',
    primaryCtaHref: '/contact',
    secondaryCtaLabel: 'Explore Products',
    secondaryCtaHref: '/products',
    imageUrl: '',
    theme: 'light',
    showHighlights: true,
  },
  render: (props) => {
    const { locale, company } = usePuckSiteData();
    const isDark = props.theme === 'dark';
    const highlights = company.highlights?.length
      ? company.highlights
      : [
          { metric: '15+', label: 'Years Manufacturing' },
          { metric: '60+', label: 'Countries Served' },
          { metric: '99.6%', label: 'On-Time Delivery' },
          { metric: '24h', label: 'Engineering Support' },
        ];

    return (
      <section
        className={`relative overflow-hidden border-b py-16 sm:py-24 ${
          isDark
            ? 'border-white/10 bg-slate-950 text-slate-50'
            : 'border-zinc-200/80 bg-gradient-to-b from-slate-50 via-white to-white text-zinc-900'
        }`}
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
          <div className="lg:col-span-7">
            {props.badge && (
              <div
                className={`mb-5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  isDark
                    ? 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-400/25'
                    : 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{props.badge}</span>
              </div>
            )}
            <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.25rem]">
              {props.headline}
            </h1>
            <p
              className={`mt-5 max-w-2xl text-base leading-relaxed sm:text-lg ${
                isDark ? 'text-slate-300' : 'text-zinc-600'
              }`}
            >
              {props.subheadline}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              {props.primaryCtaLabel && (
                <a
                  href={localizePath(locale, props.primaryCtaHref)}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98]"
                >
                  <span>{props.primaryCtaLabel}</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
              )}
              {props.secondaryCtaLabel && (
                <a
                  href={localizePath(locale, props.secondaryCtaHref)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-6 py-3.5 text-sm font-semibold transition active:scale-[0.98] ${
                    isDark
                      ? 'border-white/20 bg-white/5 text-white hover:bg-white/10'
                      : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  {props.secondaryCtaLabel}
                </a>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            {props.imageUrl ? (
              <div className="overflow-hidden rounded-3xl border border-black/10 shadow-xl">
                <img
                  src={props.imageUrl}
                  alt={props.headline}
                  className="h-full max-h-[420px] w-full object-cover"
                />
              </div>
            ) : (
              <div className="rounded-3xl border border-white/10 bg-slate-900 p-6 text-white shadow-2xl sm:p-8">
                <div className="flex items-center justify-between border-b border-white/10 pb-4 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                    <ShieldCheck className="h-4 w-4 text-blue-400" />
                    <span>{company.name}</span>
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    Global Ready
                  </span>
                </div>
                {props.showHighlights && (
                  <div className="mt-6 grid grid-cols-2 gap-4">
                    {highlights.slice(0, 4).map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                      >
                        <div className="text-2xl font-extrabold tracking-tight text-white">
                          {item.metric}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">{item.label}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  },
};

export interface HeroCenteredProps {
  badge: string;
  headline: string;
  subheadline: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
}

export const HeroCenteredConfig: ComponentConfig<HeroCenteredProps> = {
  label: '居中极简首屏 (Hero Centered)',
  fields: {
    badge: { type: 'text', label: '顶部徽章' },
    headline: { type: 'textarea', label: '主标题 (H1)' },
    subheadline: { type: 'textarea', label: '副标题' },
    primaryCtaLabel: { type: 'text', label: '主按钮文案' },
    primaryCtaHref: { type: 'text', label: '主按钮链接' },
    secondaryCtaLabel: { type: 'text', label: '次按钮文案（选填）' },
    secondaryCtaHref: { type: 'text', label: '次按钮链接' },
  },
  defaultProps: {
    badge: 'Next-Generation Platform',
    headline: 'Build Faster, Rank Higher, Convert Globally',
    subheadline:
      'Designed for clarity, performance, and measurable business growth across every market and language.',
    primaryCtaLabel: 'Get Started',
    primaryCtaHref: '/contact',
    secondaryCtaLabel: 'View Catalog',
    secondaryCtaHref: '/products',
  },
  render: (props) => {
    const { locale } = usePuckSiteData();
    return (
      <section className="relative overflow-hidden border-b border-zinc-200/80 bg-gradient-to-b from-blue-50/45 via-white to-white py-20 sm:py-28">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          {props.badge && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200/80">
              <Sparkles className="h-3.5 w-3.5" />
              {props.badge}
            </span>
          )}
          <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-zinc-900 sm:text-5xl lg:text-6xl">
            {props.headline}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-600 sm:text-lg">
            {props.subheadline}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {props.primaryCtaLabel && (
              <a
                href={localizePath(locale, props.primaryCtaHref)}
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                <span>{props.primaryCtaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
            {props.secondaryCtaLabel && (
              <a
                href={localizePath(locale, props.secondaryCtaHref)}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-6 py-3.5 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50"
              >
                {props.secondaryCtaLabel}
              </a>
            )}
          </div>
        </div>
      </section>
    );
  },
};

export interface TrustStatsProps {
  title: string;
  items: Array<{ metric: string; label: string; note?: string }>;
}

export const TrustStatsConfig: ComponentConfig<TrustStatsProps> = {
  label: '核心实力数据条 (Trust Stats)',
  fields: {
    title: { type: 'text', label: '区域标题（选填）' },
    items: {
      type: 'array',
      label: '指标卡片',
      arrayFields: {
        metric: { type: 'text', label: '核心数值' },
        label: { type: 'text', label: '指标说明' },
        note: { type: 'text', label: '补充描述（选填）' },
      },
      getItemSummary: (item) => `${item.metric || ''} ${item.label || ''}`.trim() || '数据指标',
    },
  },
  defaultProps: {
    title: '',
    items: [
      { metric: '18+ Years', label: 'Manufacturing Heritage', note: 'Dedicated precision facilities' },
      { metric: '65+ Countries', label: 'Global Distribution', note: 'Europe, North America & APAC' },
      { metric: 'ISO 9001', label: 'Certified Quality', note: '100% pre-shipment inspection' },
      { metric: '24 Hours', label: 'Technical Response', note: 'Direct engineering support' },
    ],
  },
  render: ({ title, items }) => (
    <section className="border-b border-zinc-200/80 bg-zinc-50/70 py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {title && (
          <h2 className="mb-8 text-center text-lg font-bold tracking-tight text-zinc-900">
            {title}
          </h2>
        )}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
          {(items || []).map((item, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs transition hover:shadow-md"
            >
              <div className="text-2xl font-extrabold tracking-tight text-blue-700 sm:text-3xl">
                {item.metric}
              </div>
              <div className="mt-1.5 text-sm font-semibold text-zinc-900">{item.label}</div>
              {item.note && <div className="mt-1 text-xs text-zinc-500">{item.note}</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  ),
};

export interface FeatureGridProps {
  eyebrow: string;
  heading: string;
  subtitle: string;
  columns: 2 | 3 | 4;
  items: Array<{ title: string; description: string }>;
}

export const FeatureGridConfig: ComponentConfig<FeatureGridProps> = {
  label: '核心优势特性网格 (Feature Grid)',
  fields: {
    eyebrow: { type: 'text', label: '顶部小标签' },
    heading: { type: 'text', label: '区块标题' },
    subtitle: { type: 'textarea', label: '区块副标题' },
    columns: {
      type: 'radio',
      label: '每行列数',
      options: [
        { label: '2 列', value: 2 },
        { label: '3 列', value: 3 },
        { label: '4 列', value: 4 },
      ],
    },
    items: {
      type: 'array',
      label: '特性卡片',
      arrayFields: {
        title: { type: 'text', label: '特性标题' },
        description: { type: 'textarea', label: '详细说明' },
      },
      getItemSummary: (item) => item.title || '特性项',
    },
  },
  defaultProps: {
    eyebrow: 'CAPABILITIES',
    heading: 'Why Global Buyers Choose Our Team',
    subtitle: 'Transparent processes, certified materials, and consistent lead times at scale.',
    columns: 3,
    items: [
      {
        title: 'Strict Quality Control',
        description: 'Multi-stage dimensional and pressure testing with full batch traceability.',
      },
      {
        title: 'Flexible OEM & ODM',
        description: 'Rapid CAD review, custom tooling, and private-label packaging tailored to your market.',
      },
      {
        title: 'Reliable Global Logistics',
        description: 'Export-ready packaging with seamless ocean, air, and door-to-door delivery options.',
      },
    ],
  },
  render: ({ eyebrow, heading, subtitle, columns, items }) => {
    const colClass =
      columns === 2
        ? 'md:grid-cols-2'
        : columns === 4
          ? 'md:grid-cols-2 lg:grid-cols-4'
          : 'md:grid-cols-3';
    return (
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            {eyebrow && (
              <div className="text-xs font-semibold uppercase tracking-widest text-blue-600">
                {eyebrow}
              </div>
            )}
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
              {heading}
            </h2>
            {subtitle && <p className="mt-3 text-sm leading-relaxed text-zinc-600">{subtitle}</p>}
          </div>
          <div className={`mt-10 grid grid-cols-1 gap-6 ${colClass}`}>
            {(items || []).map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-zinc-200/80 bg-zinc-50/50 p-6 transition hover:-translate-y-0.5 hover:border-blue-200 hover:bg-white hover:shadow-md"
              >
                <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h3 className="text-base font-semibold text-zinc-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  },
};
