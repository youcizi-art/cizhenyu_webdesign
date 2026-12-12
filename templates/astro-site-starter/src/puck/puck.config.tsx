import type { ComponentConfig, Config } from '@puckeditor/core';
import { BlockErrorBoundary } from '@/blocks/BlockErrorBoundary';
import {
  ArticleFeedBlockConfig,
  CaseShowcaseBlockConfig,
  FaqAccordionBlockConfig,
  GeoAnswerBlockConfig,
  ProductGridBlockConfig,
} from '@/blocks/cmsDataBlocks';
import {
  CtaBannerConfig,
  PricingTableConfig,
  SmartFormBlockConfig,
} from '@/blocks/conversionBlocks';
import { CUSTOM_BLOCKS } from '@/blocks/custom';
import {
  FeatureGridConfig,
  HeroCenteredConfig,
  HeroSplitConfig,
  TrustStatsConfig,
} from '@/blocks/heroBlocks';
import {
  RichTextConfig,
  SectionContainerConfig,
  SplitColumnsConfig,
} from '@/blocks/layoutBlocks';

/** 为每个区块自动包裹单区块容错边界，确保任意自定义区块报错绝不导致画布或线上页面白屏 */
function withSafeRender<T extends Record<string, any>>(
  name: string,
  cfg: ComponentConfig<T>,
): ComponentConfig<T> {
  const OriginalRender = cfg.render;
  return {
    ...cfg,
    render: (props: any) => (
      <BlockErrorBoundary blockName={cfg.label || name} blockId={props?.id}>
        <OriginalRender {...props} />
      </BlockErrorBoundary>
    ),
  };
}

const RAW_COMPONENTS: Record<string, ComponentConfig<any>> = {
  HeroSplit: HeroSplitConfig,
  HeroCentered: HeroCenteredConfig,
  TrustStats: TrustStatsConfig,
  FeatureGrid: FeatureGridConfig,
  GeoAnswerBlock: GeoAnswerBlockConfig,
  ProductGridBlock: ProductGridBlockConfig,
  CaseShowcaseBlock: CaseShowcaseBlockConfig,
  ArticleFeedBlock: ArticleFeedBlockConfig,
  FaqAccordionBlock: FaqAccordionBlockConfig,
  CtaBanner: CtaBannerConfig,
  PricingTable: PricingTableConfig,
  SmartFormBlock: SmartFormBlockConfig,
  SectionContainer: SectionContainerConfig,
  SplitColumns: SplitColumnsConfig,
  RichText: RichTextConfig,
  ...CUSTOM_BLOCKS,
};

const SAFE_COMPONENTS: Record<string, ComponentConfig<any>> = Object.fromEntries(
  Object.entries(RAW_COMPONENTS).map(([k, v]) => [k, withSafeRender(k, v)]),
);

const customKeys = Object.keys(CUSTOM_BLOCKS);

export const puckConfig: Config = {
  root: {
    fields: {
      title: { type: 'text', label: '页面 SEO 标题 (Title)' },
      description: { type: 'textarea', label: '页面 SEO 描述 (Meta Description)' },
    },
  },
  categories: {
    hero: {
      title: '首屏与品牌实力',
      components: ['HeroSplit', 'HeroCentered', 'TrustStats', 'FeatureGrid'],
    },
    cms: {
      title: 'CMS 动态数据与 GEO',
      components: [
        'GeoAnswerBlock',
        'ProductGridBlock',
        'CaseShowcaseBlock',
        'ArticleFeedBlock',
        'FaqAccordionBlock',
      ],
    },
    conversion: {
      title: '转化与自动化表单',
      components: ['SmartFormBlock', 'CtaBanner', 'PricingTable'],
    },
    layout: {
      title: '自由布局与嵌套容器',
      components: ['SectionContainer', 'SplitColumns', 'RichText'],
    },
    ...(customKeys.length > 0
      ? {
          custom: {
            title: 'AI 定制专属区块',
            components: customKeys,
          },
        }
      : {}),
  },
  components: SAFE_COMPONENTS,
};
