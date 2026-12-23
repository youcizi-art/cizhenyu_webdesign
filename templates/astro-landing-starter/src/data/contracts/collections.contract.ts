/**
 * 单页落地页站点数据集合契约（仅包含高转化单页所需的 5 个精简集合）。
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
    | 'checkbox'
        | 'image'
    | 'multi_image'
    | 'multi_file'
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
    name: '产品/品牌基础信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '品牌名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '核心标语', type: 'text' },
      { name: 'summary', label: '产品摘要', type: 'textarea' },
      { name: 'email', label: '联系邮箱', type: 'text' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'content_block',
    name: '单页转化区块',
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
    logical: 'case_study',
    name: '客户成果与证言',
    modelSlug: 'case_study',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '证言标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'client_name', label: '客户/团队', type: 'text', isListDisplay: true },
      { name: 'summary', label: '证言内容', type: 'textarea' },
      { name: 'metric', label: '成果指标', type: 'text' },
      { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'faq',
    name: '常见问答',
    modelSlug: 'faq',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'question', label: '问题', type: 'text', required: true, isListDisplay: true },
      { name: 'answer', label: '回答', type: 'richtext', required: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
      { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },

  {
    logical: 'nav_menu',
    name: '导航菜单',
    modelSlug: 'nav_menu',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'name', label: '菜单名称', type: 'text', required: true, isListDisplay: true },
      { name: 'location', label: '区域', type: 'select', options: ['header', 'footer', 'sidebar'], defaultValue: 'header' },
      { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'nav_menu_item',
    name: '导航菜单项',
    modelSlug: 'nav_menu_item',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'label', label: '菜单文案', type: 'text', required: true, isListDisplay: true },
      { name: 'href', label: '链接地址', type: 'text', required: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0, isListDisplay: true },
      { name: 'status', label: '发布状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'inquiry',
    name: '留资与预约线索',
    modelSlug: 'b2b_inquiry',
    reuseGlobalModel: true,
    groupSubPath: 'business',
    presentationMode: 'list',
    apiMode: 'submit_only',
    fields: [
      { name: 'subject', label: '需求主题', type: 'text', isListDisplay: true },
      { name: 'name', label: '姓名', type: 'text', required: true, isListDisplay: true },
      { name: 'email', label: '邮箱', type: 'text', required: true, isListDisplay: true },
      { name: 'content', label: '需求说明', type: 'textarea', required: true },
      { name: 'source', label: 'UTM 流量来源', type: 'text' },
    ],
  },
];
