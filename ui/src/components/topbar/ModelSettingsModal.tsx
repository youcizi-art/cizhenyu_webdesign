import { useEffect, useState } from 'react';
import { Modal } from 'antd';
import {
  AlertTriangle,
  Check,
  Cpu,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Unlink,
  Zap,
} from 'lucide-react';
import type {
  AgentConfiguredProvider,
  AgentModelCatalogResponse,
  UpsertAgentProviderPayload,
} from '../../types/studio';

export interface ModelSettingsModalProps {
  open: boolean;
  agentId: string;
  catalog: AgentModelCatalogResponse | null;
  loading: boolean;
  errorText: string | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onSelectModel: (provider: string, model: string) => Promise<void>;
  onSaveProvider: (payload: UpsertAgentProviderPayload) => Promise<void>;
  onDeleteProvider: (providerId: string) => Promise<void>;
  onFreeTokenAction: (action: 'start' | 'wire' | 'unwire' | 'open') => Promise<void>;
}

type ModalTab = 'models' | 'providers' | 'free-token';

interface ProviderPreset {
  key: string;
  label: string;
  providerId: string;
  displayName: string;
  api: string;
  baseURL: string;
  models: string;
}

const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    key: 'deepseek',
    label: 'DeepSeek 官方',
    providerId: 'deepseek-official',
    displayName: 'DeepSeek 官方',
    api: 'openai-completions',
    baseURL: 'https://api.deepseek.com',
    models: 'deepseek-chat, deepseek-reasoner',
  },
  {
    key: 'openai',
    label: 'OpenAI',
    providerId: 'openai',
    displayName: 'OpenAI',
    api: 'openai-completions',
    baseURL: 'https://api.openai.com/v1',
    models: 'gpt-4o, gpt-4.1, o3-mini',
  },
  {
    key: 'anthropic',
    label: 'Anthropic Claude',
    providerId: 'anthropic',
    displayName: 'Anthropic',
    api: 'anthropic-messages',
    baseURL: 'https://api.anthropic.com',
    models: 'claude-sonnet-4-5, claude-3-7-sonnet-latest',
  },
  {
    key: 'google',
    label: 'Google Gemini',
    providerId: 'google',
    displayName: 'Google Gemini',
    api: 'google-generative-ai',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta',
    models: 'gemini-2.5-pro, gemini-2.5-flash',
  },
  {
    key: 'openrouter',
    label: 'OpenRouter',
    providerId: 'openrouter',
    displayName: 'OpenRouter',
    api: 'openai-completions',
    baseURL: 'https://openrouter.ai/api/v1',
    models: 'anthropic/claude-sonnet-4, google/gemini-2.5-pro, openai/gpt-4o',
  },
  {
    key: 'custom',
    label: '自定义 OpenAI 兼容',
    providerId: 'custom-llm',
    displayName: '自定义模型服务',
    api: 'openai-completions',
    baseURL: 'https://api.example.com/v1',
    models: 'gpt-4o',
  },
];

const PROTOCOL_OPTIONS = [
  { value: 'openai-completions', label: 'OpenAI 兼容 (Chat Completions)' },
  { value: 'anthropic-messages', label: 'Anthropic Messages' },
  { value: 'google-generative-ai', label: 'Google Gemini API' },
  { value: 'openai-responses', label: 'OpenAI Responses API' },
];

/**
 * Agent 模型设置弹窗：
 * 1. 选择模型：展示当前 Agent（DSH / OpenCode）全部可用模型并持久化同步切换；
 * 2. 直连提供商配置：即使未安装 Free Token，也能独立配置并同步自有 API Key、Base URL 与模型到 Agent；
 * 3. Free Token 网关（可选）：支持启动、一键同步接入、断开接入（切回直连）与打开配置页。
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
  onSaveProvider,
  onDeleteProvider,
  onFreeTokenAction,
}: ModelSettingsModalProps) {
  const [tab, setTab] = useState<ModalTab>('models');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [providerId, setProviderId] = useState('openai');
  const [displayName, setDisplayName] = useState('OpenAI');
  const [api, setApi] = useState('openai-completions');
  const [baseURL, setBaseURL] = useState('https://api.openai.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [modelsText, setModelsText] = useState('gpt-4o, gpt-4.1');
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const isOpenCode = agentId === 'opencode_agent';
  const agentName = isOpenCode ? 'OpenCode' : 'DSH Agent';
  const curProvider = catalog?.default?.provider || '';
  const curModel = catalog?.default?.model || '';
  const ft = catalog?.freeToken;
  const configuredProviders = (catalog?.providers || []).filter((p) => !p.managedByFreeToken);

  useEffect(() => {
    if (!open) {
      setEditing(false);
      setFormError(null);
      setApiKey('');
    }
  }, [open]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const applyPreset = (preset: ProviderPreset) => {
    // OpenCode 不存在 DSH 专用的 deepseek-official 标识，改为 deepseek
    const pid = isOpenCode && preset.providerId === 'deepseek-official' ? 'deepseek' : preset.providerId;
    setProviderId(pid);
    setDisplayName(preset.displayName);
    setApi(preset.api);
    setBaseURL(preset.baseURL);
    setModelsText(preset.models);
    setApiKey('');
    setFormError(null);
  };

  const startCreateProvider = () => {
    applyPreset(PROVIDER_PRESETS[0]);
    setSetAsDefault(true);
    setEditing(true);
    setTab('providers');
  };

  const startEditProvider = (item: AgentConfiguredProvider) => {
    setProviderId(item.id);
    setDisplayName(item.name || item.id);
    setApi(item.api || 'openai-completions');
    setBaseURL(item.baseURL || '');
    setModelsText((item.models || []).join(', '));
    setApiKey('');
    setSetAsDefault(false);
    setFormError(null);
    setEditing(true);
    setTab('providers');
  };

  const handleSaveProvider = async () => {
    const pid = providerId.trim();
    const parsedModels = modelsText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!pid) {
      setFormError('请填写提供商标识（如 openai、anthropic、deepseek）');
      return;
    }
    if (pid !== 'deepseek-official' && !baseURL.trim()) {
      setFormError('请填写接口地址 (Base URL)');
      return;
    }
    if (pid !== 'deepseek-official' && parsedModels.length === 0) {
      setFormError('请至少填写一个模型 ID');
      return;
    }
    setFormError(null);
    await runAction('save-provider', async () => {
      await onSaveProvider({
        providerId: pid,
        displayName: displayName.trim() || pid,
        api,
        baseURL: baseURL.trim(),
        apiKey: apiKey.trim() || undefined,
        models: parsedModels,
        setAsDefault,
        defaultModelId: parsedModels[0],
      });
      setApiKey('');
      setEditing(false);
      setTab('models');
    });
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      centered
      width={720}
      title={
        <div className="flex items-center justify-between gap-2 pr-6">
          <div className="flex items-center gap-2 text-zinc-900">
            <Cpu className="h-4 w-4 text-blue-600" />
            <span className="font-semibold">模型与接入配置（{agentName}）</span>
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
        {/* 顶部分类标签：用户可自由选择直连模型或 Free Token 网关 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 pb-2.5">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'models', label: '选择生效模型' },
                { id: 'providers', label: `直连配置 (${configuredProviders.length})` },
                {
                  id: 'free-token',
                  label: ft?.wired ? 'Free Token · 已接入' : 'Free Token（可选）',
                },
              ] as Array<{ id: ModalTab; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === item.id
                    ? 'bg-zinc-900 text-white shadow-2xs'
                    : 'bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {curModel && (
            <div className="flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] text-blue-800">
              <span className="text-blue-500">当前：</span>
              <span className="max-w-[200px] truncate font-mono font-semibold">{curModel}</span>
            </div>
          )}
        </div>

        {errorText && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorText}</span>
          </div>
        )}

        {/* Tab 1: 选择当前 Agent 生效模型 */}
        {tab === 'models' && (
          <div className="space-y-3">
            {catalog?.failures && catalog.failures.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span>部分提供商暂不可用（可在「直连配置」填写 API Key，或接入 Free Token）</span>
                </div>
                {catalog.failures.map((f) => (
                  <div key={f.id} className="text-amber-800/90">
                    · <strong>{f.name || f.id}</strong>：{f.message}
                  </div>
                ))}
              </div>
            )}

            <div className="max-h-[340px] space-y-3 overflow-y-auto pr-1">
              {loading && !catalog ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-zinc-500">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  <span>正在读取 {agentName} 可用模型目录…</span>
                </div>
              ) : !catalog?.groups || catalog.groups.length === 0 ? (
                <div className="space-y-3 rounded-xl border border-dashed border-zinc-200 py-8 text-center text-xs text-zinc-500">
                  <p>当前未读取到可用模型。您可以直接配置 {agentName} 的 API Key 与模型，或开启 Free Token 网关。</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={startCreateProvider}
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>配置直连模型</span>
                    </button>
                    {ft?.installed !== false && (
                      <button
                        type="button"
                        onClick={() => setTab('free-token')}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>配置 Free Token</span>
                      </button>
                    )}
                  </div>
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

            <div className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500">
              <span>切换后将同步持久化至 {agentName} 原生配置，无需重启即可生效。</span>
              <button
                type="button"
                onClick={startCreateProvider}
                className="inline-flex shrink-0 items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
              >
                <Plus className="h-3 w-3" />
                <span>添加直连模型</span>
              </button>
            </div>
          </div>
        )}

        {/* Tab 2: Agent 原生直连提供商配置（独立于 Free Token） */}
        {tab === 'providers' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-zinc-600">
                直接写入 {agentName} 原生配置（{isOpenCode ? 'opencode.json' : 'DSH 模型设置与凭据库'}），无需安装 Free Token 即可使用自有 API Key。
              </p>
              {!editing && (
                <button
                  type="button"
                  onClick={startCreateProvider}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-zinc-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>添加提供商</span>
                </button>
              )}
            </div>

            {editing ? (
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-zinc-500">快捷预设：</span>
                  {PROVIDER_PRESETS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-700 hover:border-blue-300 hover:text-blue-700"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {formError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="space-y-1 text-[11px]">
                    <span className="font-medium text-zinc-700">提供商标识 (ID)</span>
                    <input
                      value={providerId}
                      onChange={(e) => setProviderId(e.target.value)}
                      placeholder="例如 openai / anthropic / deepseek"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-blue-500"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-medium text-zinc-700">显示名称</span>
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="例如 OpenAI / 公司中转站"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
                    />
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-medium text-zinc-700">接口协议</span>
                    <select
                      value={api}
                      onChange={(e) => setApi(e.target.value)}
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-blue-500"
                    >
                      {PROTOCOL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px]">
                    <span className="font-medium text-zinc-700">接口地址 (Base URL)</span>
                    <input
                      value={baseURL}
                      onChange={(e) => setBaseURL(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-blue-500"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-[11px]">
                  <span className="font-medium text-zinc-700">API Key（编辑已有提供商时留空则保留原密钥）</span>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="sk-..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-blue-500"
                  />
                </label>

                <label className="block space-y-1 text-[11px]">
                  <span className="font-medium text-zinc-700">模型 ID 列表（逗号或换行分隔）</span>
                  <textarea
                    rows={2}
                    value={modelsText}
                    onChange={(e) => setModelsText(e.target.value)}
                    placeholder="例如 gpt-4o, deepseek-chat, claude-sonnet-4-5"
                    className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs text-zinc-900 outline-none focus:border-blue-500"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-700">
                    <input
                      type="checkbox"
                      checked={setAsDefault}
                      onChange={(e) => setSetAsDefault(e.target.checked)}
                      className="rounded border-zinc-300 text-blue-600"
                    />
                    <span>保存后立即将首个模型设为当前默认模型</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => setEditing(false)}
                      className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => void handleSaveProvider()}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      {busyKey === 'save-provider' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>保存并同步到 {agentName}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : configuredProviders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 py-8 text-center text-xs text-zinc-500">
                暂未配置直连模型提供商，点击右上角「添加提供商」即可独立配置 API Key 与模型。
              </div>
            ) : (
              <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                {configuredProviders.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5 text-zinc-500" />
                        <span className="text-xs font-semibold text-zinc-900">{item.name || item.id}</span>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                          {item.id}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            item.hasApiKey
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {item.hasApiKey ? '已配置密钥' : '未配置密钥'}
                        </span>
                      </div>
                      {item.baseURL && (
                        <div className="truncate font-mono text-[11px] text-zinc-500">{item.baseURL}</div>
                      )}
                      {item.models.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.models.slice(0, 6).map((m) => (
                            <span
                              key={m}
                              className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600"
                            >
                              {m}
                            </span>
                          ))}
                          {item.models.length > 6 && (
                            <span className="text-[10px] text-zinc-400">+{item.models.length - 6}</span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => startEditProvider(item)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] text-zinc-700 hover:bg-zinc-50"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>编辑</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() =>
                          void runAction(`del:${item.id}`, () => onDeleteProvider(item.id))
                        }
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        title="移除该提供商"
                      >
                        {busyKey === `del:${item.id}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Free Token 免费额度网关（完全可选） */}
        {tab === 'free-token' && (
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/45 p-4">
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
                    {ft?.installed === false ? '未安装（可选）' : '未启动'}
                  </span>
                )}
                {ft?.wired && (
                  <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                    已接入 Agent
                  </span>
                )}
              </div>

              {ft?.installed !== false && (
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
                    <span>同步接入 Agent</span>
                  </button>
                  {ft?.wired && (
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => void runAction('ft-unwire', () => onFreeTokenAction('unwire'))}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-45"
                    >
                      {busyKey === 'ft-unwire' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlink className="h-3 w-3" />}
                      <span>断开接入</span>
                    </button>
                  )}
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
              )}
            </div>

            <p className="mt-2 text-[11px] leading-relaxed text-zinc-600">
              {ft?.installed === false
                ? `您尚未安装 Free Token 工具。这是可选的免费额度聚合网关，不影响您使用「直连配置」为 ${agentName} 添加自己的 API Key 与模型；如需使用可前往 Deploy 工具箱安装「Free Token」。`
                : 'Free Token 为可选的本地免费额度聚合网关。开启接入后会将聚合模型同步到 DSH 与 OpenCode；若想完全使用直连模型，随时可点击「断开接入」恢复。'}
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
