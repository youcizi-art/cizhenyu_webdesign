/**
 * 联盟营销 / 评测导购站点数据集合契约。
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
    name: '评测站点与透明度信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '站点名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '定位标语', type: 'text' },
      { name: 'summary', label: '评测方法论摘要', type: 'textarea' },
      { name: 'email', label: '编辑部邮箱', type: 'text' },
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
    logical: 'offer',
    name: '评测商品库',
    modelSlug: 'affiliate_demo_offer',
    reuseGlobalModel: false,
    groupSubPath: 'products',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '评测商品名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'brand', label: '品牌', type: 'text', isListDisplay: true },
      { name: 'badge_label', label: '编辑推荐徽章', type: 'text', isListDisplay: true },
      { name: 'rating', label: '综合评分', type: 'number', isListDisplay: true },
      { name: 'price_text', label: '参考售价', type: 'text', isListDisplay: true },
      { name: 'merchant_name', label: '合作商家', type: 'text' },
      { name: 'coupon_code', label: '专属优惠码', type: 'text' },
      { name: 'cta_text', label: '按钮文案', type: 'text' },
      { name: 'affiliate_url', label: '联盟跳转链接', type: 'text' },
      { name: 'pros', label: '核心优势', type: 'json', defaultValue: [] },
      { name: 'cons', label: '不足之处', type: 'json', defaultValue: [] },
      { name: 'specs_json', label: '对比规格', type: 'json', defaultValue: [] },
      { name: 'verdict', label: '实测结论', type: 'textarea' },
      { name: 'content', label: '完整评测正文', type: 'richtext' },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'roundup',
    name: 'Top 对比榜单专题',
    modelSlug: 'affiliate_demo_roundup',
    reuseGlobalModel: false,
    groupSubPath: 'products',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '榜单标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'summary', label: '导语', type: 'textarea' },
      { name: 'offer_slugs', label: '入选商品 Slug', type: 'json', defaultValue: [] },
      { name: 'methodology', label: '实测方法论', type: 'richtext' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'article',
    name: '买手选购指南',
    modelSlug: 'article',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '指南标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'faq',
    name: '选购常见问题',
    modelSlug: 'faq',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'question', label: '问题', type: 'text', required: true, isListDisplay: true },
      { name: 'answer', label: '回答', type: 'richtext', required: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
];
