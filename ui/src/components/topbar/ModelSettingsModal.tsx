import { useState } from 'react';
import { Modal } from 'antd';
import {
  AlertTriangle,
  Check,
  Cpu,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Zap,
} from 'lucide-react';
import type { AgentModelCatalogResponse } from '../../types/studio';

export interface ModelSettingsModalProps {
  open: boolean;
  agentId: string;
  catalog: AgentModelCatalogResponse | null;
  loading: boolean;
  errorText: string | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onSelectModel: (provider: string, model: string) => Promise<void>;
  onFreeTokenAction: (action: 'start' | 'wire' | 'open') => Promise<void>;
}

/**
 * Agent 模型同步切换与 Free Token 网关联动弹窗：
 * - 实时读取当前所选 Agent（DSH / OpenCode）的模型分组与默认选中项，切换后与原生 UI 同步；
 * - 内置 Free Token 免费额度网关状态监测，支持一键启动、一键同步接线到 Agent、以及打开配置页。
 */
export function ModelSettingsModal({
  open,
  agentId,
  catalog,
  loading,
  errorText,
  onClose,
  onRefresh,
  onSelectModel,
  onFreeTokenAction,
}: ModelSettingsModalProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const curProvider = catalog?.default?.provider || '';
  const curModel = catalog?.default?.model || '';
  const ft = catalog?.freeToken;

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={680}
      title={
        <div className="flex items-center justify-between gap-2 pr-6">
          <div className="flex items-center gap-2 text-zinc-900">
            <Cpu className="h-4 w-4 text-blue-600" />
            <span className="font-semibold">
              Agent 模型与 Free Token 设置（{agentId === 'opencode_agent' ? 'OpenCode' : 'DSH Agent'}）
            </span>
          </div>
          <button
            type="button"
            disabled={loading || Boolean(busyKey)}
            onClick={() => void onRefresh()}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-45"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新目录</span>
          </button>
        </div>
      }
    >
      <div className="mt-3 space-y-4">
        {/* Free Token 免费额度网关联动卡片 */}
        <div className="rounded-xl border border-blue-200/80 bg-blue-50/45 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-blue-600" />
              <span className="text-xs font-semibold text-zinc-900">Free Token 免费额度网关</span>
              {ft?.running ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                  运行中 · {ft.connections} 连接 · {ft.modelsCount} 模型
                </span>
              ) : (
                <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                  {ft?.installed === false ? '未安装' : '未启动'}
                </span>
              )}
              {ft?.wired && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  已接入 Agent
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!ft?.running && (
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={() => void runAction('ft-start', () => onFreeTokenAction('start'))}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-45"
                >
                  {busyKey === 'ft-start' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                  <span>启动网关</span>
                </button>
              )}
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => void runAction('ft-wire', () => onFreeTokenAction('wire'))}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs hover:bg-blue-700 disabled:opacity-45"
              >
                {busyKey === 'ft-wire' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Link2 className="h-3 w-3" />}
                <span>一键同步接入 Agent</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => void runAction('ft-open', () => onFreeTokenAction('open'))}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-45"
              >
                <ExternalLink className="h-3 w-3" />
                <span>打开配置页</span>
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-600">
            与原生 Agent 共用同一套 Free Token 本地网关；配置商家 API Key 后点击「一键同步接入 Agent」，即可在下方选择免费/聚合模型并同步生效。
          </p>
        </div>

        {errorText && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        {/* 提供商告警（例如缺少 DEEPSEEK_API_KEY） */}
        {catalog?.failures && catalog.failures.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              <span>部分提供商暂不可用（请配置密钥或切换至 Free Token 模型）</span>
            </div>
            {catalog.failures.map((f) => (
              <div key={f.id} className="text-amber-800/90">
                · <strong>{f.name || f.id}</strong>：{f.message}
              </div>
            ))}
          </div>
        )}

        {/* 模型分组列表 */}
        <div className="max-h-[340px] space-y-3 overflow-y-auto pr-1">
          {loading && !catalog ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>正在读取 Agent 可用模型目录…</span>
            </div>
          ) : !catalog?.groups || catalog.groups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 py-8 text-center text-xs text-zinc-500">
              当前未读取到可用模型，请点击上方「打开配置页」添加 API Key 或「一键同步接入 Agent」。
            </div>
          ) : (
            catalog.groups.map((grp) => (
              <div key={grp.id} className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-800">
                  <span>{grp.name || grp.id}</span>
                  <span className="font-mono text-[10px] font-normal text-zinc-400">{grp.id}</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {grp.models.map((m) => {
                    const active =
                      m.id === curModel && (!curProvider || grp.id === curProvider);
                    const key = `${grp.id}::${m.id}`;
                    const selecting = busyKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => void runAction(key, () => onSelectModel(grp.id, m.id))}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 text-blue-900 ring-1 ring-blue-600/20'
                            : 'border-zinc-200/90 bg-white text-zinc-700 hover:border-blue-300 hover:bg-blue-50/20'
                        } disabled:opacity-50`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">{m.name || m.id}</div>
                          {m.name && m.name !== m.id && (
                            <div className="truncate font-mono text-[10px] text-zinc-400">{m.id}</div>
                          )}
                        </div>
                        {selecting ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" />
                        ) : active ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
