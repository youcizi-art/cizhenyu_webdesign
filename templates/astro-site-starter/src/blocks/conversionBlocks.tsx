import type { ComponentConfig } from '@puckeditor/core';
import { ArrowRight, Check, Send, Zap } from 'lucide-react';
import { localizePath, usePuckSiteData } from './siteContext';

export interface CtaBannerProps {
  heading: string;
  description: string;
  buttonLabel: string;
  buttonHref: string;
  theme: 'dark' | 'blue' | 'light';
}

export const CtaBannerConfig: ComponentConfig<CtaBannerProps> = {
  label: '高转化行动号召横幅 (CTA Banner)',
  fields: {
    heading: { type: 'text', label: '主标题' },
    description: { type: 'textarea', label: '引导说明' },
    buttonLabel: { type: 'text', label: '按钮文案' },
    buttonHref: { type: 'text', label: '跳转链接' },
    theme: {
      type: 'radio',
      label: '风格配色',
      options: [
        { label: '深邃午夜', value: 'dark' },
        { label: '品牌科技蓝', value: 'blue' },
        { label: '极简浅灰', value: 'light' },
      ],
    },
  },
  defaultProps: {
    heading: 'Ready to Start Your Next Project?',
    description: 'Send us your drawings or specifications and receive an engineering quote within 24 hours.',
    buttonLabel: 'Request Free Quote',
    buttonHref: '/contact',
    theme: 'dark',
  },
  render: ({ heading, description, buttonLabel, buttonHref, theme }) => {
    const { locale } = usePuckSiteData();
    const boxClass =
      theme === 'blue'
        ? 'bg-blue-600 text-white'
        : theme === 'light'
          ? 'border border-zinc-200 bg-zinc-50 text-zinc-900'
          : 'bg-slate-950 text-white';
    const descClass =
      theme === 'light' ? 'text-zinc-600' : 'text-white/80';
    const btnClass =
      theme === 'blue'
        ? 'bg-white text-blue-700 hover:bg-blue-50'
        : theme === 'light'
          ? 'bg-zinc-900 text-white hover:bg-zinc-800'
          : 'bg-blue-600 text-white hover:bg-blue-500';
    return (
      <section className="bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className={`flex flex-col items-start justify-between gap-6 rounded-3xl p-8 sm:p-12 lg:flex-row lg:items-center ${boxClass}`}>
            <div className="max-w-2xl">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{heading}</h2>
              {description && <p className={`mt-3 text-sm leading-relaxed sm:text-base ${descClass}`}>{description}</p>}
            </div>
            {buttonLabel && (
              <a
                href={localizePath(locale, buttonHref)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold shadow-sm transition active:scale-[0.98] ${btnClass}`}
              >
                <span>{buttonLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </section>
    );
  },
};

export interface PricingTier {
  name: string;
  price: string;
  description: string;
  features: string;
  ctaLabel: string;
  highlighted: boolean;
}

export interface PricingTableProps {
  heading: string;
  subtitle: string;
  tiers: PricingTier[];
}

export const PricingTableConfig: ComponentConfig<PricingTableProps> = {
  label: '商业方案与报价表 (Pricing Table)',
  fields: {
    heading: { type: 'text', label: '区块标题' },
    subtitle: { type: 'textarea', label: '副标题' },
    tiers: {
      type: 'array',
      label: '报价套餐',
      arrayFields: {
        name: { type: 'text', label: '方案名称' },
        price: { type: 'text', label: '价格 / 起订量' },
        description: { type: 'text', label: '适用场景' },
        features: { type: 'textarea', label: '权益清单（每行一条）' },
        ctaLabel: { type: 'text', label: '按钮文案' },
        highlighted: {
          type: 'radio',
          label: '主推高亮',
          options: [
            { label: '是', value: true },
            { label: '否', value: false },
          ],
        },
      },
      getItemSummary: (item) => `${item.name || '方案'} (${item.price || '-'})`,
    },
  },
  defaultProps: {
    heading: 'Flexible Cooperation Plans',
    subtitle: 'From rapid sample validation to full OEM container production.',
    tiers: [
      {
        name: 'Sample & Prototyping',
        price: '7–10 Days',
        description: 'Validate material grade and tolerances before bulk order.',
        features: 'CAD engineering review\n3D sample / CNC prototype\nFull inspection report',
        ctaLabel: 'Order Sample',
        highlighted: false,
      },
      {
        name: 'OEM / ODM Batch',
        price: 'Factory Direct',
        description: 'Custom branding, tooling, and tiered wholesale pricing.',
        features: 'Custom logo & packaging\nDedicated QA engineer\nPriority production slot',
        ctaLabel: 'Request OEM Quote',
        highlighted: true,
      },
      {
        name: 'Global Distributor',
        price: 'Annual Contract',
        description: 'Regional inventory support and co-marketing resources.',
        features: 'Volume rebate policy\nSafety stock reservation\nTechnical training',
        ctaLabel: 'Become Partner',
        highlighted: false,
      },
    ],
  },
  render: ({ heading, subtitle, tiers }) => {
    const { locale } = usePuckSiteData();
    return (
      <section className="border-b border-zinc-200/70 bg-zinc-50/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{heading}</h2>
            {subtitle && <p className="mt-2 text-sm text-zinc-600">{subtitle}</p>}
          </div>
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {(tiers || []).map((tier, idx) => (
              <div
                key={idx}
                className={`flex flex-col rounded-2xl border p-6 transition ${
                  tier.highlighted
                    ? 'border-blue-600 bg-white shadow-lg ring-2 ring-blue-600/15'
                    : 'border-zinc-200/80 bg-white shadow-xs'
                }`}
              >
                <div className="text-sm font-semibold text-zinc-900">{tier.name}</div>
                <div className="mt-2 text-2xl font-extrabold tracking-tight text-zinc-900">
                  {tier.price}
                </div>
                <p className="mt-2 text-xs text-zinc-500">{tier.description}</p>
                <ul className="mt-5 flex-1 space-y-2 border-t border-zinc-100 pt-5 text-xs text-zinc-700">
                  {String(tier.features || '')
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((feat, fi) => (
                      <li key={fi} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                </ul>
                <a
                  href={localizePath(locale, '/contact')}
                  className={`mt-6 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                    tier.highlighted
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-800 hover:bg-zinc-100'
                  }`}
                >
                  {tier.ctaLabel || 'Inquire Now'}
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  },
};

export interface SmartFormBlockProps {
  formId: string;
  heading: string;
  subtitle: string;
  submitLabel: string;
  syncCrm: boolean;
  activepiecesWebhookUrl: string;
  activepiecesFlowName: string;
}

/**
 * 智能转化表单区块：
 * - 生产态通过原生 HTML form + `/api/inquiry` 提交，零 React 水合开销；
 * - 主链路写入磁帧鱼 CRM（保证不丢单），同时支持绑定 Activepieces Webhook 触发多触点自动化流。
 */
export const SmartFormBlockConfig: ComponentConfig<SmartFormBlockProps> = {
  label: '智能询盘与自动化表单 (Smart Form)',
  fields: {
    formId: { type: 'text', label: '表单标识 (formId)' },
    heading: { type: 'text', label: '表单标题' },
    subtitle: { type: 'textarea', label: '引导说明' },
    submitLabel: { type: 'text', label: '提交按钮文案' },
    syncCrm: {
      type: 'radio',
      label: '写入磁帧鱼 CRM 线索池',
      options: [
        { label: '开启（推荐）', value: true },
        { label: '仅走自定义 Webhook', value: false },
      ],
    },
    activepiecesFlowName: { type: 'text', label: '已绑定 Activepieces 流程名称（选填）' },
    activepiecesWebhookUrl: { type: 'text', label: 'Activepieces Webhook URL（选填）' },
  },
  defaultProps: {
    formId: 'homepage-inquiry',
    heading: 'Get a Custom Quote Within 24 Hours',
    subtitle: 'Tell us about your project requirements, quantities, or target delivery schedule.',
    submitLabel: 'Send Inquiry',
    syncCrm: true,
    activepiecesFlowName: '',
    activepiecesWebhookUrl: '',
  },
  render: (props) => {
    const { locale, isEditor } = usePuckSiteData();
    return (
      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-zinc-200/90 bg-zinc-50/50 p-6 shadow-sm sm:p-10">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900">{props.heading}</h2>
              {props.subtitle && <p className="mt-2 text-sm text-zinc-600">{props.subtitle}</p>}
              {isEditor && (props.activepiecesFlowName || props.activepiecesWebhookUrl) && (
                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  <Zap className="h-3.5 w-3.5" />
                  <span>
                    已联动 Activepieces：{props.activepiecesFlowName || props.activepiecesWebhookUrl}
                  </span>
                </div>
              )}
            </div>

            <form
              data-webdesign-smart-form={props.formId}
              data-locale={locale}
              data-webhook-url={props.activepiecesWebhookUrl || ''}
              action="/api/inquiry"
              method="post"
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  name="contact_name"
                  required
                  placeholder="Your Name *"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
                />
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="Business Email *"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <input
                  name="company"
                  placeholder="Company Name"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
                />
                <input
                  name="product_interest"
                  placeholder="Product / Specification"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
                />
              </div>
              <textarea
                name="message"
                rows={4}
                required
                placeholder="Tell us your quantity, target market, or custom requirements *"
                className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
              />
              <button
                type={isEditor ? 'button' : 'submit'}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98]"
              >
                <Send className="h-4 w-4" />
                <span>{props.submitLabel || 'Send Inquiry'}</span>
              </button>
            </form>
          </div>
        </div>
      </section>
    );
  },
};
