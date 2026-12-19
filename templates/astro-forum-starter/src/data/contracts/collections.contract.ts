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
    name: '社区身份信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '社区名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '社区标语', type: 'text' },
      { name: 'summary', label: '简介', type: 'textarea' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'content_category',
    name: '讨论版块',
    modelSlug: 'content_category',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'name', label: '版块名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: '版块 Slug', type: 'text', isListDisplay: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'thread',
    name: '论坛主题帖',
    modelSlug: 'forum_demo_thread',
    reuseGlobalModel: false,
    groupSubPath: 'community',
    presentationMode: 'list',
    apiMode: 'member_write',
    fields: [
      { name: 'title', label: '主题标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'category_slug', label: '所属版块', type: 'text', isListDisplay: true },
      { name: 'author_name', label: '发帖会员', type: 'text', isListDisplay: true },
      { name: 'content', label: '帖子正文', type: 'richtext', required: true },
      { name: 'is_pinned', label: '置顶', type: 'boolean', defaultValue: false },
      { name: 'reply_count', label: '回复数', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'reply',
    name: '盖楼回帖',
    modelSlug: 'forum_demo_reply',
    reuseGlobalModel: false,
    groupSubPath: 'community',
    presentationMode: 'list',
    apiMode: 'member_write',
    fields: [
      { name: 'target_slug', label: '主题 Slug', type: 'text', required: true, isListDisplay: true },
      { name: 'author_name', label: '回复会员', type: 'text', required: true, isListDisplay: true },
      { name: 'content', label: '回复内容', type: 'richtext', required: true },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'page',
    name: '静态页面',
    modelSlug: 'page',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '页面标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
];
