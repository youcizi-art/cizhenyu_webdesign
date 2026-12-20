export interface CmsFieldSpec {
  name: string;
  label: string;
  type:
    | 'text' | 'textarea' | 'number' | 'select' | 'multi_select' | 'checkbox'     | 'image' | 'multi_image' | 'multi_file' | 'richtext' | 'json'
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
    name: '知识库品牌信息',
    modelSlug: 'company_info',
    reuseGlobalModel: true,
    groupSubPath: 'settings',
    presentationMode: 'single_form',
    apiMode: 'public_read',
    fields: [
      { name: 'company_name', label: '知识库名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slogan', label: '定位标语', type: 'text' },
      { name: 'summary', label: '简介', type: 'textarea' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'doc_page',
    name: '树状知识库文档',
    modelSlug: 'kb_demo_doc_page',
    reuseGlobalModel: false,
    groupSubPath: 'knowledge',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'title', label: '文档标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'space_slug', label: '所属知识空间', type: 'text', isListDisplay: true },
      { name: 'parent_slug', label: '父级文档 Slug', type: 'text' },
      { name: 'summary', label: '摘要', type: 'textarea' },
      { name: 'content', label: '正文', type: 'richtext', required: true },
      { name: 'sort_order', label: '排序', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
      { name: 'short_answer', label: 'GEO 简答', type: 'textarea', ui: { group: '_geo' } },
    ],
  },
  {
    logical: 'question',
    name: '问答问题库',
    modelSlug: 'kb_demo_question',
    reuseGlobalModel: false,
    groupSubPath: 'community',
    presentationMode: 'list',
    apiMode: 'member_write',
    fields: [
      { name: 'title', label: '问题标题', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'topic', label: '话题', type: 'text', isListDisplay: true },
      { name: 'author_name', label: '提问者', type: 'text', isListDisplay: true },
      { name: 'content', label: '问题详情', type: 'richtext' },
      { name: 'solved', label: '已解决', type: 'checkbox', defaultValue: false },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'answer',
    name: '问答解答库',
    modelSlug: 'kb_demo_answer',
    reuseGlobalModel: false,
    groupSubPath: 'community',
    presentationMode: 'list',
    apiMode: 'member_write',
    fields: [
      { name: 'question_slug', label: '关联问题 Slug', type: 'text', required: true, isListDisplay: true },
      { name: 'author_name', label: '回答者', type: 'text', required: true, isListDisplay: true },
      { name: 'content', label: '回答正文', type: 'richtext', required: true },
      { name: 'is_accepted', label: '最佳答案', type: 'checkbox', defaultValue: false },
      { name: 'upvotes', label: '赞同数', type: 'number', defaultValue: 0 },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'entity',
    name: '术语百科词典',
    modelSlug: 'entity',
    reuseGlobalModel: true,
    groupSubPath: 'knowledge',
    presentationMode: 'list',
    apiMode: 'public_read',
    fields: [
      { name: 'entity_name', label: '术语名称', type: 'text', required: true, isListDisplay: true },
      { name: 'slug', label: 'URL Slug', type: 'text', isListDisplay: true },
      { name: 'summary', label: '定义摘要', type: 'textarea' },
      { name: 'status', label: '状态', type: 'select', options: ['draft', 'published'], defaultValue: 'published' },
    ],
  },
  {
    logical: 'faq',
    name: '常见问题',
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
