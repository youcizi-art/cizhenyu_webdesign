import type { SiteBlueprint, SiteProject } from '../types/studio';

export type SetupWizardMode = 'create' | 'configure';

export interface SiteSetupDraft {
  siteKey: string;
  displayName: string;
  topic: string;
  siteType: string;
  industryId: string;
  customIndustryName: string;
}

export function emptySetupDraft(defaultSiteType = 'b2b'): SiteSetupDraft {
  return {
    siteKey: '',
    displayName: '',
    topic: '',
    siteType: defaultSiteType,
    industryId: '',
    customIndustryName: '',
  };
}

export function draftFromSiteBlueprint(
  site: SiteProject,
  blueprint: SiteBlueprint | null,
): SiteSetupDraft {
  return {
    siteKey: site.siteKey,
    displayName: blueprint?.displayName || site.displayName || '',
    topic: blueprint?.topic || site.topic || '',
    siteType: blueprint?.siteType || site.siteType || 'b2b',
    industryId: blueprint?.industryId || '',
    customIndustryName: blueprint?.customIndustryName || '',
  };
}
