/**
 * 站点数据集合与字段契约（真源：cizhenyu_payload sites/b2b/b2b-models.json）。
 *
 * 规则：
 * - reuseGlobalModel=true 时禁止发明平行模型；字段名必须与 CMS 一致
 * - _seo / _schema / _geo 分组不可拆、不可改名
 * - Agent 只可消费本契约已声明字段；扩展集合须先对齐 CMS 全局模型再改契约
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
  /** 优先复用 cizhenyu_payload 标准全局模型；仅特殊定制模块新建 {siteKey}_{logical} 模型 */
  modelSlug: string;
  reuseGlobalModel: boolean;
  groupSubPath: 'settings' | 'products' | 'content' | 'business';
  presentationMode: 'list' | 'single_form';
  apiMode: 'public_read' | 'submit_only';
  fields: CmsFieldSpec[];
}

const SEO_SCHEMA_GEO_FIELDS: CmsFieldSpec[] = [
  { name: 'seo_title', label: 'SEO 标题', type: 'text', ui: { group: '_seo' } },
  { name: 'seo_description', label: 'SEO 描述', type: 'textarea', ui: { group: '_seo' } },
  { name: 'canonical_url', label: '规范 URL', type: 'text', ui: { group: '_seo' } },
  {
    name: 'robots_directive',
    label: 'Robots 指令',
    type: 'select',
    options: ['index,follow', 'noindex,follow', 'noindex,nofollow'],
    defaultValue: 'index,follow',
    ui: { group: '_seo' },
  },
  { name: 'og_image', label: '社交分享图', type: 'image', ui: { group: '_seo' } },
  {
    name: 'schema_type',
    label: 'Schema 类型',
    type: 'select',
    options: ['None', 'Article', 'Product', 'FAQPage', 'LocalBusiness', 'WebPage', 'Organization'],
    defaultValue: 'None',
    ui: { group: '_schema' },
  },
  { name: 'schema_mapping', label: 'Schema 字段映射', type: 'json', ui: { group: '_schema' } },
  {
    name: 'short_answer',
    label: 'GEO 简答',
    type: 'textarea',
    ui: { group: '_geo' },
  },
];

export const SITE_COLLECTIONS_CONTRACT: CmsCollectionContract[] = [
  {
    logical: 'company_info',
    name: '企业基础信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '公司名称', type: 'text', required: true, isListDisplay: true },
      { name: 'organization_type', label: '组织类型', type: 'text' },
      {
        name: 'company_type',
        label: '公司类型',
        type: 'select',
        options: [
          'manufacturer',
          'supplier',
          'service_provider',
          'software_company',
          'education',
          'organization',
          'other',
        ],
        isListDisplay: true,
      },
      { name: 'logo', label: 'Logo', type: 'image' },
      { name: 'footer_logo', label: '底部logo', type: 'image' },
      { name: 'slogan', label: 'Slogan / 标语', type: 'text' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'website', label: '官网地址', type: 'text' },
      { name: 'address', label: '公司地址', type: 'textarea' },
      { name: 'country', label: '国家/地区', type: 'text' },
      { name: 'phone', label: '联系电话', type: 'text' },
      { name: 'email', label: '联系邮箱', type: 'text' },
      { name: 'founding_date', label: '成立时间', type: 'text' },
      { name: 'social_profiles', label: '社交媒体 / sameAs', type: 'json', defaultValue: [] },
      { name: 'employee_count', label: '员工人数', type: 'number' },
      { name: 'factory_area', label: '工厂面积', type: 'text' },
      { name: 'main_services', label: '主营服务', type: 'textarea' },
      { name: 'about_content', label: '公司简介(富文本)', type: 'richtext' },
      { name: 'highlights', label: '关键指标', type: 'json', defaultValue: [] },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'Organization' } : f
      ),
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
      { name: 'image', label: '配图', type: 'image' },
      { name: 'cta_label', label: '按钮文案', type: 'text' },
      { name: 'cta_url', label: '按钮链接', type: 'text' },
      { name: 'extra_json', label: '扩展数据', type: 'json' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
      },
    ],
  },
  {
    logical: 'product',
    name: '核心产品',
    modelSlug: 'b2b_product',
    reuseGlobalModel: true,
    groupSubPath: 'products',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '产品标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'sku', label: 'SKU / 型号', type: 'text', isListDisplay: true },
      { name: 'brand', label: '品牌', type: 'text', isListDisplay: true },
      { name: 'spec_data', label: '产品规格参数', type: 'json' },
      { name: 'images', label: '产品图片 (多图)', type: 'multi_image' },
      { name: 'price', label: '参考价格', type: 'number' },
      { name: 'price_currency', label: '价格币种', type: 'text', defaultValue: 'USD' },
      {
        name: 'availability',
        label: '可售状态',
        type: 'select',
        options: ['InStock', 'OutOfStock', 'PreOrder'],
        defaultValue: 'InStock',
      },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'tagline', label: '一句话定位', type: 'text' },
      { name: 'description', label: '详细描述', type: 'richtext' },
      { name: 'advantages', label: '核心优势', type: 'json', defaultValue: [] },
      { name: 'video_url', label: '产品视频 URL', type: 'text' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      { name: 'url_slug', label: '访问路径', type: 'text' },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'Product' } : f
      ),
    ],
  },
  {
    logical: 'article',
    name: '技术资讯与指南',
    modelSlug: 'article',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'author', label: '作者', type: 'text', isListDisplay: true },
      {
        name: 'content_type',
        label: '内容类型',
        type: 'select',
        options: [
          { label: '新闻/资讯', value: 'news' },
          { label: '购买指南', value: 'buying_guide' },
          { label: '对比评测', value: 'comparison' },
          { label: '技术指南', value: 'technical' },
          { label: '应用指南', value: 'application_guide' },
        ],
        defaultValue: 'news',
        isListDisplay: true,
      },
      { name: 'cover', label: '封面', type: 'image' },
      { name: 'content', label: '正文', type: 'richtext' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'excerpt', label: '文章导读', type: 'textarea' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      { name: 'url_slug', label: '访问路径', type: 'text' },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'Article' } : f
      ),
    ],
  },
  {
    logical: 'faq',
    name: '常见问题 (FAQ)',
    modelSlug: 'faq',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'question', label: '问题', type: 'text', required: true, isListDisplay: true },
      { name: 'answer', label: '回答', type: 'richtext', required: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0, isListDisplay: true },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      ...SEO_SCHEMA_GEO_FIELDS,
    ],
  },

  {
    logical: 'case_study',
    name: '客户案例',
    modelSlug: 'case_study',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '案例标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'industry', label: '所属领域', type: 'text', isListDisplay: true },
      { name: 'client_name', label: '客户名称', type: 'text', isListDisplay: true },
      { name: 'cover', label: '封面', type: 'image' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'challenge', label: '项目挑战', type: 'richtext' },
      { name: 'solution', label: '解决方案', type: 'richtext' },
      { name: 'results', label: '量化成果', type: 'richtext' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'Article' } : f
      ),
    ],
  },
  {
    logical: 'industry',
    name: '行业解决方案',
    modelSlug: 'industry',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'name', label: '行业名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'cover', label: '封面', type: 'image' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'pain_points', label: '痛点剖析', type: 'richtext' },
      { name: 'solution_overview', label: '方案概述', type: 'richtext' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'WebPage' } : f
      ),
    ],
  },
  {
    logical: 'resource',
    name: '资料与手册',
    modelSlug: 'resource',
    reuseGlobalModel: true,
    groupSubPath: 'content',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '资料标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      {
        name: 'resource_type',
        label: '资料类型',
        type: 'select',
        options: ['catalog', 'whitepaper', 'manual', 'datasheet', 'certificate'],
        defaultValue: 'catalog',
        isListDisplay: true,
      },
      { name: 'cover', label: '封面图', type: 'image' },
      { name: 'download_file', label: '下载文件', type: 'multi_file' },
      { name: 'file_format', label: '文件格式', type: 'text' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'WebPage' } : f
      ),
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
      {
        name: 'location',
        label: '区域',
        type: 'select',
        options: ['header', 'footer', 'sidebar'],
        defaultValue: 'header',
        isListDisplay: true,
      },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
      },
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
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
      },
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
      { name: 'title', label: '页面标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'summary', label: '页面摘要', type: 'textarea' },
      { name: 'content', label: '页面正文', type: 'richtext' },
      {
        name: 'status',
        label: '发布状态',
        type: 'select',
        options: ['draft', 'published'],
        defaultValue: 'published',
        isListDisplay: true,
      },
      ...SEO_SCHEMA_GEO_FIELDS.map((f) =>
        f.name === 'schema_type' ? { ...f, defaultValue: 'WebPage' } : f
      ),
    ],
  },

  {
    /** 询盘字段对接另议；此处仅保留集合登记，避免 Agent 另起模型 */
    logical: 'inquiry',
    name: '客户询盘表单',
    modelSlug: 'b2b_inquiry',
    reuseGlobalModel: true,
    groupSubPath: 'business',
    presentationMode: 'list',
    apiMode: 'submit_only',
    fields: [
      { name: 'subject', label: '需求主题', type: 'text', isListDisplay: true },
      { name: 'name', label: '联系人姓名', type: 'text', required: true, isListDisplay: true },
      { name: 'email', label: '电子邮箱', type: 'text', required: true, isListDisplay: true },
      { name: 'phone', label: '联系电话', type: 'text' },
      { name: 'country', label: '国家/地区', type: 'text', isListDisplay: true },
      { name: 'content', label: '具体需求', type: 'textarea', required: true },
      { name: 'source', label: '流量来源', type: 'text' },
    ],
  },
];
