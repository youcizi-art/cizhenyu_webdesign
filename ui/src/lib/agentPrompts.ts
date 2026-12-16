/**
 * Agent-side CMS/CRM deploy prompt (English). Aligns with AGENTS.md + cms-crm-deploy-workflow.
 * collections.contract.ts is the source of truth — no parallel business models.
 */
export function CMS_CRM_DEPLOY_AGENT_PROMPT(siteKey: string): string {
  return `Follow cms-crm-deploy-workflow (and the site template AGENTS.md). Validate collections.contract.ts, then use cmsmcp to idempotently create the nav group, required models, and all collections for site ${siteKey} (public/submit/member policies per site type; when reuseGlobalModel: true do not create parallel business models). Then call deploy_inject_seed (confirm: true) to inject seed/ multilingual data and media into CMS and switch dataSource to "cms". Reply to the user in their UI language; keep code and paths in English.`;
}
