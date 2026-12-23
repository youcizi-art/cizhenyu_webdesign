/**
 * Agent-side CMS/CRM deploy prompt (English). Aligns with AGENTS.md + cms-crm-deploy-workflow.
 * collections.contract.ts is the source of truth — no parallel business models.
 */

/** 内容模式说明（可拼进对话） */
export function CONTENT_MODE_HINT(dataSource: 'mock' | 'cms' | string): string {
  const live = dataSource === 'cms';
  return live
    ? '当前为直连线上（live）：改内容默认写 CMS；勿默认双写 seed。完整同步用更新部署。业务文案禁止写入 .astro/组件（与 light/full 无关，见 content-data-path）。'
    : '当前为本地（local）：改内容默认写 seed；勿默认改线上。推上线用更新部署。业务文案禁止写入 .astro/组件（与 light/full 无关，见 content-data-path）。';
}

export function CMS_CRM_DEPLOY_AGENT_PROMPT(siteKey: string): string {
  return `Follow cms-crm-deploy-workflow (and the site template AGENTS.md). Validate collections.contract.ts, then use cmsmcp to idempotently create the nav group, required models, and all collections for site ${siteKey} (public/submit/member policies per site type; when reuseGlobalModel: true do not create parallel business models). Then call deploy_inject_seed (confirm: true) to inject seed/ multilingual data and media into CMS and switch dataSource to "cms". Reply to the user in their UI language; keep code and paths in English.`;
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
  /** static→pages（展示）; cms→workers_static_assets（SSR+revalidate，对齐 cizhenyu_astro） */
  deployTarget?: string;
  domain?: string;
  projectName?: string;
  syncObject?: boolean;
  /** CRM widget enabled on site — register hostname after publish */
  enableCrmWidget?: boolean;
  crmRegistration?: {
    mode: 'create' | 'attach' | 'skip';
    siteId?: string;
    siteName?: string;
  };
};

/**
 * Close publish wizard → send this to Agent so it runs the same Deploy path
 * (more reliable than one-shot UI publish when bridge/build is flaky).
 */
export function SITE_PUBLISH_AGENT_PROMPT(brief: SitePublishAgentBrief): string {
  const siteLabel = brief.displayName
    ? `${brief.displayName} (${brief.siteKey})`
    : brief.siteKey;
  const modeZh =
    brief.publishMode === 'static'
      ? brief.deployMode === 'update'
        ? '纯静态 · 更新'
        : '纯静态 · 新建'
      : brief.deployMode === 'update'
        ? 'CMS · 更新（增量数据，不覆盖线上）'
        : brief.clearRebuild
          ? 'CMS · 新建 · 清空重构'
          : 'CMS · 新建 · 覆盖写入';
  const target =
    brief.publishMode === 'cms' || brief.deployTarget === 'workers_static_assets'
      ? 'workers_static_assets（SSR + 边缘长缓存 + /api/revalidate；cms 发布强制）'
      : 'pages（纯静态烤 HTML；仅 publishMode=static 展示站）';

  const lines = [
    `用户已从「交付与上线」向导请求由 Agent 完成部署（手动一键部署不稳定）。请立即按 cms-crm-deploy-workflow 与站点 AGENTS.md 执行，不要只给建议。`,
    ``,
    `站点：${siteLabel}`,
    `用户已选：${modeZh}`,
    `deployTarget：${target}`,
    brief.domain ? `域名：${brief.domain}` : `域名：（留空，使用默认 *.pages.dev / *.workers.dev）`,
    brief.projectName ? `Cloudflare 项目名：${brief.projectName}` : `Cloudflare 项目名：site-${brief.siteKey}`,
    `同步运营项目 object/：${brief.syncObject === false ? '否' : '是'}`,
    ``,
    `执行步骤：`,
    `1. 调用 deploy_get_context：确认 cf.authorized；若 publishMode=cms 还需 cms.loggedIn 与 cms.origin。`,
    `2. 可选：webdesign_audit_seo_geo / 上线门禁；有硬伤先修复再部署。`,
    brief.publishMode === 'cms'
      ? `3. CMS 路径：校验 collections.contract.ts；需要时 cmsmcp 幂等建表；再 deploy_inject_seed（confirm:true；deployMode=update 时 skipExisting:true；clearRebuild 仅新建清空时为 true）。将 dataSource 设为 cms。**更新部署 = seed/媒体 → CMS → 边缘**。deployTarget 必须为 workers_static_assets（SSR + FrontendSite → /api/revalidate）；禁止再为展示站烤 pages 静态。`
      : `3. 纯静态路径（publishMode=static）：不要改 dataSource 为 cms，不要灌 CMS；构建强制 mock，经同一 cmsFetchData→seed transport 烤进产物（pages）。后续同 siteKey 可切 publishMode=cms 升级为 workers SSR，禁止另造读法。`,
    `4. 调用 deploy_publish_site（confirm:true）并传入：`,
    `   - siteKey: ${brief.siteKey}`,
    `   - publishMode: ${brief.publishMode}`,
    `   - deployMode: ${brief.deployMode}`,
    brief.publishMode === 'cms' && brief.deployMode === 'create'
      ? `   - clearRebuild: ${brief.clearRebuild ? 'true' : 'false'}`
      : null,
    brief.domain ? `   - domain: ${brief.domain}` : `   - domain: （省略）`,
    brief.projectName ? `   - projectName: ${brief.projectName}` : null,
    brief.publishMode === 'cms'
      ? `   注意：publishMode=cms 时平台会强制 workers_static_assets（对齐 cizhenyu_astro）；勿改回 pages 烤静态。`
      : `   注意：纯静态用 pages；接 CMS 后再发布会自动切 workers。`,
    `5. 成功后把线上 URL 告知用户；失败则根据日志修复后重试（可多次调用工具）。`,
    brief.enableCrmWidget && brief.crmRegistration && brief.crmRegistration.mode !== 'skip'
      ? `6. 本站已启用 CRM 挂件。部署成功后用最终 hostname 调用 crmmcp：${
          brief.crmRegistration.mode === 'create'
            ? `crm_site_create（name=${brief.crmRegistration.siteName || brief.displayName || brief.siteKey}，domain=最终域名，confirm:true）`
            : `crm_site_domain_add（site_id=${brief.crmRegistration.siteId || '（用户所选）'}，domain=最终域名，confirm:true）`
        }。CRM 登记失败须明确报错并允许重试，勿静默当成功。`
      : brief.enableCrmWidget
        ? `6. 本站已启用 CRM 挂件；若用户未选登记方式，询问是新建 CRM 监测站还是向已有站追加域名，再调用 crm_site_create / crm_site_domain_add。`
        : null,
    ``,
    `Reply to the user in their UI language; keep tool names, paths, and code in English.`,
  ].filter((x) => x != null);

  return lines.join('\n');
}
