export interface CmsFieldSpec {
  name: string;
  label: string;
  type:
    | 'text' | 'textarea' | 'number' | 'select' | 'multi_select' | 'boolean' | 'date'
    | 'image' | 'multi_image' | 'file' | 'richtext' | 'json'
    | 'relation' | 'relation_single' | 'relation_multi' | 'reference';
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
    name: '站点基础信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '站点名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '标语', type: 'text' },
      { name: 'summary', label: '简介', type: 'textarea' },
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
    logical: 'article',
    name: '资讯文章',
    modelSlug: 'article',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'author', label: '作者', type: 'text', isListDisplay: true },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'page',
    name: '自定义专题页',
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
];
