import type { CatalogPayload, SiteBlueprint, VisualContract } from '../types/studio';
import type { SiteSetupDraft } from './setupDraft';

function defaultVisualContractForType(siteType: string): VisualContract {
  const t = siteType || 'b2b';
  const byType: Record<string, Partial<VisualContract>> = {
    b2b: { heroLayout: 'split', imagery: 'product', density: 'balanced', motion: 'subtle' },
    landing: { heroLayout: 'centered', imagery: 'product', density: 'airy', motion: 'moderate' },
    news: { heroLayout: 'editorial', imagery: 'photo', density: 'compact', motion: 'none' },
    blog: { heroLayout: 'centered', imagery: 'photo', density: 'airy', motion: 'subtle' },
    affiliate: { heroLayout: 'split', imagery: 'product', density: 'balanced', motion: 'subtle' },
    qa: { heroLayout: 'centered', imagery: 'geometric', density: 'balanced', motion: 'none' },
    forum: { heroLayout: 'split', imagery: 'geometric', density: 'compact', motion: 'none' },
    custom: { heroLayout: 'split', imagery: 'mixed', density: 'balanced', motion: 'subtle' },
  };
  const d = byType[t] || byType.custom;
  return {
    fontDisplay: 'brand-sans',
    fontBody: 'brand-sans',
    density: d.density || 'balanced',
    radius: 'soft',
    motion: d.motion || 'subtle',
    heroLayout: d.heroLayout || 'split',
    imagery: d.imagery || 'mixed',
  };
}

/**
 * 未拉取站点模板前的本地临时蓝图，供向导步骤 4–6 编辑。
 * 拉取模板后会与服务端蓝图合并。
 */
export function buildProvisionalBlueprint(
  draft: SiteSetupDraft,
  catalog: CatalogPayload,
): SiteBlueprint {
  const siteKey = draft.siteKey.trim().toLowerCase() || 'draft';
  const siteType =
    catalog.siteTypes.find((t) => t.id === draft.siteType) || catalog.siteTypes[0];
  const industry =
    siteType?.supportsIndustryPresets && draft.industryId
      ? catalog.industries.find((i) => i.id === draft.industryId) || null
      : null;
  const modules =
    industry?.defaultModules || siteType?.defaultModules || ['home', 'about', 'contact'];
  const locales = ['en-US', 'zh-CN'];

  return {
    version: 2,
    siteKey,
    siteType: siteType?.id || draft.siteType || 'b2b',
    topic: draft.topic.trim(),
    industryId: siteType?.supportsIndustryPresets ? draft.industryId : '',
    customIndustryName:
      siteType?.supportsIndustryPresets && draft.industryId === 'custom'
        ? draft.customIndustryName
        : '',
    displayName: draft.displayName.trim() || siteKey,
    slogan: '',
    contactEmail: '',
    whatsapp: '',
    logoPath: '',
    primaryColor: industry?.primaryColor || '#0F4C81',
    accentColor: industry?.accentColor || '#F59E0B',
    surfaceMode: industry?.surfaceMode || 'light',
    daisyTheme: industry?.defaultTheme || 'corporate',
    visualContract: defaultVisualContractForType(siteType?.id || draft.siteType || 'b2b'),
    locales,
    defaultLocale: locales[0],
    routingMode: 'prefix_always',
    selectedModules: [...modules],
    enableCrmWidget: false,
    enableConversionDock: (siteType?.id || 'b2b') === 'b2b',
    enableNewsletter: ['blog', 'news', 'affiliate'].includes(siteType?.id || ''),
    affiliateDisclosure:
      siteType?.id === 'affiliate'
        ? 'Disclosure: We independently test and review every product. When you buy through links on our site, we may earn an affiliate commission at no extra cost to you.'
        : '',
    analytics: {
      ga4Id: '',
      gtmId: '',
      googleSiteVerification: '',
      bingSiteVerification: '',
    },
    referenceSites: [],
    realBusinessMaterials: '',
    linkedObjectProjectId: '',
    templateId: industry?.recommendedTemplate || siteType?.recommendedTemplate || '',
    hasBuiltOnce: false,
  };
}

/** 将临时蓝图中的可编辑字段叠到已拉取模板的服务端蓝图上（站点类型/模板目录以服务端为准） */
export function mergeProvisionalIntoSiteBlueprint(
  siteBp: SiteBlueprint,
  provisional: SiteBlueprint,
): SiteBlueprint {
  return {
    ...siteBp,
    topic: provisional.topic || siteBp.topic,
    displayName: provisional.displayName || siteBp.displayName,
    industryId: provisional.industryId,
    customIndustryName: provisional.customIndustryName,
    slogan: provisional.slogan,
    contactEmail: provisional.contactEmail,
    whatsapp: provisional.whatsapp,
    logoPath: provisional.logoPath || siteBp.logoPath,
    primaryColor: provisional.primaryColor,
    accentColor: provisional.accentColor,
    surfaceMode: provisional.surfaceMode,
    daisyTheme: provisional.daisyTheme,
    visualContract: provisional.visualContract || siteBp.visualContract,
    locales: provisional.locales.length ? provisional.locales : siteBp.locales,
    defaultLocale: provisional.defaultLocale || siteBp.defaultLocale,
    routingMode: provisional.routingMode || siteBp.routingMode,
    selectedModules: provisional.selectedModules.length
      ? provisional.selectedModules
      : siteBp.selectedModules,
    enableCrmWidget: provisional.enableCrmWidget,
    enableConversionDock: provisional.enableConversionDock,
    enableNewsletter: provisional.enableNewsletter,
    affiliateDisclosure: provisional.affiliateDisclosure,
    analytics: provisional.analytics,
    referenceSites: provisional.referenceSites,
    realBusinessMaterials: provisional.realBusinessMaterials,
    linkedObjectProjectId: provisional.linkedObjectProjectId,
    templateId: provisional.templateId || siteBp.templateId,
  };
}
