import { useCallback, useEffect, useState } from 'react';
import type {
  AgentModelCatalogResponse,
  UpsertAgentProviderPayload,
} from '../types/studio';
import { apiJson } from './useSitesWorkspace';

/**
 * 管理当前内置 Agent（DSH / OpenCode）的模型目录、直连提供商配置、同步切换与 Free Token 网关联动。
 */
export function useAgentModels(
  agentId: string,
  onNotice?: (n: { kind: 'success' | 'error' | 'info'; text: string }) => void,
) {
  const [catalog, setCatalog] = useState<AgentModelCatalogResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const agentDisplayName = agentId === 'opencode_agent' ? 'OpenCode' : 'DSH Agent';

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
          text: `已同步切换 ${agentDisplayName} 默认模型为 ${model}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorText(msg);
        onNotice?.({ kind: 'error', text: msg });
      }
    },
    [agentId, agentDisplayName, refreshModels, onNotice],
  );

  const saveProvider = useCallback(
    async (payload: UpsertAgentProviderPayload) => {
      setErrorText(null);
      try {
        await apiJson('/api/agent-models/provider', {
          method: 'POST',
          body: JSON.stringify({ agentId, ...payload }),
        });
        await refreshModels();
        onNotice?.({
          kind: 'success',
          text: `已将提供商「${payload.displayName || payload.providerId}」同步写入 ${agentDisplayName}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorText(msg);
        onNotice?.({ kind: 'error', text: msg });
        throw err;
      }
    },
    [agentId, agentDisplayName, refreshModels, onNotice],
  );

  const deleteProvider = useCallback(
    async (providerId: string) => {
      setErrorText(null);
      try {
        await apiJson('/api/agent-models/provider', {
          method: 'DELETE',
          body: JSON.stringify({ agentId, providerId }),
        });
        await refreshModels();
        onNotice?.({
          kind: 'info',
          text: `已从 ${agentDisplayName} 移除提供商 ${providerId}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorText(msg);
        onNotice?.({ kind: 'error', text: msg });
      }
    },
    [agentId, agentDisplayName, refreshModels, onNotice],
  );

  const runFreeToken = useCallback(
    async (action: 'start' | 'wire' | 'unwire' | 'open') => {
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
            : action === 'unwire'
              ? '已断开 Free Token 接入，恢复为 Agent 直连模型配置。'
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
    saveProvider,
    deleteProvider,
    runFreeToken,
  };
}
