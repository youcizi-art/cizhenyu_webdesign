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
  topic: string;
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

export interface SiteBlueprint {
  version: number;
  siteKey: string;
  siteType: string;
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
  surfaceMode: 'light' | 'dark';
  daisyTheme: string;
  locales: string[];
  defaultLocale: string;
  selectedModules: string[];
  enableCrmWidget: boolean;
  enableConversionDock: boolean;
  analytics: SiteAnalyticsConfig;
  referenceSites: ReferenceSiteEntry[];
  realBusinessMaterials: string;
  linkedObjectProjectId: string;
  templateId: string;
  hasBuiltOnce: boolean;
  updatedAt?: string;
}

export interface SiteTypeSpec {
  id: string;
  name: string;
  badge: string;
  description: string;
  supportsIndustryPresets: boolean;
  supportsMembership: boolean;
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
  apiMode: 'public_read' | 'submit_only';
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
  surfaceMode: 'light' | 'dark';
  defaultModules: string[];
  toneGuide: string;
}

export interface ColorPalettePreset {
  id: string;
  name: string;
  primary: string;
  accent: string;
  daisyTheme: string;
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
  industries: string[];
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
  site: SiteProject;
}

export interface AgentModelEntry {
  id: string;
  name?: string;
  description?: string;
  badge?: string;
}

export interface AgentModelGroup {
  id: string;
  name: string;
  models: AgentModelEntry[];
}

export interface AgentModelFailure {
  id: string;
  name: string;
  message: string;
}

export interface FreeTokenStatus {
  installed: boolean;
  running: boolean;
  url: string;
  wired: boolean;
  connections: number;
  modelsCount: number;
  defaultModel?: string;
}

export interface AgentConfiguredProvider {
  id: string;
  name: string;
  api: 'openai-completions' | 'openai-responses' | 'anthropic-messages' | 'google-generative-ai' | string;
  baseURL: string;
  apiKeyEnv?: string;
  hasApiKey: boolean;
  models: string[];
  managedByFreeToken?: boolean;
  source?: 'dsh' | 'opencode';
}

export interface UpsertAgentProviderPayload {
  providerId: string;
  displayName: string;
  api: string;
  baseURL: string;
  apiKey?: string;
  models: string[];
  setAsDefault?: boolean;
  defaultModelId?: string;
}

export interface AgentModelCatalogResponse {
  ok: boolean;
  agentId: string;
  default?: { provider?: string; model?: string };
  groups: AgentModelGroup[];
  failures: AgentModelFailure[];
  providers?: AgentConfiguredProvider[];
  freeToken: FreeTokenStatus;
}

export interface PickedElementInfo {
  tag: string;
  text: string;
  className?: string;
  sourceFile?: string;
  sourceLoc?: string;
  pathname?: string;
}

export interface UploadedAttachment {
  name: string;
  relPath: string;
  size: number;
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
    checks: Array<{ id: string; ok: boolean; title: string; detail: string }>;
  };
  cmsContract: {
    valid: boolean;
    namespace: string;
    errors: string[];
    warnings: string[];
    collections: Array<{ slug: string; name: string; modelSlug: string; apiMode: string }>;
  };
  launchReadiness: {
    ok: boolean;
    ready: boolean;
    warningCount: number;
    warnings: Array<{ level: 'warning' | 'info'; file: string; title: string; suggestion: string }>;
  };
}
