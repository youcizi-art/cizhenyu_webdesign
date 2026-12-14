import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, X } from 'lucide-react';
import type { B2bIndustryPreset, SiteTypeSpec } from '../../types/studio';

export interface CreateSiteInput {
  siteKey: string;
  displayName: string;
  topic: string;
  siteType: string;
  industryId: string;
  customIndustryName: string;
}

export interface CreateSiteModalProps {
  open: boolean;
  loading: boolean;
  siteTypes: SiteTypeSpec[];
  industries: B2bIndustryPreset[];
  onClose: () => void;
  onSubmit: (input: CreateSiteInput) => Promise<void>;
}

const DEFAULT_SITE_TYPE = 'b2b';

const STEPS = [
  {
    id: 'identity',
    index: '01',
    title: '给站点一个身份',
    subtitle: '先定目录标识；显示名称可稍后再说。',
  },
  {
    id: 'topic',
    index: '02',
    title: '用一句话说清楚',
    subtitle: '你要建什么网站？写清行业、产品或受众。',
  },
  {
    id: 'type',
    index: '03',
    title: '选择站点结构',
    subtitle: '类型决定页面骨架与默认模块；行业可跳过。',
  },
] as const;

type StepIndex = 0 | 1 | 2;

/**
 * 新建 sites/ 站点：全屏向导（非 Ant Design 弹窗）。
 * 三步：身份 → 描述 → 类型/行业；每步单焦点，避免信息堆叠。
 */
export function CreateSiteModal({
  open,
  loading,
  siteTypes,
  industries,
  onClose,
  onSubmit,
}: CreateSiteModalProps) {
  const [step, setStep] = useState<StepIndex>(0);
  const [siteKey, setSiteKey] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [topic, setTopic] = useState('');
  const [siteType, setSiteType] = useState(DEFAULT_SITE_TYPE);
  const [industryId, setIndustryId] = useState('');
  const [customIndustryName, setCustomIndustryName] = useState('');

  const currentSiteType = useMemo(
    () => siteTypes.find((st) => st.id === siteType) || siteTypes[0],
    [siteTypes, siteType],
  );
  const showIndustry = Boolean(currentSiteType?.supportsIndustryPresets);

  const cleanedKey = siteKey.trim().toLowerCase();
  const keyLooksValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanedKey);
  const canPassIdentity = Boolean(cleanedKey && keyLooksValid);
  const canPassTopic = Boolean(topic.trim());
  const canSubmit = canPassIdentity && canPassTopic && !loading;

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setSiteKey('');
    setDisplayName('');
    setTopic('');
    setSiteType(siteTypes[0]?.id || DEFAULT_SITE_TYPE);
    setIndustryId('');
    setCustomIndustryName('');
  }, [open, siteTypes]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, loading, onClose]);

  if (!open) return null;

  const handleSelectSiteType = (spec: SiteTypeSpec) => {
    setSiteType(spec.id);
    if (!spec.supportsIndustryPresets) {
      setIndustryId('');
      setCustomIndustryName('');
    }
  };

  const goNext = () => {
    if (step === 0 && !canPassIdentity) return;
    if (step === 1 && !canPassTopic) return;
    if (step >= 2) return;
    // 推迟到当前指针事件结束后再换步，避免「继续」被同步替换成「创建」后误触创建
    window.setTimeout(() => {
      setStep((s) => (s < 2 ? ((s + 1) as StepIndex) : s));
    }, 0);
  };

  const goBack = () => {
    if (step > 0) setStep((s) => (s - 1) as StepIndex);
  };

  /**
   * 仅允许在最后一步、且必填齐全时创建。
   * 绝不能走 form 原生 submit：React 18 会在同一次点击里把「继续」同步换成 submit 按钮，
   * 导致未完成向导就误触发创建。
   */
  const handleCreate = async () => {
    if (step !== 2 || !canSubmit) return;
    await onSubmit({
      siteKey: cleanedKey,
      displayName: displayName.trim(),
      topic: topic.trim(),
      siteType: currentSiteType?.id || siteType || DEFAULT_SITE_TYPE,
      industryId: showIndustry ? industryId : '',
      customIndustryName:
        showIndustry && industryId === 'custom' ? customIndustryName.trim() : '',
    });
  };

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault();
  };

  const onFormKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if ((e.target as HTMLElement).tagName === 'TEXTAREA') {
      if (e.metaKey || e.ctrlKey) {
        e.preventDefault();
        if (step < 2) goNext();
      }
      return;
    }
    e.preventDefault();
    if (step < 2) goNext();
  };

  const meta = STEPS[step];

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#f3f1ec]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wd-create-site-title"
    >
      {/* Atmosphere */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -left-24 top-0 h-[420px] w-[420px] rounded-full bg-[#d9e2d0]/40 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-[380px] w-[380px] rounded-full bg-[#cfd8e6]/50 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(rgba(24,24,27,0.06) 0.8px, transparent 0.8px)',
            backgroundSize: '18px 18px',
          }}
        />
      </div>

      {/* Top bar */}
      <header className="relative z-10 flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            磁帧鱼 · WebDesign
          </p>
          <p className="mt-1 text-sm text-zinc-600">新建站点项目</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={loading}
          aria-label="关闭向导"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-zinc-300/80 bg-white/70 text-zinc-600 backdrop-blur transition hover:border-zinc-400 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <form
        onSubmit={onFormSubmit}
        onKeyDown={onFormKeyDown}
        className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col overflow-hidden px-6 pb-6 sm:px-10 sm:pb-8"
      >
        <div className="grid min-h-0 flex-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          {/* Step rail */}
          <nav
            className="hidden min-h-0 lg:flex lg:flex-col lg:justify-center lg:gap-1 lg:overflow-y-auto"
            aria-label="创建步骤"
          >
            {STEPS.map((s, i) => {
              const active = i === step;
              const done = i < step;
              const canJump =
                i <= step ||
                (i === 1 && canPassIdentity) ||
                (i === 2 && canPassIdentity && canPassTopic);
              const disabled = loading || !canJump;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (i < step) setStep(i as StepIndex);
                    else if (i === step) return;
                    else if (i === 1 && canPassIdentity) setStep(1);
                    else if (i === 2 && canPassIdentity && canPassTopic) setStep(2);
                  }}
                  className={`rounded-2xl px-4 py-3.5 text-left transition ${
                    active
                      ? 'cursor-pointer bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                      : done
                        ? 'cursor-pointer text-zinc-800 hover:bg-white/70'
                        : disabled
                          ? 'cursor-not-allowed text-zinc-400'
                          : 'cursor-pointer text-zinc-400 hover:bg-white/50 hover:text-zinc-700'
                  }`}
                >
                  <span className="block text-[11px] font-semibold tracking-[0.14em] text-zinc-400">
                    {s.index}
                  </span>
                  <span className="mt-1 block text-sm font-medium">{s.title}</span>
                </button>
              );
            })}
          </nav>

          {/* Main panel: scroll body + fixed footer */}
          <div className="flex min-h-0 flex-col">
            <div
              key={step}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
            >
              <div className="mb-6 flex items-center gap-2 lg:hidden">
                {STEPS.map((s, i) => (
                  <div
                    key={s.id}
                    className={`h-1 flex-1 rounded-full ${
                      i <= step ? 'bg-zinc-900' : 'bg-zinc-300/80'
                    }`}
                  />
                ))}
              </div>

              <p className="text-xs font-medium tracking-[0.16em] text-zinc-500">
                STEP {meta.index} / 03
              </p>
              <h1
                id="wd-create-site-title"
                className="mt-3 max-w-xl text-[clamp(1.75rem,3.2vw,2.35rem)] font-semibold leading-[1.15] tracking-tight text-zinc-900"
              >
                {meta.title}
              </h1>
              <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-zinc-600">
                {meta.subtitle}
              </p>

              <div className="mt-8 mb-2 rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
                {step === 0 && (
                  <div className="space-y-7">
                    <div>
                      <label
                        htmlFor="wd-new-site-key"
                        className="mb-2.5 block text-sm font-medium text-zinc-800"
                      >
                        站点标识
                      </label>
                      <div className="flex overflow-hidden rounded-2xl border border-zinc-200 bg-[#fafaf8] focus-within:border-zinc-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-zinc-900/5">
                        <span className="flex items-center border-r border-zinc-200 px-4 text-sm text-zinc-400">
                          sites/
                        </span>
                        <input
                          id="wd-new-site-key"
                          autoFocus
                          value={siteKey}
                          onChange={(e) =>
                            setSiteKey(e.target.value.toLowerCase().replace(/\s+/g, '-'))
                          }
                          placeholder="acme-dental"
                          className="min-w-0 flex-1 bg-transparent px-4 py-4 text-[17px] text-zinc-900 outline-none placeholder:text-zinc-400"
                        />
                      </div>
                      <p className="mt-2.5 text-sm text-zinc-500">
                        仅小写字母、数字与连字符，同时作为 CMS 命名空间前缀。
                      </p>
                      {cleanedKey && !keyLooksValid ? (
                        <p className="mt-2 text-sm text-red-600">
                          格式无效：例如{' '}
                          <code className="rounded bg-red-50 px-1">acme-dental</code>
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor="wd-new-site-name"
                        className="mb-2.5 block text-sm font-medium text-zinc-800"
                      >
                        显示名称
                        <span className="ml-2 font-normal text-zinc-400">选填</span>
                      </label>
                      <input
                        id="wd-new-site-name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="例如：Acme Dental 精密牙科"
                        className="w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 text-[17px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                      />
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div>
                    <label
                      htmlFor="wd-new-site-topic"
                      className="mb-2.5 block text-sm font-medium text-zinc-800"
                    >
                      一句话描述
                    </label>
                    <textarea
                      id="wd-new-site-topic"
                      autoFocus
                      rows={6}
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="例如：面向欧美市场的工业阀门与不锈钢管件制造商官网，主打 OEM/ODM 定制与全球批发询盘"
                      className="w-full resize-none rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 text-[17px] leading-relaxed text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                    />
                    <p className="mt-2.5 text-sm text-zinc-500">
                      必填。创建后仍可在蓝图向导里继续细化视觉与栏目。
                    </p>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-8">
                    <div>
                      <p className="mb-3 text-sm font-medium text-zinc-800">站点类型</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {siteTypes.map((st) => {
                          const active = st.id === (currentSiteType?.id || siteType);
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => handleSelectSiteType(st)}
                              className={`cursor-pointer rounded-2xl border px-4 py-4 text-left transition ${
                                active
                                  ? 'border-zinc-900 bg-zinc-900 text-white'
                                  : 'border-zinc-200 bg-[#fafaf8] text-zinc-800 hover:border-zinc-300 hover:bg-white'
                              }`}
                            >
                              <span className="flex items-start justify-between gap-3">
                                <span className="text-[15px] font-medium leading-snug">
                                  {st.name}
                                </span>
                                <span
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                                    active
                                      ? 'bg-white text-zinc-900'
                                      : 'border border-zinc-300 bg-white'
                                  }`}
                                >
                                  {active ? (
                                    <Check className="h-3 w-3" strokeWidth={3} />
                                  ) : null}
                                </span>
                              </span>
                              <span
                                className={`mt-2 block text-[13px] leading-relaxed ${
                                  active ? 'text-zinc-300' : 'text-zinc-500'
                                }`}
                              >
                                {st.description}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {showIndustry && (
                      <div>
                        <p className="mb-3 text-sm font-medium text-zinc-800">
                          细分行业
                          <span className="ml-2 font-normal text-zinc-400">选填</span>
                        </p>
                        <div className="relative">
                          <select
                            value={industryId}
                            onChange={(e) => {
                              setIndustryId(e.target.value);
                              if (e.target.value !== 'custom') setCustomIndustryName('');
                            }}
                            className="w-full cursor-pointer appearance-none rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-4 pr-10 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                          >
                            <option value="">暂不指定行业</option>
                            {industries.map((ind) => (
                              <option key={ind.id} value={ind.id}>
                                {ind.name}
                              </option>
                            ))}
                          </select>
                          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-zinc-400">
                            ▾
                          </span>
                        </div>
                        {industryId === 'custom' ? (
                          <input
                            value={customIndustryName}
                            onChange={(e) => setCustomIndustryName(e.target.value)}
                            placeholder="输入你的细分行业名称"
                            className="mt-3 w-full rounded-2xl border border-zinc-200 bg-[#fafaf8] px-4 py-3.5 text-[15px] text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white focus:ring-4 focus:ring-zinc-900/5"
                          />
                        ) : industryId ? (
                          <p className="mt-2.5 text-sm text-zinc-500">
                            {industries.find((i) => i.id === industryId)?.tagline}
                          </p>
                        ) : (
                          <p className="mt-2.5 text-sm text-zinc-500">
                            跳过也可以，后续在蓝图里再选。
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Footer actions — always visible */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-zinc-900/5 pt-4">
              <button
                type="button"
                onClick={step === 0 ? onClose : goBack}
                disabled={loading}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-zinc-600 transition hover:bg-white/80 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {step === 0 ? (
                  '取消'
                ) : (
                  <>
                    <ArrowLeft className="h-4 w-4" />
                    上一步
                  </>
                )}
              </button>

              {step < 2 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    goNext();
                  }}
                  disabled={step === 0 ? !canPassIdentity : !canPassTopic}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  继续
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleCreate();
                  }}
                  disabled={!canSubmit}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-zinc-900/20 transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      正在创建…
                    </>
                  ) : (
                    '创建站点'
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
