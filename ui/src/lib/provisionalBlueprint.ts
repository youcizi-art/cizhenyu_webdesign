import type { CatalogPayload, SiteBlueprint, VisualContract } from '../types/studio';
import type { SiteSetupDraft } from './setupDraft';

function defaultVisualContractForType(siteType: string): VisualContract {
  const t = siteType || 'b2b';
  const byType: Record<string, Partial<VisualContract>> = {
    b2b: { heroLayout: 'auto', imagery: 'photo', density: 'balanced', motion: 'subtle', fontPairing: 'swiss-technical', surfaceTexture: 'hairline-grid', layoutVariance: 'balanced', photoTreatment: 'tinted-subtle' },
    landing: { heroLayout: 'auto', imagery: 'photo', density: 'airy', motion: 'moderate', fontPairing: 'modern-flagship', surfaceTexture: 'technical-dot', layoutVariance: 'editorial', photoTreatment: 'tinted-subtle' },
    news: { heroLayout: 'editorial', imagery: 'photo', density: 'compact', motion: 'none', fontPairing: 'editorial-serif', surfaceTexture: 'hairline-grid', layoutVariance: 'structured', photoTreatment: 'natural' },
    blog: { heroLayout: 'auto', imagery: 'photo', density: 'airy', motion: 'subtle', fontPairing: 'editorial-serif', surfaceTexture: 'editorial-grain', layoutVariance: 'editorial', photoTreatment: 'tinted-subtle' },
    affiliate: { heroLayout: 'auto', imagery: 'product', density: 'balanced', motion: 'subtle', fontPairing: 'clean-clinical', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    qa: { heroLayout: 'centered', imagery: 'geometric', density: 'balanced', motion: 'none', fontPairing: 'clean-clinical', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    forum: { heroLayout: 'auto', imagery: 'geometric', density: 'compact', motion: 'none', fontPairing: 'modern-flagship', surfaceTexture: 'clean', layoutVariance: 'structured', photoTreatment: 'natural' },
    custom: { heroLayout: 'auto', imagery: 'mixed', density: 'balanced', motion: 'subtle', fontPairing: 'modern-flagship', surfaceTexture: 'hairline-grid', layoutVariance: 'balanced', photoTreatment: 'tinted-subtle' },
  };
  const d = byType[t] || byType.custom;
  return {
    fontPairing: d.fontPairing || 'swiss-technical',
    fontDisplay: 'brand-sans',
    fontBody: 'brand-sans',
    density: d.density || 'balanced',
    radius: 'soft',
    motion: d.motion || 'subtle',
    heroLayout: d.heroLayout || 'auto',
    imagery: d.imagery || 'photo',
    surfaceTexture: d.surfaceTexture || 'hairline-grid',
    layoutVariance: d.layoutVariance || 'balanced',
    photoTreatment: d.photoTreatment || 'tinted-subtle',
  };
}

/**
 * 未拉取站点模板前的本地临时蓝图，供向导「站点设置 / 素材与参考」编辑。
 * 视觉气质默认 stylePackId=custom，交由 Agent + Floor / brand-tokens 约束，不在向导里点选固定视觉项。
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
    industry?.defaultModules || siteType?.defaultModules || ['company_info'];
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
    // 中性脚手架色：stylePack=custom 时 Agent 可在 Floor 内一次性重写 Material
    primaryColor: '#0F4C81',
    accentColor: '#F59E0B',
    surfaceMode: 'light',
    daisyTheme: 'brand',
    visualContract: defaultVisualContractForType(siteType?.id || draft.siteType || 'b2b'),
    stylePackId: 'custom',
    locales,
    defaultLocale: locales[0],
    routingMode: 'prefix_always',
    selectedModules: [...modules],
    enableCrmWidget: false,
    enableMemberAuthWidget: false,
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
    contentSourceMode: 'agent',
    materialDocs: [],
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
    stylePackId: provisional.stylePackId || siteBp.stylePackId,
    locales: provisional.locales.length ? provisional.locales : siteBp.locales,
    defaultLocale: provisional.defaultLocale || siteBp.defaultLocale,
    routingMode: provisional.routingMode || siteBp.routingMode,
    selectedModules: provisional.selectedModules.length
      ? provisional.selectedModules
      : siteBp.selectedModules,
    enableCrmWidget: provisional.enableCrmWidget,
    enableMemberAuthWidget: provisional.enableMemberAuthWidget,
    enableConversionDock: provisional.enableConversionDock,
    enableNewsletter: provisional.enableNewsletter,
    affiliateDisclosure: provisional.affiliateDisclosure,
    analytics: provisional.analytics,
    referenceSites: Array.isArray(provisional.referenceSites)
      ? provisional.referenceSites
      : siteBp.referenceSites || [],
    realBusinessMaterials: provisional.realBusinessMaterials,
    contentSourceMode: provisional.contentSourceMode || siteBp.contentSourceMode || 'agent',
    // 建站迁入后站点蓝图路径为准；仅当站点尚无材料时保留向导暂存清单
    materialDocs:
      Array.isArray(siteBp.materialDocs) && siteBp.materialDocs.length > 0
        ? siteBp.materialDocs
        : Array.isArray(provisional.materialDocs)
          ? provisional.materialDocs
          : [],
    linkedObjectProjectId: provisional.linkedObjectProjectId,
    templateId: provisional.templateId || siteBp.templateId,
  };
}
