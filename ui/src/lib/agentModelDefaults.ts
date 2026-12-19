import type { AgentModelOption, AgentModelSelection } from '@cizhenyu/workbench-embeds/agent-chat';
import {
  evaluateModelForPolicy,
  inferModelProfile,
  type ToolModelPolicy,
} from '@cizhenyu/workbench-embeds/model-policy';

/**
 * WebDesign 工程默认思考档：
 * - 66opc / flash 等上游默认开思考时，优先「关闭思考」，避免思考预算吃光 maxTokens 截断；
 * - 真正的 reasoner / pro 仍默认深度思考。
 */
export function defaultReasoningEffort(model: string, efforts: string[]): string {
  if (!efforts.length) return '';
  const mid = String(model || '');
  const wantsDeep = /pro|reasoner|thinking/i.test(mid);
  if (!wantsDeep && efforts.includes('off')) return 'off';
  if (efforts.includes('high')) return 'high';
  return efforts[0];
}

type CatalogGroup = {
  id?: string;
  name?: string;
  models?: Array<{ id?: string; name?: string }>;
};

/**
 * Free Token / DSH 接线已暴露的思考档位（业务侧推断；目录未带 efforts 字段时使用）。
 * 不在 Free Token 里写死 WebDesign 默认档，只描述模型「能选什么」。
 */
export function inferReasoningEfforts(provider: string, model: string): string[] {
  const p = String(provider || '').toLowerCase();
  const m = String(model || '').toLowerCase();
  if (p === 'discount-token' || p === 'deepseek' || /deepseek/.test(m)) {
    if (/pro|reasoner/.test(m)) return ['off', 'high', 'max'];
    return ['off', 'high'];
  }
  if (/gemini-4-hydrogen|thinking|reasoner/.test(m)) return ['off', 'high', 'max'];
  return [];
}

export function flattenAgentModelCatalog(
  catalog: { groups?: CatalogGroup[]; default?: { provider?: string; model?: string } } | null,
  modelPolicy: ToolModelPolicy | null = { preset: 'agentic-coding' },
): { options: AgentModelOption[]; selection: AgentModelSelection | null } {
  const options: AgentModelOption[] = [];
  for (const g of catalog?.groups || []) {
    const provider = String(g.id || '').trim();
    if (!provider) continue;
    const groupLabel = String(g.name || provider).trim() || provider;
    for (const m of g.models || []) {
      const model = String(m.id || '').trim();
      if (!model) continue;
      const label = String(m.name || model).trim() || model;
      const efforts = inferReasoningEfforts(provider, model);
      const profile = inferModelProfile(provider, model);
      const verdict = modelPolicy
        ? evaluateModelForPolicy(profile, modelPolicy)
        : null;
      const reasons = verdict?.reasons?.length ? verdict.reasons.join('；') : '';
      options.push({
        provider,
        model,
        label,
        groupLabel,
        reasoningEfforts: efforts,
        recommended: verdict?.tier === 'recommended',
        disabled: Boolean(modelPolicy && verdict && !verdict.eligible),
        title: reasons
          ? `${label}\n${provider}/${model}\n不可用于当前工具：${reasons}`
          : `${label}\n${provider}/${model}`,
      });
    }
  }

  if (options.length === 0) return { options: [], selection: null };

  const selectable = options.filter((o) => !o.disabled);
  const pool = selectable.length > 0 ? selectable : options;

  const defProv = String(catalog?.default?.provider || '').trim();
  const defModel = String(catalog?.default?.model || '').trim();
  const hit =
    pool.find((o) => o.provider === defProv && o.model === defModel) ||
    pool.find((o) => o.recommended) ||
    pool.find((o) => o.provider === defProv) ||
    pool[0];

  const efforts = hit.reasoningEfforts || [];
  return {
    options,
    selection: {
      provider: hit.provider,
      model: hit.model,
      reasoningEffort: defaultReasoningEffort(hit.model, efforts),
    },
  };
}
