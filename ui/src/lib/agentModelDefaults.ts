import type { AgentModelOption, AgentModelSelection } from '@cizhenyu/workbench-embeds/agent-chat';

/** WebDesign 工程场景默认思考档：深度思考（小改可在输入区改回「关闭思考」） */
export const WEBDESIGN_DEFAULT_REASONING_EFFORT = 'high';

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
): { options: AgentModelOption[]; selection: AgentModelSelection | null } {
  const options: AgentModelOption[] = [];
  for (const g of catalog?.groups || []) {
    const provider = String(g.id || '').trim();
    if (!provider) continue;
    for (const m of g.models || []) {
      const model = String(m.id || '').trim();
      if (!model) continue;
      const efforts = inferReasoningEfforts(provider, model);
      options.push({
        provider,
        model,
        label: String(m.name || model).trim() || model,
        reasoningEfforts: efforts,
      });
    }
  }

  if (options.length === 0) return { options: [], selection: null };

  const defProv = String(catalog?.default?.provider || '').trim();
  const defModel = String(catalog?.default?.model || '').trim();
  const hit =
    options.find((o) => o.provider === defProv && o.model === defModel) ||
    options.find((o) => o.provider === defProv) ||
    options[0];

  const efforts = hit.reasoningEfforts || [];
  const effort = efforts.includes(WEBDESIGN_DEFAULT_REASONING_EFFORT)
    ? WEBDESIGN_DEFAULT_REASONING_EFFORT
    : efforts[0] || '';

  return {
    options,
    selection: {
      provider: hit.provider,
      model: hit.model,
      reasoningEffort: effort,
    },
  };
}
