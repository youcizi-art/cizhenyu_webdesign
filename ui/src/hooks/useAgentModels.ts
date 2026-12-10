import { useCallback, useEffect, useState } from 'react';
import type { AgentModelCatalogResponse } from '../types/studio';
import { apiJson } from './useSitesWorkspace';

/**
 * 管理当前内置 Agent（DSH / OpenCode）的模型目录、同步切换与 Free Token 网关联动。
 */
export function useAgentModels(
  agentId: string,
  onNotice?: (n: { kind: 'success' | 'error' | 'info'; text: string }) => void,
) {
  const [catalog, setCatalog] = useState<AgentModelCatalogResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const refreshModels = useCallback(async () => {
    if (!agentId) return;
    setLoading(true);
    setErrorText(null);
    try {
      const data = await apiJson<AgentModelCatalogResponse>(
        `/api/agent-models?agentId=${encodeURIComponent(agentId)}`,
      );
      setCatalog(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorText(msg);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    void refreshModels();
  }, [refreshModels]);

  const selectModel = useCallback(
    async (provider: string, model: string) => {
      setErrorText(null);
      try {
        await apiJson('/api/agent-models/select', {
          method: 'POST',
          body: JSON.stringify({ agentId, provider, model }),
        });
        await refreshModels();
        onNotice?.({
          kind: 'success',
          text: `已同步切换 ${agentId === 'opencode_agent' ? 'OpenCode' : 'DSH Agent'} 默认模型为 ${model}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorText(msg);
        onNotice?.({ kind: 'error', text: msg });
      }
    },
    [agentId, refreshModels, onNotice],
  );

  const runFreeToken = useCallback(
    async (action: 'start' | 'wire' | 'open') => {
      setErrorText(null);
      try {
        await apiJson('/api/free-token/action', {
          method: 'POST',
          body: JSON.stringify({ action }),
        });
        await refreshModels();
        const tip =
          action === 'wire'
            ? 'Free Token 已同步接入 Agent，模型目录已刷新。'
            : action === 'open'
              ? '已打开 Free Token 网关配置窗口。'
              : 'Free Token 本地网关已启动。';
        onNotice?.({ kind: 'success', text: tip });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorText(msg);
        onNotice?.({ kind: 'error', text: msg });
      }
    },
    [refreshModels, onNotice],
  );

  return {
    catalog,
    loading,
    errorText,
    currentProvider: catalog?.default?.provider || '',
    currentModel: catalog?.default?.model || '',
    refreshModels,
    selectModel,
    runFreeToken,
  };
}
