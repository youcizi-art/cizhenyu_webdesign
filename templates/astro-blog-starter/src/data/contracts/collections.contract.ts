/**
 * 独立博客 / 数字花园数据集合契约。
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
    name: '博主与站点信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '博客名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '副标题', type: 'text' },
      { name: 'summary', label: '简介', type: 'textarea' },
      { name: 'about_content', label: '关于我长文', type: 'richtext' },
      { name: 'email', label: '联系邮箱', type: 'text' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'article',
    name: '博客文章与专栏长文',
    modelSlug: 'article',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '文章标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'author', label: '作者', type: 'text', isListDisplay: true },
      { name: 'cover', label: '封面图', type: 'image' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
      { name: 'short_answer', label: 'GEO 核心结论', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'subscriber',
    name: '邮件订阅列表',
    modelSlug: 'blog_demo_subscriber',
    reuseGlobalModel: false,
    groupSubPath: 'business',
    presentationMode: 'list',
    apiMode: 'submit_only',
    fields: [
      { name: 'name', label: '称呼', type: 'text' },
      { name: 'email', label: '订阅邮箱', type: 'text', required: true, isListDisplay: true },
      { name: 'source', label: '订阅来源页', type: 'text' },
    ],
  },
];
