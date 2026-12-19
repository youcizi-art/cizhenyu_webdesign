/**
 * 资讯门户 / 行业媒体数据集合契约。
 */
export interface CmsFieldSpec {
  name: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'number'
    | 'select'
    | 'multi_select'
    | 'boolean'
    | 'date'
    | 'image'
    | 'multi_image'
    | 'file'
    | 'richtext'
    | 'json'
    | 'relation'
    | 'relation_single'
    | 'relation_multi'
    | 'reference';
  required?: boolean;
  options?: Array<string | { label: string; value: string }>;
  defaultValue?: unknown;
  isListDisplay?: boolean;
  ui?: { group?: '_seo' | '_schema' | '_geo' };
}

export interface CmsCollectionContract {
  logical: string;
  name: string;
  modelSlug: string;
  reuseGlobalModel: boolean;
  groupSubPath: string;
  presentationMode: 'list' | 'single_form';
  apiMode: 'public_read' | 'submit_only' | 'member_write' | 'member_read';
  fields: CmsFieldSpec[];
}

export const SITE_COLLECTIONS_CONTRACT: CmsCollectionContract[] = [
  {
    logical: 'company_info',
    name: '媒体品牌与编辑部信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '媒体名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '媒体口号', type: 'text' },
      { name: 'summary', label: '媒体简介', type: 'textarea' },
      { name: 'email', label: '投稿/编辑部邮箱', type: 'text' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'content_block',
    name: '首页叙事区块',
    modelSlug: 'content_block',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'block_key', label: '区块标识', type: 'text', required: true, isListDisplay: true },
      { name: 'title', label: '标题', type: 'text', isListDisplay: true },
      { name: 'subtitle', label: '副标题', type: 'textarea' },
      { name: 'cta_label', label: '按钮文案', type: 'text' },
      { name: 'cta_url', label: '按钮链接', type: 'text' },
      { name: 'extra_json', label: '扩展数据', type: 'json' },
      { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'content_category',
    name: '新闻频道',
    modelSlug: 'content_category',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'name', label: '频道名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: '频道 Slug', type: 'text', isListDisplay: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'article',
    name: '深度报道与行业资讯',
    modelSlug: 'article',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '报道标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'author', label: '记者/专栏作者', type: 'text', isListDisplay: true },
      { name: 'summary', label: '导语摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
      { name: 'short_answer', label: 'GEO 要点摘要', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'flash_news',
    name: '7×24 行业快讯',
    modelSlug: 'news_demo_flash_news',
    reuseGlobalModel: false,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '快讯标题', type: 'text', required: true, isListDisplay: true },
      { name: 'summary', label: '快讯正文', type: 'textarea', required: true },
      { name: 'channel', label: '所属频道', type: 'text', isListDisplay: true },
      { name: 'is_breaking', label: '突发标记', type: 'boolean', defaultValue: false },
      { name: 'published_time', label: '发布时间', type: 'text', isListDisplay: true },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'page',
    name: '编辑部专题页',
    modelSlug: 'page',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'subscriber',
    name: '简报邮件订阅',
    modelSlug: 'news_demo_subscriber',
    reuseGlobalModel: false,
    groupSubPath: 'business',
    presentationMode: 'list',
    apiMode: 'submit_only',
    fields: [
      { name: 'email', label: '订阅邮箱', type: 'text', required: true, isListDisplay: true },
      { name: 'source', label: '订阅来源', type: 'text' },
    ],
  },
];
