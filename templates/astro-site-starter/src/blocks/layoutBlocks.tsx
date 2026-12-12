import type { ComponentConfig, Slot } from '@puckeditor/core';

export interface SectionContainerProps {
  background: 'white' | 'subtle' | 'dark' | 'tint';
  paddingY: 'sm' | 'md' | 'lg';
  maxWidth: '5xl' | '6xl' | '7xl' | 'full';
  content: Slot;
}

const BG_CLASS: Record<SectionContainerProps['background'], string> = {
  white: 'bg-white text-zinc-900',
  subtle: 'bg-zinc-50 text-zinc-900',
  dark: 'bg-slate-950 text-slate-50',
  tint: 'bg-blue-50/50 text-zinc-900',
};

const PAD_CLASS: Record<SectionContainerProps['paddingY'], string> = {
  sm: 'py-10 sm:py-12',
  md: 'py-14 sm:py-20',
  lg: 'py-20 sm:py-28',
};

const WIDTH_CLASS: Record<SectionContainerProps['maxWidth'], string> = {
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
  full: 'max-w-none',
};

export const SectionContainerConfig: ComponentConfig<SectionContainerProps> = {
  label: '自由容器区块',
  fields: {
    background: {
      type: 'select',
      label: '背景风格',
      options: [
        { label: '纯白', value: 'white' },
        { label: '柔和浅灰', value: 'subtle' },
        { label: '深邃午夜', value: 'dark' },
        { label: '浅蓝品牌底色', value: 'tint' },
      ],
    },
    paddingY: {
      type: 'radio',
      label: '上下留白',
      options: [
        { label: '紧凑', value: 'sm' },
        { label: '标准', value: 'md' },
        { label: '宽敞', value: 'lg' },
      ],
    },
    maxWidth: {
      type: 'select',
      label: '内容宽度',
      options: [
        { label: '标准 (6xl)', value: '6xl' },
        { label: '宽幅 (7xl)', value: '7xl' },
        { label: '聚焦阅读 (5xl)', value: '5xl' },
        { label: '通栏 (100%)', value: 'full' },
      ],
    },
    content: {
      type: 'slot',
      label: '嵌套内容',
    },
  },
  defaultProps: {
    background: 'white',
    paddingY: 'md',
    maxWidth: '7xl',
    content: [],
  },
  render: ({ background, paddingY, maxWidth, content: Content }) => (
    <section className={`${BG_CLASS[background] || BG_CLASS.white} ${PAD_CLASS[paddingY] || PAD_CLASS.md}`}>
      <div className={`${WIDTH_CLASS[maxWidth] || WIDTH_CLASS['7xl']} mx-auto px-4 sm:px-6 lg:px-8`}>
        <Content />
      </div>
    </section>
  ),
};

export interface SplitColumnsProps {
  ratio: '50-50' | '60-40' | '40-60';
  gap: 'sm' | 'md' | 'lg';
  verticalAlign: 'start' | 'center';
  left: Slot;
  right: Slot;
}

export const SplitColumnsConfig: ComponentConfig<SplitColumnsProps> = {
  label: '双栏分屏布局',
  fields: {
    ratio: {
      type: 'select',
      label: '左右比例',
      options: [
        { label: '均衡 50 / 50', value: '50-50' },
        { label: '左宽右窄 60 / 40', value: '60-40' },
        { label: '左窄右宽 40 / 60', value: '40-60' },
      ],
    },
    gap: {
      type: 'radio',
      label: '列间距',
      options: [
        { label: '紧凑', value: 'sm' },
        { label: '标准', value: 'md' },
        { label: '宽敞', value: 'lg' },
      ],
    },
    verticalAlign: {
      type: 'radio',
      label: '垂直对齐',
      options: [
        { label: '顶部对齐', value: 'start' },
        { label: '居中对齐', value: 'center' },
      ],
    },
    left: { type: 'slot', label: '左侧插槽' },
    right: { type: 'slot', label: '右侧插槽' },
  },
  defaultProps: {
    ratio: '50-50',
    gap: 'md',
    verticalAlign: 'center',
    left: [],
    right: [],
  },
  render: ({ ratio, gap, verticalAlign, left: Left, right: Right }) => {
    const gapClass = gap === 'sm' ? 'gap-6' : gap === 'lg' ? 'gap-12' : 'gap-8';
    const alignClass = verticalAlign === 'center' ? 'items-center' : 'items-start';
    const leftSpan = ratio === '60-40' ? 'lg:col-span-7' : ratio === '40-60' ? 'lg:col-span-5' : 'lg:col-span-6';
    const rightSpan = ratio === '60-40' ? 'lg:col-span-5' : ratio === '40-60' ? 'lg:col-span-7' : 'lg:col-span-6';
    return (
      <div className={`grid grid-cols-1 lg:grid-cols-12 ${gapClass} ${alignClass}`}>
        <div className={leftSpan}>
          <Left />
        </div>
        <div className={rightSpan}>
          <Right />
        </div>
      </div>
    );
  },
};

export interface RichTextProps {
  eyebrow: string;
  heading: string;
  body: string;
  align: 'left' | 'center';
}

export const RichTextConfig: ComponentConfig<RichTextProps> = {
  label: '标题与图文段落',
  fields: {
    eyebrow: { type: 'text', label: '顶部小标签（选填）' },
    heading: { type: 'text', label: '主标题' },
    body: { type: 'textarea', label: '正文内容' },
    align: {
      type: 'radio',
      label: '对齐方式',
      options: [
        { label: '左对齐', value: 'left' },
        { label: '居中', value: 'center' },
      ],
    },
  },
  defaultProps: {
    eyebrow: 'WHY CHOOSE US',
    heading: 'Engineered for Long-Term Global Reliability',
    body: 'Share your core manufacturing advantages, quality assurance process, and OEM/ODM customization capabilities clearly and concisely.',
    align: 'left',
  },
  render: ({ eyebrow, heading, body, align }) => (
    <div className={align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      {eyebrow && (
        <div className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-600">
          {eyebrow}
        </div>
      )}
      {heading && (
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">
          {heading}
        </h2>
      )}
      {body && (
        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-600 sm:text-base">
          {body}
        </p>
      )}
    </div>
  ),
};
