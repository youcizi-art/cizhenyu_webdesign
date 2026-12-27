/**
 * Agent-side CMS/CRM deploy prompts. Aligns with AGENTS.md + cms-crm-deploy-workflow.
 * collections.contract.ts is the source of truth — no parallel business models.
 *
 * Go-live ≠ full: light/auto handoffs stay short (params → deploy_publish_site).
 * Full handoffs may run delivery gates first.
 */

import type { AgentPipelineMode } from '@cizhenyu/workbench-embeds/agent-chat';

/** 内容模式说明（可拼进对话；日常透传轮默认不注入） */
export function CONTENT_MODE_HINT(dataSource: 'mock' | 'cms' | string): string {
  const live = dataSource === 'cms';
  return live
    ? '当前为直连线上（live）：改内容默认写 CMS；勿默认双写 seed。改 CMS 内容 ≠ 重新部署站点；未明示上线前禁止 deploy_*。业务文案禁止写入 .astro/组件（见 content-data-path）。'
    : '当前为本地（local）：改内容默认写 seed；勿默认改线上。未明示上线前禁止 deploy_publish_site / deploy_inject_seed（含 static Pages）。业务文案禁止写入 .astro/组件（见 content-data-path）。';
}

/** Short CMS wire/go-live ask — no step ritual (pass-through style). */
export function CMS_CRM_DEPLOY_AGENT_PROMPT(siteKey: string): string {
  return `请为站点 ${siteKey} 走 cms 上线：按站点 AGENTS.md，优先一次调用 deploy_publish_site（publishMode=cms, confirm:true）。缺表再用 cmsmcp 补洞；reuseGlobalModel:true。不要当成蓝图续建。`;
}

/** Wizard handoff: user chose publish options; Agent should execute deploy_publish_site. */
export type SitePublishAgentBrief = {
  siteKey: string;
  displayName?: string;
  /** static = seed only; cms = bootstrap + seed + build with PUBLIC_CMS_API_BASE */
  publishMode: 'static' | 'cms';
  /** create = may change domain/project; update = reuse config, CMS seed skipExisting */
  deployMode: 'create' | 'update';
  /** CMS create only: purge site ns then rebuild */
  clearRebuild?: boolean;
  /** static→pages（forum/qa 仍 workers）；cms→workers_static_assets */
  deployTarget?: string;
  domain?: string;
  projectName?: string;
  syncObject?: boolean;
  /** CRM widget enabled on site — register hostname after publish */
  enableCrmWidget?: boolean;
  /** Member login-status widget — ensure FrontendSite origin allowlist */
  enableMemberAuthWidget?: boolean;
  crmRegistration?: {
    mode: 'create' | 'attach' | 'skip';
    siteId?: string;
    siteName?: string;
  };
  /** Inherit Studio pipelineMode; light/auto = publish only; full = gates then publish */
  pipelineMode?: AgentPipelineMode;
};

function publishModeLabel(brief: SitePublishAgentBrief): string {
  if (brief.publishMode === 'static') {
    return brief.deployMode === 'update' ? '纯静态 · 更新' : '纯静态 · 新建';
  }
  if (brief.deployMode === 'update') return 'CMS · 更新（增量数据，不覆盖线上）';
  return brief.clearRebuild ? 'CMS · 新建 · 清空重构' : 'CMS · 新建 · 覆盖写入';
}

function deployTargetOf(brief: SitePublishAgentBrief): string {
  return brief.publishMode === 'cms' || brief.deployTarget === 'workers_static_assets'
    ? 'workers_static_assets'
    : 'pages';
}

function crmLine(brief: SitePublishAgentBrief): string | null {
  if (!brief.enableCrmWidget) return null;
  if (brief.crmRegistration && brief.crmRegistration.mode !== 'skip') {
    return brief.crmRegistration.mode === 'create'
      ? `部署成功后 crm_site_create（name=${brief.crmRegistration.siteName || brief.displayName || brief.siteKey}，domain=最终域名，confirm:true）。失败须报错。`
      : `部署成功后 crm_site_domain_add（site_id=${brief.crmRegistration.siteId || '（用户所选）'}，domain=最终域名，confirm:true）。失败须报错。`;
  }
  return '本站已启用 CRM 挂件；若未选登记方式，询问新建或追加域名后再调用 crmmcp。';
}

/**
 * Close publish wizard → fill Agent input.
 * light/auto: short params-only publish (image/copy redeploy).
 * full: allow delivery gates before publish.
 */
export function SITE_PUBLISH_AGENT_PROMPT(brief: SitePublishAgentBrief): string {
  const siteLabel = brief.displayName
    ? `${brief.displayName} (${brief.siteKey})`
    : brief.siteKey;
  const mode = String(brief.pipelineMode || 'auto').toLowerCase();
  const isFull = mode === 'full';
  const target = deployTargetOf(brief);
  const crm = crmLine(brief);

  const paramLines = [
    `站点：${siteLabel}`,
    `用户已选：${publishModeLabel(brief)}`,
    `deployTarget：${target}`,
    brief.domain ? `域名：${brief.domain}` : `域名：（留空，使用默认 *.pages.dev / *.workers.dev）`,
    brief.projectName ? `Cloudflare 项目名：${brief.projectName}` : `Cloudflare 项目名：site-${brief.siteKey}`,
    `同步运营项目 object/：${brief.syncObject === false ? '否' : '是'}`,
    brief.enableMemberAuthWidget ? `会员登录态挂件：已启用（发布时 ensureFrontendSiteOrigin）` : null,
    `参数：siteKey=${brief.siteKey}; publishMode=${brief.publishMode}; deployMode=${brief.deployMode}; confirm:true`,
    brief.publishMode === 'cms' && brief.deployMode === 'create'
      ? `clearRebuild=${brief.clearRebuild ? 'true' : 'false'}`
      : null,
  ].filter((x) => x != null);

  if (!isFull) {
    const lightLines = [
      `请按下列参数发布站点（轻量：只部署，不要跑 astro check / webdesign_audit_*，不要通读 blueprint 或清 stub）。`,
      ``,
      ...paramLines,
      ``,
      `步骤：必要时 deploy_get_context → 直接 deploy_publish_site（confirm:true）。CMS 仅在工具报缺表时补洞；update 时 skipExisting。`,
      crm,
      ``,
      `成功后告知线上 URL；失败贴错误并停下。用用户 UI 语言回复；工具名与路径保持英文。`,
    ].filter((x) => x != null);
    return lightLines.join('\n');
  }

  const fullLines = [
    `请按下列参数发布站点（完整链路：可先门禁，再 deploy_publish_site）。`,
    ``,
    ...paramLines,
    ``,
    `步骤：`,
    `1. deploy_get_context（cms 发布需 cms.loggedIn）。`,
    `2. 可跑 webdesign_audit_seo_geo / 相关门禁；硬伤先修再发。`,
    brief.publishMode === 'cms'
      ? `3. 可选 webdesign_validate_cms_contract；再 deploy_publish_site（内含 bootstrap+inject；勿重复单独 inject）。`
      : `3. 纯静态：勿灌 CMS；mock 烤产物后 deploy_publish_site。`,
    `4. deploy_publish_site（confirm:true）用上列参数。`,
    crm ? `5. ${crm}` : null,
    ``,
    `成功后告知线上 URL。用用户 UI 语言回复；工具名与路径保持英文。`,
  ].filter((x) => x != null);

  return fullLines.join('\n');
}
