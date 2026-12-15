/**
 * Agent 侧规范提示词（对齐 templates/astro-site-starter/AGENTS.md 与 cms-crm-deploy-workflow）。
 * 字段/模型以 collections.contract.ts 为真源；禁止发明平行业务模型。
 */
export function CMS_CRM_DEPLOY_AGENT_PROMPT(siteKey: string): string {
  return `请严格按照 cms-crm-deploy-workflow 规范（并遵守站点模板 AGENTS.md）：先校验 collections.contract.ts，调用 cmsmcp 为站点 ${siteKey} 幂等创建导航分组、所需模型与全部集合（按站点类型配置公开/提交/会员策略；reuseGlobalModel: true 时禁止新建平行业务模型），然后调用 deploy_inject_seed（confirm: true）将 seed/ 多语种数据与媒体灌入 CMS，并将 dataSource 切换为 "cms"。`;
}
