export interface DeployAgentInfo {
  id: string;
  label: string;
  installed?: boolean;
  builtin?: boolean;
}

export interface SitePreviewState {
  running: boolean;
  port: number | null;
  url: string | null;
}

export interface SiteProject {
  siteKey: string;
  namespace: string;
  path: string;
  displayName: string;
  dataSource: 'mock' | 'cms';
  locales: string[];
  defaultLocale: string;
  installStatus: 'ready' | 'installing' | 'pending' | 'error';
  installError: string | null;
  preview: SitePreviewState;
  hasDist: boolean;
  hasBlueprint: boolean;
  hasBuiltOnce: boolean;
  siteType: string;
  deployTarget?: 'pages' | 'workers_static_assets' | string;
  selectedModules?: string[];
  installedTemplateDir?: string;
  hasDedicatedTemplate?: boolean;
  topic: string;
  /** Blueprint / site.config: inject official CRM chat widget */
  enableCrmWidget?: boolean;
  crmWidget?: { enabled?: boolean; origin?: string; siteId?: string };
  /** Blueprint / site.config: inject CMS member login-status widget */
  enableMemberAuthWidget?: boolean;
  memberAuthWidget?: {
    enabled?: boolean;
    origin?: string;
    siteKey?: string;
    theme?: string;
    mount?: string;
  };
  updatedAt: string;
}

export interface ObjectProjectSummary {
  id: string;
  folderName: string;
  displayName: string;
  siteKey: string;
  siteOrigin: string | null;
  cmsLinked: boolean;
}

export interface ReferenceSiteEntry {
  url: string;
  aspects: string[];
}

export interface SiteAnalyticsConfig {
  ga4Id: string;
  gtmId: string;
  googleSiteVerification: string;
  bingSiteVerification: string;
}

/** 蓝图视觉契约：材质方向（非章节计划），由编译器确定性生成 brand-tokens.css */
export interface VisualContract {
  fontPairing?: string;
  fontDisplay: string;
  fontBody: string;
  density: 'airy' | 'balanced' | 'compact';
  radius: 'sharp' | 'soft' | 'pill';
  motion: 'none' | 'subtle' | 'moderate';
  heroLayout: 'auto' | 'split' | 'centered' | 'media-stage' | 'fullscreen' | 'editorial';
  imagery: 'photo' | 'product' | 'geometric' | 'mixed';
  surfaceTexture?: 'clean' | 'hairline-grid' | 'technical-dot' | 'editorial-grain';
  layoutVariance?: 'structured' | 'balanced' | 'editorial';
  photoTreatment?: 'natural' | 'tinted-subtle' | 'duotone';
}

export type SurfaceMode = 'light' | 'dark' | 'adaptive' | 'contrast-hero';

export interface SiteBlueprint {
  version: number;
  siteKey: string;
  siteType: string;
  deployTarget?: 'pages' | 'workers_static_assets' | string;
  deployTargetReason?: string;
  installedTemplateDir?: string;
  topic: string;
  industryId: string;
  customIndustryName: string;
  displayName: string;
  slogan: string;
  contactEmail: string;
  whatsapp: string;
  logoPath: string;
  primaryColor: string;
  accentColor: string;
  surfaceMode: SurfaceMode;
  daisyTheme: string;
  /** 字体/密度/动效/Hero/素材策略 — 缺省由编译器按站点类型补齐 */
  visualContract?: VisualContract;
  /** 灵感风格包 id（映射 visualContract；非第三方 DESIGN.md 原文） */
  stylePackId?: string;
  locales: string[];
  defaultLocale: string;
  routingMode?: string;
  selectedModules: string[];
  enableCrmWidget: boolean;
  enableMemberAuthWidget?: boolean;
  enableConversionDock: boolean;
  enableNewsletter?: boolean;
  affiliateDisclosure?: string;
  analytics: SiteAnalyticsConfig;
  referenceSites: ReferenceSiteEntry[];
  realBusinessMaterials: string;
  /** agent=自撰（默认）；materials=资料优先 */
  contentSourceMode?: 'agent' | 'materials';
  /** 本地 anydoc 转换后的业务资料清单 */
  materialDocs?: MaterialDocEntry[];
  linkedObjectProjectId: string;
  templateId: string;
  hasBuiltOnce: boolean;
  updatedAt?: string;
}

export interface MaterialDocEntry {
  id: string;
  name: string;
  relPath: string;
  mdRelPath: string;
  status: 'ok' | 'error' | string;
  error?: string;
  chars?: number;
  staged?: boolean;
}

export interface SiteTypeSpec {
  id: string;
  name: string;
  badge: string;
  templateDir?: string;
  hasDedicatedTemplate?: boolean;
  description: string;
  supportsIndustryPresets: boolean;
  supportsMembership: boolean;
  defaultDeployTarget?: 'pages' | 'workers_static_assets' | string;
  recommendedTemplate: string;
  defaultModules: string[];
}

export interface ModuleGroupSpec {
  id: string;
  label: string;
  description: string;
}

export interface SiteModuleItem {
  id: string;
  logical: string;
  modelSlug: string | null;
  reuseGlobalModel: boolean;
  isFeatureOnly?: boolean;
  name: string;
  shortDesc: string;
  group: string;
  groupSubPath: string;
  presentationMode: 'list' | 'single_form';
  apiMode: 'public_read' | 'submit_only' | 'member_write' | 'member_read';
  routeHint: string;
  siteTypes: string[];
  locked: boolean;
  requires?: string[];
  pairedWith?: string[];
}

export interface B2bIndustryPreset {
  id: string;
  name: string;
  tagline: string;
  recommendedTemplate: string;
  defaultTheme: string;
  primaryColor: string;
  accentColor: string;
  surfaceMode: SurfaceMode;
  defaultModules: string[];
  toneGuide: string;
}

export interface ColorPalettePreset {
  id: string;
  name: string;
  category?: 'industrial' | 'saas' | 'editorial' | 'organic' | string;
  canvas?: string;
  primary: string;
  accent: string;
  daisyTheme: string;
  surfaceMode?: SurfaceMode;
  fontPairing?: string;
}

export interface FontPairingPreset {
  id: string;
  name: string;
  tagline: string;
  displayFamily: string;
  bodyFamily: string;
  monoFamily: string;
  googleFontsUrl: string;
  displayWeight: number;
  displayTracking: string;
  sampleHeading: string;
  sampleSub: string;
}

export interface VisualOptionPreset {
  id: string;
  label: string;
  desc: string;
}

/** 灵感风格包（catalog）：只映射到 visualContract / 主辅色 */
export interface StylePackPreset {
  id: string;
  name: string;
  tagline: string;
  inspiredBy: string;
  siteTypes?: string[];
  primaryColor: string;
  accentColor: string;
  surfaceMode: SurfaceMode | string;
  visualContract: Partial<VisualContract> & {
    fontPairing?: string;
  };
}

export interface LocaleOption {
  code: string;
  label: string;
}

export interface TemplateRecipeCard {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  siteTypes?: string[];
  industries: string[];
  /** 选中该版式时自动套用的默认气质风格包（可再换） */
  defaultStylePackId?: string;
  previewTheme: {
    bg: string;
    surface: string;
    primary: string;
    accent: string;
    heroStyle: string;
  };
  layoutHighlights: string[];
}

export interface CatalogPayload {
  siteTypes: SiteTypeSpec[];
  moduleGroups: ModuleGroupSpec[];
  modules: SiteModuleItem[];
  industries: B2bIndustryPreset[];
  palettes: ColorPalettePreset[];
  locales: LocaleOption[];
  fontPairings?: FontPairingPreset[];
  surfaceTextures?: VisualOptionPreset[];
  surfaceModes?: VisualOptionPreset[];
  layoutVariances?: VisualOptionPreset[];
  photoTreatments?: VisualOptionPreset[];
  stylePacks?: StylePackPreset[];
  templates: TemplateRecipeCard[];
}

export interface BridgeContext {
  ok: boolean;
  bridgeOffline?: boolean;
  sitesDir?: string;
  objectDir?: string;
  cms?: { loggedIn: boolean; origin: string | null; username?: string };
  crm?: { loggedIn: boolean; origin: string | null };
  cf?: { authorized: boolean; accountId: string | null; zones?: Array<{ id: string; name: string }> };
}

export interface BootstrapResponse {
  ok: boolean;
  context: BridgeContext;
  sitesRoot: string;
  sites: SiteProject[];
  objectProjects: ObjectProjectSummary[];
  agents: DeployAgentInfo[];
  catalog: CatalogPayload;
}

export interface AgentStreamEvent {
  seq: number;
  kind: 'stage' | 'thinking' | 'tool_call' | 'tool_result' | 'text' | 'error' | 'done';
  title: string;
  detail?: string | null;
  tool?: string | null;
  status?: 'running' | 'success' | 'warning' | 'error' | string | null;
  timestamp: string;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  agentId?: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentId?: string;
  status?: string;
  ok?: boolean;
  error?: string | null;
  steps?: AgentStreamEvent[];
  toolCalls?: string[];
  checkpointBeforeId?: string | null;
  checkpointAfterId?: string | null;
  checkpointId?: string | null;
  /** @deprecated 兼容旧字段；语义同 checkpointBeforeId */
  checkpointHash?: string | null;
  createdAt: string;
}

export interface ActiveTurnSnapshot {
  running: boolean;
  turnId?: string;
  sessionId?: string;
  agentId?: string;
  phaseText?: string;
  stepCount?: number;
  currentTool?: string | null;
  events?: AgentStreamEvent[];
}

export interface SiteWorkspaceResponse {
  ok: boolean;
  site: SiteProject;
  blueprint: SiteBlueprint;
  sessions: ChatSessionSummary[];
  activeSessionId: string | null;
  messages: ChatMessage[];
  activeTurn: ActiveTurnSnapshot;
}

export interface BlueprintGenerateResponse {
  ok: boolean;
  blueprint: SiteBlueprint;
  contractCount: number;
  skillPath: string;
  skillMarkdown: string;
  initialPrompt: string;
  /** initial = first build; update = incremental after hasBuiltOnce */
  buildMode?: 'initial' | 'update';
  site: SiteProject;
}

export interface PickedElementInfo {
  tag: string;
  text: string;
  className?: string;
  sourceFile?: string;
  sourceLoc?: string;
  pathname?: string;
  /** 预览页当前语种（来自 document.lang / overlay） */
  locale?: string;
  /** img/video/src 或从 background-image 提取的 URL */
  mediaSrc?: string;
  /** 计算样式 background-image 中的 url(...) */
  bgImage?: string;
  mediaType?: 'image' | 'video' | 'background' | 'source' | string;
  /** 可选 data-wd-media-field */
  mediaField?: string;
}

/**
 * 与 embeds `AgentPipelineMode` 同构。
 * auto/light → Studio 透传（与原生 UI 同文）；full → 短门禁合同；蓝图轮单独 turnKind=blueprint。
 */
export type PipelineMode = 'auto' | 'full' | 'light';

/** Studio → Agent 派发种类（服务端 resolveTurnKind） */
export type AgentTurnKind = 'blueprint' | 'user_full' | 'pass_through';

export interface UploadedAttachment {
  name: string;
  relPath: string;
  size: number;
  /** Studio 可访问的预览/下载地址（上传接口返回） */
  publicUrl?: string;
  /** 站点尚未创建时落盘到 .webdesign-staging，建站后迁入工程 */
  staged?: boolean;
}

export interface SiteAuditResponse {
  ok: boolean;
  seoGeo: {
    siteKey: string;
    score: number;
    passed: number;
    total: number;
    allPassed: boolean;
    checks: Array<{ id: string; category: string; ok: boolean; title: string; detail: string }>;
  };
  uiQuality: {
    siteKey: string;
    score: number;
    passed: number;
    total: number;
    allPassed: boolean;
    tiers?: {
      floor: { passed: number; total: number; allPassed: boolean; failed: string[] };
      reflex: { passed: number; total: number; allPassed: boolean; failed: string[] };
      finish: { passed: number; total: number; allPassed: boolean; failed: string[] };
    };
    craftReport?: {
      siteKey: string;
      floorPassed: boolean;
      recommendationCount: number;
      summary: string;
      recommendations: Array<{
        priority: 'P0' | 'P1' | 'P2' | string;
        id: string;
        title: string;
        detail: string;
        action: string;
      }>;
    };
    checks: Array<{
      id: string;
      ok: boolean;
      title: string;
      detail: string;
      tier?: 'floor' | 'reflex' | 'finish';
    }>;
  };
  cmsContract: {
    valid: boolean;
    namespace: string;
    errors: string[];
    warnings: string[];
    collections: Array<{ slug: string; name: string; modelSlug: string; apiMode: string }>;
  };
  cmsReadiness?: {
    siteKey: string;
    score: number;
    passed: number;
    total: number;
    allPassed: boolean;
    checks: Array<{ id: string; ok: boolean; title: string; detail: string }>;
  };
  launchReadiness: {
    ok: boolean;
    ready: boolean;
    warningCount: number;
    warnings: Array<{ level: 'warning' | 'info'; file: string; title: string; suggestion: string }>;
  };
}
