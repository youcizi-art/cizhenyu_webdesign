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
  topic: string;
  updatedAt: string;
}

export interface SiteBlueprint {
  version: number;
  siteKey: string;
  topic: string;
  industryId: string;
  displayName: string;
  slogan: string;
  contactEmail: string;
  logoPath: string;
  primaryColor: string;
  accentColor: string;
  surfaceMode: 'light' | 'dark';
  daisyTheme: string;
  locales: string[];
  defaultLocale: string;
  selectedModules: string[];
  enableCrmWidget: boolean;
  templateId: string;
  hasBuiltOnce: boolean;
  updatedAt?: string;
}

export interface B2bModuleGroup {
  id: string;
  label: string;
  description: string;
}

export interface B2bModuleItem {
  id: string;
  logical: string;
  modelSlug: string;
  name: string;
  shortDesc: string;
  group: string;
  groupSubPath: string;
  presentationMode: 'list' | 'single_form';
  apiMode: 'public_read' | 'submit_only';
  routeHint: string;
  locked: boolean;
  defaultEnabled: boolean;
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
  moduleGroups: B2bModuleGroup[];
  modules: B2bModuleItem[];
  industries: B2bIndustryPreset[];
  palettes: ColorPalettePreset[];
  locales: LocaleOption[];
  templates: TemplateRecipeCard[];
}

export interface BridgeContext {
  ok: boolean;
  bridgeOffline?: boolean;
  sitesDir?: string;
  cms?: { loggedIn: boolean; origin: string | null; username?: string };
  crm?: { loggedIn: boolean; origin: string | null };
  cf?: { authorized: boolean; accountId: string | null; zones?: Array<{ id: string; name: string }> };
}

export interface BootstrapResponse {
  ok: boolean;
  context: BridgeContext;
  sitesRoot: string;
  sites: SiteProject[];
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
  createdAt: string;
}

export interface ActiveTurnSnapshot {
  running: boolean;
  turnId?: string;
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
  messages: ChatMessage[];
  activeTurn: ActiveTurnSnapshot;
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
  cmsContract: {
    valid: boolean;
    namespace: string;
    errors: string[];
    warnings: string[];
    collections: Array<{ slug: string; name: string; modelSlug: string; apiMode: string }>;
  };
}
